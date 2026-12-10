import { gardenStorage } from './gardenAccount';
import {researchOwnerScope} from './cdResearchHistory';
import {readingPhIndex} from './phIndex';
import {restoreIncrementalStudy,predictIncrementalCd,type IncrementalStudy} from './incrementalCd';

const key=(gardenId:string,owner:string)=>`cdguard-incremental-v1:${encodeURIComponent(owner)}:${encodeURIComponent(gardenId)}`;
function journal(gardenId:string,owner:string){
 const text=gardenStorage.getItem(key(gardenId,owner));
 if(text===null)return {format:'CDGUARD_INCREMENTAL_V1',versions:[] as {savedAt:number;study:IncrementalStudy}[]};
 const value=JSON.parse(text);
 if(value?.format!=='CDGUARD_INCREMENTAL_V1'||!Array.isArray(value.versions)||value.versions.some((row:unknown)=>!row||typeof row!=='object'||!('study' in row)))throw new Error('Không đọc được kho mô hình. Giữ nguyên dữ liệu, chưa ghi đè.');
 return value as {format:string;versions:{savedAt:number;study:IncrementalStudy}[]};
}
export function readIntegratedStudy(gardenId:string,owner=researchOwnerScope(),now=Date.now()):IncrementalStudy|null {
 const versions=journal(gardenId,owner).versions;
 return versions.length?restoreIncrementalStudy(versions[versions.length-1].study,now):null;
}
export function saveIntegratedStudy(gardenId:string,study:IncrementalStudy,owner=researchOwnerScope(),now=Date.now()){
 const validated=restoreIncrementalStudy(study,now),previous=journal(gardenId,owner);
 // A failed write leaves both the previous version and measurements untouched.
 gardenStorage.setItem(key(gardenId,owner),JSON.stringify({...previous,versions:[...previous.versions,{savedAt:now,study:validated}]}));
 if(typeof window!=='undefined')window.dispatchEvent(new Event('cdguard:incremental-changed'));
 return validated;
}
export function integratedPrediction(garden:Parameters<typeof readingPhIndex>[0],reading:Parameters<typeof readingPhIndex>[1],study:IncrementalStudy|null,now=Date.now()){
 const metadata={revision:study?.revision??0,count:study?.model.count??0};
 const missing=(reason:string)=>({...metadata,candidate:null as number|null,reason});
 if(!study?.model.count)return missing('Chưa có mẫu Cd phòng lab đã ghép để mô hình học.');
 if(!garden.soilTexture||garden.soilTexture!==study.samples[0]?.soilTexture)return missing('Sa cấu của vườn chưa khớp bộ mẫu đã học; chưa dùng mô hình này.');
 const result=readingPhIndex(garden,reading,now).analysis;
 if(!result||result.status!=='research'||result.phUsed===null||result.cPred===null)return missing('Cần số đo pH hợp lệ, có nguồn và nằm trong miền mô hình.');
 const {candidate}=predictIncrementalCd(study,result.phUsed);
 return {...metadata,candidate,reason:candidate===null?'Chưa tính được dự đoán của mô hình học.':'Dự đoán thử nghiệm từ mẫu đã học; chưa kiểm định độc lập.'};
}
