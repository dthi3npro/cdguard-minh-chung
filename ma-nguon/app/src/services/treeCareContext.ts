import type {Garden,TreeLocationInfo} from '../types';
import type {TreeLocation} from './roomStorageService';
import type {CareEvent} from '../alerts/types';
import {ALERT_CONFIG,ruleReady} from '../alerts/config';
import {validJournalDate} from './fertilizerJournal';
import {isSoilTexture} from '../config/soilParams';
import {limingDaysElapsed,type GardenLimingHistory} from './gardenLiming';
export function effectiveTreeGarden(garden:Garden,tree?:Pick<TreeLocation,'gardenId'|'limingHistory'|'careStage'|'stage'>):Garden {
  if(!tree||tree.gardenId!==garden.id)return garden;
  const own=tree.limingHistory;
  const limingHistory=own?.scope==='tree_override'&&!treeLimingError(own)?own:garden.limingHistory;
  return {...garden,limingHistory,careProfile:{...garden.careProfile,stage:tree.stage&&tree.stage!=='unknown'?tree.stage:tree.careStage&&tree.careStage!=='unknown'?tree.careStage:garden.careProfile?.stage}};
}
export function treeLimingError(lime:GardenLimingHistory){
 if(lime.scope!=='tree_override'||!['unknown','never','applied'].includes(lime.status))return 'Phạm vi vôi của cây chưa hợp lệ.';
 if(lime.status!=='applied')return null;
 if(limingDaysElapsed(lime)===null)return 'Nhập ngày bón thực tế và hợp lệ cho cây.';
 if(lime.persistenceDays!=null&&(!Number.isInteger(lime.persistenceDays)||lime.persistenceDays<30||lime.persistenceDays>365))return 'Kỳ theo dõi từ 30 đến 365 ngày.';
 for(const key of ['amount','amountPerTreeKg','ringInnerM','ringOuterM','mixDepthM','bulkDensityTPerM3'] as const){
  const value=lime[key];if(value!=null&&(!Number.isFinite(value)||(key==='ringInnerM'?value<0:value<=0)))return 'Kiểm tra lại lượng vôi, bán kính và độ sâu.';
 }
 return lime.ringInnerM!=null&&lime.ringOuterM!=null&&lime.ringOuterM<=lime.ringInnerM?'Mép ngoài phải xa gốc hơn mép trong.':null;
}
export function treeLimeEvent(gardenId:string,tree:Pick<TreeLocation,'id'|'liming'>):CareEvent|null {
  // Legacy per-tree values stay in backups, but no longer produce events.
  return null;
}
export function treeEvaluationEvents(tree:TreeLocation|undefined,events:CareEvent[]) {
  return events.filter(e=>e.type!=='lime'||!e.treeId);
}
export function treeLimePending(garden:Garden,tree:TreeLocation,now=Date.now()) {
  const effective=effectiveTreeGarden(garden,tree).limingHistory;
  if(effective?.status!=='applied'||!validJournalDate(effective.appliedOn||''))return false;
  const rule=ALERT_CONFIG.rules.find(r=>r.id==='VOI_DANG_PHAN_UNG');
  if(!rule||!ruleReady(rule)||typeof rule.params.days!=='number')return false;
  const today=Date.parse(new Date(now).toLocaleDateString('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}));
  const days=(today-Date.parse(effective.appliedOn!))/86400000;
  return days>=0&&days<rule.params.days;
}
export function validateTreeExtension(tree:Partial<TreeLocationInfo>) {
  if(tree.limingHistory!==undefined){
    const issue=tree.limingHistory?treeLimingError(tree.limingHistory):'Lịch sử vôi của cây chưa hợp lệ.';
    if(issue)return issue;
  }
  if(tree.zoneId!==undefined&&(typeof tree.zoneId!=='string'||!tree.zoneId||tree.zoneId.length>200))return 'Mã khu không hợp lệ.';
  if(tree.soilTexture!==undefined&&!isSoilTexture(tree.soilTexture))return 'Sa cấu chưa hợp lệ.';
  if([tree.stage,(tree as TreeLocation).careStage].some(v=>v!==undefined&&!Object.hasOwn(ALERT_CONFIG.stages,v)))return 'Giai đoạn cây chưa hợp lệ.';
  if(tree.liming!==undefined){const l=tree.liming;if(!l||typeof l.applied!=='boolean'||l.lastDate!==undefined&&(!validJournalDate(l.lastDate)||Date.parse(l.lastDate)>Date.parse(new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'})))||l.type!==undefined&&(typeof l.type!=='string'||l.type.length>200)||l.amountKg!==undefined&&(!Number.isFinite(l.amountKg)||l.amountKg<=0))return 'Kiểm tra ngày bón, loại và lượng vôi.';}
  return null;
}
export function validOptionalTreeNumber(value:unknown) {return value===undefined||typeof value==='number'&&Number.isFinite(value)&&value>=0;}
