import { gardenStorage } from './gardenAccount';
import {treeEvaluationEvents} from './treeCareContext';
import type { Garden } from '../types';
import { roomStorageService } from './roomStorageService';
import { fieldJournal } from './fieldJournalService';
import { fertilizerJournal, validJournalDate } from './fertilizerJournal';
import { normalizeLimingHistory } from './gardenLiming';
import { ALERT_CONFIG } from '../alerts/config';
import { toAlertReading, uniqueReadings, validCareEvent, validGardenAlert, validWaterReading } from '../alerts/adapters';
import { evaluateAlerts } from '../alerts/evaluateAlerts';
import { reconcileAlerts, aggregateGardenAlerts } from '../alerts/aggregate';
import type { AlertReading, CareEvent, GardenAlert, Evaluation } from '../alerts/types';
export const CARE_EVENT_KEY='cdguard-care-events-v1', ALERT_KEY='cdguard-garden-alerts-v1';
export const ALERT_EVENT='cdguard:alerts-changed';
export function readF2Rows<T>(key: string, validate: (v:unknown)=>v is T): T[] {
  const raw=gardenStorage.getItem(key); if(raw===null) return [];
  const rows:unknown=JSON.parse(raw);
  if(!Array.isArray(rows)||rows.some(v=>!validate(v))) throw new Error('Không đọc được hồ sơ chăm sóc; dữ liệu cũ vẫn được giữ.');
  return rows;
}
function write(key:string,rows:unknown[]) {gardenStorage.setItem(key,JSON.stringify(rows));window.dispatchEvent(new Event(ALERT_EVENT));}
export function careEventsForGarden(garden: Garden): CareEvent[] {
  const manual=readF2Rows(CARE_EVENT_KEY,validCareEvent).filter(e=>e.gardenId===garden.id&&(e.type!=='lime'||!e.treeId));
  const fertilizers=fertilizerJournal.list(garden.id).flatMap(row=>{
    const occurredAt=Date.parse(`${row.dateStr}T00:00:00+07:00`);
    return validJournalDate(row.dateStr)&&Number.isFinite(occurredAt)?[{id:`fertilizer:${row.id}`,gardenId:garden.id,treeId:row.spotId,occurredAt,createdAt:occurredAt,type:'fertilizer' as const,precision:'day' as const,product:row.productName}]:[];
  });
  const lime=normalizeLimingHistory(garden.limingHistory), at=Date.parse(`${lime.appliedOn}T00:00:00+07:00`);
  if(lime.status==='applied'&&validJournalDate(lime.appliedOn||'')&&Number.isFinite(at)) manual.push({id:`lime:${garden.id}:${lime.appliedOn}`,gardenId:garden.id,occurredAt:at,createdAt:at,type:'lime',precision:'day',product:lime.product});
  return [...manual,...fertilizers];
}
export interface GardenAlertSnapshot {gardenId:string;alerts:GardenAlert[];evaluations:Evaluation[];readings:AlertReading[]}
export function refreshGardenAlerts(garden: Garden, now=Date.now()): GardenAlertSnapshot {
  const stored=gardenStorage.getItem('room_measurements');
  if(stored!==null&&!Array.isArray(JSON.parse(stored)))throw new Error('Không đọc được lịch sử số đo; dữ liệu cũ chưa bị ghi đè.');
  const readings=uniqueReadings([...roomStorageService.getMeasurements(garden.id).map(r=>toAlertReading(r,'dS/m')), ...readF2Rows('cdguard-water-readings-v1',validWaterReading)],garden.id,now);
  const events=careEventsForGarden(garden), trees=roomStorageService.getTreeLocations(garden.id);
  const previous=readF2Rows(ALERT_KEY,validGardenAlert), scoped=previous.filter(a=>a.scope.gardenId===garden.id);
  const groups=new Map<string,AlertReading[]>();
  for(const r of readings) {const key=JSON.stringify([r.treeId||'',r.medium]);groups.set(key,[...(groups.get(key)||[]),r]);}
  // Reconcile new packets plus enough recent packets to close after two healthy readings.
  const pending=[...groups.values()].flatMap(rows=>{
    const last=scoped.filter(a=>a.scope.treeId===rows[0].treeId).reduce((m,a)=>Math.max(m,a.lastEvaluatedAt),0);
    return last?rows.filter(r=>r.measuredAt>last||r===rows.at(-1)):rows.slice(-ALERT_CONFIG.policy.clearReadings-1);
  });
  const evaluations=pending.map(r=>evaluateAlerts(r,readings,{gardenId:garden.id,profile:garden.careProfile||{},
    stage:trees.find(t=>t.id===r.treeId)?.stage??trees.find(t=>t.id===r.treeId)?.careStage,events:treeEvaluationEvents(trees.find(t=>t.id===r.treeId),events),now}));
  const reconciled=reconcileAlerts(scoped,evaluations,now);
  // No write on ordinary rerenders when nothing changed.
  if(JSON.stringify(scoped)!==JSON.stringify(reconciled)) write(ALERT_KEY,[...previous.filter(a=>a.scope.gardenId!==garden.id),...reconciled]);
  const measuredTrees=[...new Set(readings.filter(r=>r.treeId).map(r=>r.treeId!))];
  return {gardenId:garden.id,alerts:aggregateGardenAlerts(reconciled,measuredTrees),evaluations,readings};
}
export function addCareEvent(input:Omit<CareEvent,'id'|'createdAt'>): CareEvent {
  if(input.type==='lime'&&input.treeId)throw new Error('Chỉ cập nhật vôi trong hồ sơ vườn.');
  const entry={...input,id:crypto.randomUUID(),createdAt:Date.now()};
  if(!validCareEvent(entry)||entry.occurredAt>Date.now()) throw new Error('Hãy kiểm tra ngày, loại việc và lượng đã làm.');
  write(CARE_EVENT_KEY,[...readF2Rows(CARE_EVENT_KEY,validCareEvent),entry]); return entry;
}
export function actOnGardenAlert(gardenId:string,id:string,action:'done'|'snooze'|'reopen',now=Date.now()) {
  const rows=readF2Rows(ALERT_KEY,validGardenAlert), alert=rows.find(a=>a.id===id&&a.scope.gardenId===gardenId);
  if(!alert) throw new Error('Không tìm thấy cảnh báo trong vườn này.');
  if(action==='done'&&!alert.doneAt) {
    fieldJournal.addNote({gardenId,treeId:alert.scope.treeId,text:`Đã kiểm tra/thực hiện theo cảnh báo: ${alert.message}`});
    alert.doneAt=new Date(now).toISOString(); // Done is an action log, not proof of recovery.
  } else if(action==='snooze') {alert.status='tam_an';alert.snoozeUntil=new Date(now+ALERT_CONFIG.policy.dedupeDays*86400000).toISOString();}
  else if(action==='reopen') {alert.status='mo';delete alert.snoozeUntil;}
  write(ALERT_KEY,rows);
}
export function subscribeGardenAlerts(listener:()=>void) {
  const events=[ALERT_EVENT,'cdguard:measurements-changed','cdguard:trees-changed','cdguard:journal-changed','cdguard:fertilizers-changed','cdguard:backup-restored','storage','focus'];
  events.forEach(e=>window.addEventListener(e,listener));return()=>events.forEach(e=>window.removeEventListener(e,listener));
}
/** Explicit user action. New Rules must be approved/deployed separately; failures stay visible. */
export async function syncGardenCareState(garden:Garden) {
  const {ensureGarden,ensureTree,firebaseKey}=await import('../data/firebaseRepository');
  const {ensureFirebaseIdentity,authenticatedDatabaseUrl,measurementDatabaseUrl}=await import('./firebaseService');
  const {validWaterReading}=await import('../alerts/adapters');
  const gardenKey=await ensureGarden(garden.id,{name:garden.name,crop:garden.crop,careProfile:garden.careProfile,limingHistory:garden.limingHistory,soilTexture:garden.soilTexture,soilType:garden.soilType});
  const uid=await ensureFirebaseIdentity();
  for(const tree of roomStorageService.getTreeLocations(garden.id)) await ensureTree(gardenKey,tree.id,{code:tree.name,bed:tree.row,careStage:tree.careStage});
  const send=async(path:string,value:unknown)=>{
    const url=await authenticatedDatabaseUrl(`${measurementDatabaseUrl.replace(/\/$/,'')}${path}.json`);
    const response=await fetch(url,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(value),signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw new Error('Chưa đồng bộ đầy đủ F2; cần kiểm tra quyền và Rules. Dữ liệu trên máy vẫn giữ.');
  };
  const key=(value:string)=>Array.from(value).map(c=>c.codePointAt(0)!.toString(16)).join('-');
  const events=careEventsForGarden(garden);for(const e of events)await send(`/users/${uid}/care_events/${gardenKey}/${key(e.id)}`,{...e,gardenId:gardenKey});
  const waters=readF2Rows('cdguard-water-readings-v1',validWaterReading).filter(r=>r.gardenId===garden.id);
  for(const row of waters)await send(`/users/${uid}/water_readings/${gardenKey}/${firebaseKey(row.id)}`,{...row,gardenId:gardenKey});
  const alerts=refreshGardenAlerts(garden).alerts.filter(a=>!a.childIds);
  for(const alert of alerts) {
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(alert.id));
    const cloudKey=Array.from(new Uint8Array(digest)).map(v=>v.toString(16).padStart(2,'0')).join('');
    await send(`/users/${uid}/garden_alerts/${gardenKey}/${cloudKey}`,{...alert,scope:{...alert.scope,gardenId:gardenKey}});
  }
  return {events:events.length,waterReadings:waters.length,alerts:alerts.length};
}
