import { gardenStorage } from './gardenAccount';
import data from '../data/fptExperiment.json';
import type {Garden} from '../types';
import type {DetailedMeasurement,TreeLocation} from './roomStorageService';
import {calculateCdResearch} from '../utils/cdResearchModel';
export const FPT_GARDEN_ID='cdguard-fpt-experiment';
export const FPT_LABEL='16 cây đại diện từ dữ liệu thí nghiệm';
export interface FptResearchSource {
 datasetId:string;sourceFile:string;fileSHA256:string;sheet:string;groupId:string;replicate:string;phCell:string;
 importedAt:number;labGroup:(typeof data.groups)[number];
}
export const fptDataset=data;
export function isFptResearchRecord(value:unknown):boolean {
 const r=value as DetailedMeasurement;if(!r||r.gardenId!==FPT_GARDEN_ID||!r.researchSource)return false;
 const source=r.researchSource,row=data.readings.find(x=>r.id===`fpt-${x.code}`);
 return !!row&&source.datasetId===data.datasetId&&source.fileSHA256===data.sha256&&source.groupId===row.groupId&&source.replicate===row.replicate&&source.phCell===row.phCell&&r.ph===row.ph&&r.timestamp===null&&r.ec===null&&r.moisture===null&&r.temperature===null;
}
export function researchRecordLabel(record:{timestamp:number;researchSource?:FptResearchSource}) {
 return record.researchSource?`Nhóm ${record.researchSource.groupId} · lượt ${record.researchSource.replicate} · chưa có ngày đo`:record.timestamp?new Date(record.timestamp).toLocaleString('vi-VN'):'Chưa có ngày đo';
}
export function buildFptResearchGarden(importedAt:number) {
 const garden:Garden={id:FPT_GARDEN_ID,name:'Vườn thực nghiệm CDGuard',deviceId:'',province:'',district:'',crop:'',
  soilType:'',soilTexture:'silty_clay',clayPercent:null,limingHistory:{status:'unknown'},declaredTreeCount:16,
  shape:'custom',area:null,age:null,waterSource:'',fertilizerType:'',ph:null,ec:null,moisture:null,temperature:null,battery:null,
  online:false,hasVerifiedReading:false,lastUpdated:importedAt,researchDataset:{datasetId:data.datasetId,label:FPT_LABEL,sourceFile:data.sourceFile,experimentalGroups:8}};
 const trees:TreeLocation[]=[];const measurements:DetailedMeasurement[]=[];
 for(const row of data.readings){
  const id=`${FPT_GARDEN_ID}-${row.code}`,group=data.groups.find(g=>g.groupId===row.groupId)!;
  const researchSource:FptResearchSource={datasetId:data.datasetId,sourceFile:data.sourceFile,fileSHA256:data.sha256,sheet:data.sheet,groupId:row.groupId,replicate:row.replicate,phCell:row.phCell,importedAt,labGroup:structuredClone(group)};
  const input={mode:'measured' as const,phMeasured:row.ph,measuredAt:null,source:`${data.sourceFile} · ${data.sheet}!${row.phCell}`,gardenId:garden.id,treeId:id,measurementId:`fpt-${row.code}`,soilTexture:'silty_clay',clayPercent:null,
   limeAmount:null,limeUnit:null,confirmedZero:false,sameExperimentalConditions:false,researchSource,
   soilContext:{soilTexture:'silty_clay',clayPercent:null,limingHistory:null,capturedAt:importedAt}};
  const result=calculateCdResearch(input,importedAt);
  trees.push({id,gardenId:garden.id,spotNumber:trees.length+1,name:row.code,variety:'',lastPh:row.ph,lastCrs:result.crsRaw,lastCrsVersion:result.version,
   notes:`${FPT_LABEL}. Nhóm ${row.groupId}, lượt ${row.replicate}. Không phải cây lấy mẫu thực địa.`});
  measurements.push({id:`fpt-${row.code}`,gardenId:garden.id,spotId:id,locationName:row.code,timestamp:null,savedAt:importedAt,dayStr:'Chưa có ngày đo',timeStr:'Chưa có giờ đo',sessionName:'Khác',
   ph:row.ph,ec:null,moisture:null,temperature:null,crs:result.crsRaw,crsVersion:result.version,indexVersion:result.version,syncedToCloud:false,
   researchSource,soilContext:input.soilContext,cdAnalysis:result,notes:`${FPT_LABEL}; nhóm ${row.groupId} / ${row.replicate}; nguồn ${row.phCell}.`});
 }
 return {garden,trees,measurements};
}
/** Local, explicit import only. Deterministic IDs prevent duplicates; existing rows are never overwritten. */
export function importFptResearchGarden(now=Date.now()) {
 const bundle=buildFptResearchGarden(now);
 const incoming=[['cdguard_gardens',[bundle.garden]],['room_tree_locations',bundle.trees],['room_measurements',bundle.measurements]] as const;
 const writes:Record<string,string>={},previous:Record<string,string|null>={};let added=0;
 for(const [key,rows] of incoming){
  const raw=gardenStorage.getItem(key);previous[key]=raw;const old=JSON.parse(raw??'[]');
  if(!Array.isArray(old)||old.some(r=>!r||typeof r.id!=='string'))throw new Error('Không đọc được dữ liệu hiện có. Chưa ghi đè.');
  const ids=new Set(old.map(r=>r.id));const next=rows.filter(r=>!ids.has(r.id));added+=next.length;writes[key]=JSON.stringify([...old,...next]);
 }
 try{for(const [key,value] of Object.entries(writes))gardenStorage.setItem(key,value);}
 catch(error){for(const [key,value] of Object.entries(previous)){if(value===null)gardenStorage.removeItem(key);else gardenStorage.setItem(key,value);}throw error;}
 window.dispatchEvent(new Event('cdguard:gardens-changed'));window.dispatchEvent(new Event('cdguard:trees-changed'));
 return {gardenId:bundle.garden.id,added};
}
/** Collapse paired readings before any model assessment; 16 UI records remain 8 experimental units. */
export function fptExperimentalUnits(){
 return data.groups.map(group=>{const reads=data.readings.filter(r=>r.groupId===group.groupId);return {groupId:group.groupId,nReadings:reads.length,
  ph:reads.reduce((s,r)=>s+r.ph,0)/reads.length,cMeasuredReportScale:group.cMeasuredReportScale};});
}
