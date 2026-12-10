import { gardenStorage } from './gardenAccount';
import {phiYenReview} from '../data/phiYenReadings';
import type {CdResearchResult} from '../utils/cdResearchModel';
export const CD_ANALYSES_KEY = 'cdguard-research-analyses-v1';
export interface CdSavedAnalysis extends CdResearchResult {id:string; gardenId:string; treeId:string|null; ownerScope:string}
export function researchOwnerScope() {
  const profile=JSON.parse(localStorage.getItem('cdguard_user_profile')||'null');
  return typeof profile?.id==='string'?profile.id:'guest';
}
export function readCdAnalyses(gardenId:string,treeId?:string|null,owner=researchOwnerScope()):CdSavedAnalysis[] {
  const all=JSON.parse(gardenStorage.getItem(CD_ANALYSES_KEY)||'[]');
  if(!Array.isArray(all))throw new Error('Không đọc được lịch sử phân tích. Dữ liệu cũ được giữ nguyên.');
  return all.filter(r=>!phiYenReview({gardenId:r.gardenId,id:r.input?.measurementId||''}).excluded&&r.gardenId===gardenId&&(treeId===undefined||r.treeId===treeId)&&r.ownerScope===owner);
}
export function saveCdAnalysis(result:CdResearchResult,owner=researchOwnerScope()) {
  if(result.input.mode!=='measured')throw new Error('Không lưu mô phỏng mới. Chỉ dùng pH thực đo.');
  if(result.phUsed===null||result.crsRaw===null||result.cPred===null)throw new Error('Chưa đủ dữ liệu để lưu kết quả.');
  const all=JSON.parse(gardenStorage.getItem(CD_ANALYSES_KEY)||'[]');
  if(!Array.isArray(all))throw new Error('Không đọc được lịch sử phân tích. Chưa ghi đè dữ liệu.');
  const entry:CdSavedAnalysis={...structuredClone(result),id:crypto.randomUUID(),gardenId:result.input.gardenId,treeId:result.input.treeId,ownerScope:owner};
  gardenStorage.setItem(CD_ANALYSES_KEY,JSON.stringify([...all,entry]));
  return entry;
}
export function exportCdAnalyses(rows:CdSavedAnalysis[]) {
  const url=URL.createObjectURL(new Blob([JSON.stringify({format:'CDGUARD_RESEARCH_ANALYSES',version:1,exportedAt:new Date().toISOString(),analyses:rows},null,2)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download='cdguard-phan-tich-nghien-cuu.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
