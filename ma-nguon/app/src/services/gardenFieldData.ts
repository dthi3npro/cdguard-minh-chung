import tuan from '../data/tuanTuongReadings.json';
import {PHI_YEN_GARDEN_ID,PHI_YEN_FIELD_READINGS,phiYenReview} from '../data/phiYenReadings';
import {evaluateReadingQuality} from '../utils/crsCalculator';
import {crsFromPH} from '../utils/cdResearchModel';
import type {Garden} from '../types';
export const NGUYEN_KHOI_ID='nguyen-khoi-2026-11-20';
export const NGUYEN_KHOI_ESTIMATED_AREA=Number((77*3.5/15).toFixed(3));
export const TUAN_TUONG_GARDEN_ID='tuan-tuong-2026-09-06';
export const TUAN_TUONG_GARDEN:Garden={id:TUAN_TUONG_GARDEN_ID,name:'Vườn Tuấn Tường',deviceId:'',province:'',district:'',crop:'sầu riêng',soilType:'',soilTexture:'silty_clay',limingHistory:{status:'unknown'},shape:'custom',area:null,age:null,waterSource:'',fertilizerType:'',ph:null,ec:null,moisture:null,temperature:null,battery:null,online:false,hasVerifiedReading:false,lastUpdated:0,fieldDataset:{datasetId:'tuan-tuong-field-20260906',sourceFile:tuan.source,label:'208 bản ghi nguồn · chưa có mã cây/góc'}};
export interface GardenFieldRow {id:string;treeId:string|null;ph:number;ec:number;moisture:number;temperature:number;measuredAt:number|null;rawTimestamp:number;ecUnit:string;excluded:boolean;reason:string|null}
export function gardenFieldRows(gardenId:string):GardenFieldRow[]{
 if(gardenId===PHI_YEN_GARDEN_ID)return PHI_YEN_FIELD_READINGS.map(r=>{const review=phiYenReview({...r,gardenId});return {id:r.id,treeId:r.treeId,ph:r.ph,ec:r.ec,moisture:r.moisture,temperature:r.temperature,measuredAt:r.timestamp,rawTimestamp:r.timestamp,ecUnit:'dS/m',excluded:review.excluded,reason:review.reason};});
 if(gardenId===TUAN_TUONG_GARDEN_ID)return tuan.rows.map(r=>{const suspect=evaluateReadingQuality({ph:r.ph,ec:r.ec,moisture:r.moisture}).isSuspectReading;return {id:r.key,treeId:r.tree||null,ph:r.ph,ec:r.ec,moisture:r.moisture,temperature:r.temp,measuredAt:null,rawTimestamp:r.ts,ecUnit:'đơn vị chưa xác nhận',excluded:suspect,reason:r.note|| (suspect?'Số đo cần xác minh, không dùng ghép pH tham khảo.':null)};});
 return [];
}

/** Read-only history grouping confirmed by the owner: four source rows per tree.
 * Never filter suspect rows before grouping, or subsequent tree boundaries shift. */
export function gardenFieldGroups(gardenId:string){
 const rows=gardenFieldRows(gardenId);
 return Array.from({length:Math.ceil(rows.length/4)},(_,i)=>({
  label:`Cây ${String(i+1).padStart(2,'0')}`,firstRecord:i*4+1,
  readings:rows.slice(i*4,i*4+4),
 }));
}

/** Source-order history, not a claim of latest readings or laboratory results. */
export function fieldPointCrs(row:GardenFieldRow){
 if(row.excluded)return null;
 const value=crsFromPH(row.ph);
 return value===null?null:Math.min(100,value);
}
/** Explicitly provisional per-point estimate, including flagged source readings. */
export function tuanTuongProvisionalCrs(row:GardenFieldRow){
 if(row.ph===3||row.ph===9)return null;
 const value=crsFromPH(row.ph);
 return value===null?null:Math.min(100,value);
}
export function gardenFieldCrsSummary(gardenId:string){
 const groups=gardenFieldGroups(gardenId),trees=groups.map(group=>{
  const scores=group.readings.flatMap(row=>{const n=fieldPointCrs(row);return n===null?[]:[n];});
  return {label:group.label,count:scores.length,mean:scores.length?scores.reduce((a,b)=>a+b,0)/scores.length:null};
 });
 const means=trees.flatMap(t=>t.mean===null?[]:[t.mean]);
 return {mean:means.length?means.reduce((a,b)=>a+b,0)/means.length:null,count:means.length,total:groups.length,trees};
}

/** Raw field summary only. Missing units/timestamps remain unconfirmed. */
export function gardenFieldSummary(gardenId:string){
 const rows=gardenFieldRows(gardenId).filter(r=>!r.excluded);
 const mean=(key:'ph'|'ec'|'moisture'|'temperature')=>rows.length?rows.reduce((s,r)=>s+r[key],0)/rows.length:null;
 return {ph:mean('ph'),ec:gardenId===PHI_YEN_GARDEN_ID?mean('ec'):null,moisture:mean('moisture'),temperature:mean('temperature')};
}
export const visibleProjectGardens=(gardens:Garden[])=>gardens.filter(g=>g.id!=='cdguard-fpt-experiment');
export const projectGardenSelection=(id:string)=>id==='cdguard-fpt-experiment'?PHI_YEN_GARDEN_ID:id;
