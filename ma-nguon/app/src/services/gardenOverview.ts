import {phiYenReview} from '../data/phiYenReadings';
import type {Garden} from '../types';
import type {DetailedMeasurement,TreeLocation} from './roomStorageService';
import {validMetricValue,type VisualMetric} from '../config/metricVisuals';
import {effectiveTreeGarden} from './treeCareContext';
import {readingPhIndex} from './phIndex';
import {evaluateReadingQuality} from '../utils/crsCalculator';
export const OVERVIEW_METRICS:VisualMetric[]=['ph','ec','moisture','temp','n','p','k'];
export function gardenOverviewRecords(rows:DetailedMeasurement[],gardenId:string,treeIds:string[]){
 const ids=new Set(treeIds);return rows.filter(r=>!phiYenReview(r).excluded&&r.gardenId===gardenId&&ids.has(r.spotId)&&!r.simulated&&!/^demo[-_]/i.test(r.id)&&!/mô phỏng/i.test(r.notes||'')).sort((a,b)=>b.timestamp-a.timestamp);
}
export function gardenOverviewValues(records:DetailedMeasurement[]){
 const values={crs:null} as Record<'ph'|'ec'|'moisture'|'temperature'|'n'|'p'|'k'|'crs',number|null>;
 const counts={} as Record<VisualMetric,number>;
 for(const metric of OVERVIEW_METRICS){const field=metric==='temp'?'temperature':metric,valid=records.filter(r=>!phiYenReview(r).excluded).map(r=>r[field]).filter(v=>validMetricValue(metric,v)) as number[];counts[metric]=valid.length;values[field]=valid.length?valid.reduce((a,b)=>a+b,0)/valid.length:null;}
 return {values,counts};
}

export function gardenCrsOverview(garden:Garden,trees:TreeLocation[],records:DetailedMeasurement[],now=Date.now()){
 const byTree=new Map<string,DetailedMeasurement[]>();
 const day=(at:number)=>Math.floor((at+7*3600000)/86400000);
 for(const row of gardenOverviewRecords(records,garden.id,trees.map(tree=>tree.id))){
  if(!Number.isFinite(row.timestamp)||row.timestamp<=0||row.timestamp>now||!validMetricValue('ph',row.ph)||row.researchSource
    ||evaluateReadingQuality({...row,ec:row.ec??NaN,moisture:row.moisture??NaN}).isSuspectReading)continue;
  const points=byTree.get(row.spotId)??[];
  if((points.length&&day(points[0].timestamp)!==day(row.timestamp))||points.some(point=>point.corner===row.corner))continue;
  points.push(row);byTree.set(row.spotId,points);
 }
 const mean=(values:number[])=>values.length?values.reduce((a,b)=>a+b,0)/values.length:null;
 const deviation=(ph:number)=>Math.max(5.5-ph,ph-6.5,0);
 const ranked=trees.flatMap(tree=>{
  const rows=byTree.get(tree.id);
  if(!rows?.length)return [];
  const profile=effectiveTreeGarden(garden,tree);
  const points=rows.map(row=>{
   const model=readingPhIndex(profile,row,now).analysis;
   return {row,crs:model?.status==='research'?model.crsDisplay:null};
  }).sort((a,b)=>(b.crs??-1)-(a.crs??-1)||deviation(b.row.ph)-deviation(a.row.ph));
  return [{tree,reading:points[0].row,priorityCrs:points[0].crs,crs:mean(points.flatMap(p=>p.crs===null?[]:[p.crs])),ph:mean(rows.map(row=>row.ph))!}];
 }).sort((a,b)=>(b.priorityCrs??-1)-(a.priorityCrs??-1)||deviation(b.reading.ph)-deviation(a.reading.ph)||a.tree.spotNumber-b.tree.spotNumber);
 const acidic=ranked.filter(item=>item.ph<5.5),normal=ranked.filter(item=>item.ph>=5.5&&item.ph<=6.5),high=ranked.filter(item=>item.ph>6.5);
 const scores=ranked.flatMap(item=>item.crs===null?[]:[item.crs]);
 return {ranked,acidic,normal,high,meanCrs:mean(scores),meanPh:mean(ranked.map(item=>item.ph)),crsCount:scores.length,phCount:ranked.length};
}
