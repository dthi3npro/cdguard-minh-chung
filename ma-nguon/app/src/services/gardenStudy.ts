/** @deprecated Archived presentation mapping only. Not field observations; never mount in the normal app. */
import tuan from '../data/tuanTuongReadings.json';
import {PHI_YEN_GARDEN_ID,PHI_YEN_FIELD_READINGS,phiYenReview} from '../data/phiYenReadings';
import {fptDataset,FPT_GARDEN_ID} from './fptResearchGarden';
import {calculateCdResearch} from '../utils/cdResearchModel';
import {evaluateReadingQuality} from '../utils/crsCalculator';
import type {Garden} from '../types';
export const TUAN_TUONG_GARDEN_ID='tuan-tuong-2026-09-06';
export const TUAN_TUONG_GARDEN:Garden={id:TUAN_TUONG_GARDEN_ID,name:'Vườn Tuấn Tường',deviceId:'',province:'',district:'',crop:'sầu riêng',soilType:'',soilTexture:'unknown',limingHistory:{status:'unknown'},shape:'custom',area:null,age:null,waterSource:'',fertilizerType:'',ph:null,ec:null,moisture:null,temperature:null,battery:null,online:false,hasVerifiedReading:false,lastUpdated:0,fieldDataset:{datasetId:'tuan-tuong-field-20260906',sourceFile:tuan.source,label:'208 bản ghi nguồn · chưa có mã cây/góc'}};
export interface StudyFieldRow {id:string;treeId:string|null;ph:number;ec:number;moisture:number;temperature:number;measuredAt:number|null;rawTimestamp:number;ecUnit:string;excluded:boolean;reason:string|null}
export function studyFieldRows(gardenId:string):StudyFieldRow[]{
 if(gardenId===PHI_YEN_GARDEN_ID)return PHI_YEN_FIELD_READINGS.map(r=>{const review=phiYenReview({...r,gardenId});return {id:r.id,treeId:r.treeId,ph:r.ph,ec:r.ec,moisture:r.moisture,temperature:r.temperature,measuredAt:r.timestamp,rawTimestamp:r.timestamp,ecUnit:'dS/m',excluded:review.excluded,reason:review.reason};});
 if(gardenId===TUAN_TUONG_GARDEN_ID)return tuan.rows.map(r=>{const suspect=evaluateReadingQuality({ph:r.ph,ec:r.ec,moisture:r.moisture}).isSuspectReading;return {id:r.key,treeId:r.tree||null,ph:r.ph,ec:r.ec,moisture:r.moisture,temperature:r.temp,measuredAt:null,rawTimestamp:r.ts,ecUnit:'đơn vị chưa xác nhận',excluded:suspect,reason:r.note|| (suspect?'Số đo cần xác minh, không dùng ghép pH tham khảo.':null)};});
 return [];
}
/** User-confirmed attribution only, not a rewrite of the workbook or a claim of independent samples. */
export function studyForGarden(gardenId:string){
 const replicate=gardenId===PHI_YEN_GARDEN_ID?'A':gardenId===TUAN_TUONG_GARDEN_ID?'B':null;
 if(!replicate)return null;
 const field=studyFieldRows(gardenId),used=new Set<string>();
 const samples=fptDataset.readings.filter(r=>r.replicate===replicate).map(row=>{
  const group=fptDataset.groups.find(g=>g.groupId===row.groupId)!;
  const closest=[...field].filter(r=>!r.excluded&&!used.has(r.id)).sort((a,b)=>Math.abs(a.ph-row.ph)-Math.abs(b.ph-row.ph)||a.id.localeCompare(b.id))[0];if(closest)used.add(closest.id);
  const model=calculateCdResearch({mode:'measured',phMeasured:row.ph,measuredAt:null,gardenId,treeId:null,measurementId:row.code,source:`${fptDataset.sourceFile} · ${fptDataset.sheet}!${row.phCell}`,
   researchSource:{datasetId:fptDataset.datasetId,groupId:row.groupId,replicate:row.replicate,phCell:row.phCell,fileSHA256:fptDataset.sha256},soilTexture:'unknown',limeAmount:null,limeUnit:null,confirmedZero:false,sameExperimentalConditions:false},0);
  return {code:row.code,groupId:row.groupId,ph:row.ph,phCell:row.phCell,limeGPer20g:row.groupId==='Không vôi'?0:Number(row.groupId),model,
   cdMeasuredIndividual:null,cdGroupMean:group.cMeasuredReportScale,cdGroupMeanLabel:'Cd xét nghiệm trung bình A/B của nhóm',
   closestField:closest?{...closest,differencePH:Math.abs(closest.ph-row.ph),sameLabSampleConfirmed:false as const}:null};
 });
 const scores=samples.map(s=>s.model.crsDisplay).filter((n):n is number=>n!==null);
 const eligible=field.filter(r=>!r.excluded);
 const avg=(key:'ph'|'ec'|'moisture'|'temperature')=>eligible.length?eligible.reduce((sum,r)=>sum+r[key],0)/eligible.length:null;
 const fieldSummary={ph:avg('ph'),ec:gardenId===PHI_YEN_GARDEN_ID?avg('ec'):null,moisture:avg('moisture'),temperature:avg('temperature')};
 const experimentSummary={mean:scores.length?scores.reduce((a,b)=>a+b,0)/scores.length:null,count:scores.length,total:8,phMean:samples.reduce((sum,s)=>sum+s.ph,0)/samples.length};
 return {experimentSummary,fieldSummary,gardenId,replicate,assignmentSource:'project_owner_confirmation_20261027' as const,fieldCount:field.length,samples,field};
}
/** Hide only the retired synthetic garden from navigation; keep its raw stored records/backup. */
export const visibleProjectGardens=(gardens:Garden[])=>gardens.filter(g=>g.id!==FPT_GARDEN_ID);
export const projectGardenSelection=(id:string)=>id===FPT_GARDEN_ID?PHI_YEN_GARDEN_ID:id;
