import type {DetailedMeasurement} from './roomStorageService';
import type {CornerIndex} from '../types';
import {authenticatedDatabaseUrl,ensureFirebaseIdentity,ensureFirebaseUserProfile,measurementDatabaseUrl} from './firebaseService';
import {moduleChatAccount} from './moduleChatHistory';

export type ManualPh = {id:string; gardenId:string; treeId:string; corner:CornerIndex; ph:number; method:string; timestamp:number; cloud?:'pending'|'synced'};
export function manualPhToMeasurement(row:ManualPh,treeName?:string):DetailedMeasurement{
 return {
  id:row.id,
  gardenId:row.gardenId,
  spotId:row.treeId,
  locationName:treeName||row.treeId,
  timestamp:row.timestamp,
  dayStr:'',
  timeStr:'',
  sessionName:'Khác',
  corner:row.corner,
  ph:row.ph,
  ec:undefined as unknown as number,
  moisture:undefined as unknown as number,
  temperature:undefined as unknown as number,
  crs:null,
  syncedToCloud:row.cloud==='synced',
  recordedInField:true,
  manualMethod:row.method,
  notes:row.method,
 };
}

export const paperPhMethod='Giấy thử pH (ước lượng)';
export const meterPhMethod='Máy đo pH (nhập tay)';
export const MANUAL_PH_EVENT='cdguard:manual-ph-changed';
export const manualPhKey=(owner:string)=>`cdguard_manual_ph_v2:${encodeURIComponent(owner)}`;
export function notifyManualPhChanged(){
 if(typeof window!=='undefined')window.dispatchEvent(new Event(MANUAL_PH_EVENT));
}
export function subscribeManualPh(listener:()=>void){
 if(typeof window==='undefined')return()=>{};
 window.addEventListener(MANUAL_PH_EVENT,listener);
 const onStorage=(event:StorageEvent)=>{
  if(event.key==='cdguard_manual_ph_v1'||event.key?.startsWith('cdguard_manual_ph_v2:'))listener();
 };
 window.addEventListener('storage',onStorage);
 return()=>{window.removeEventListener(MANUAL_PH_EVENT,listener);window.removeEventListener('storage',onStorage);};
}
export function listManualPhForTree(gardenId:string,treeId:string,owner?:string):ManualPh[]{
 return treeId?listManualPhForGarden(gardenId,owner).filter(row=>row.treeId===treeId):[];
}
export function listManualPhForGarden(gardenId:string,owner?:string):ManualPh[]{
 if(!gardenId||typeof localStorage==='undefined')return[];
 try{
  const account=owner??moduleChatAccount();
  const own=readManualPh(manualPhKey(account));
  const ids=new Set(own.map(row=>row.id));
  const legacy=readManualPh('cdguard_manual_ph_v1').filter(row=>!ids.has(row.id));
  return [...own,...legacy].filter(row=>
   row&&row.gardenId===gardenId&&typeof row.treeId==='string'&&!!row.treeId
   &&typeof row.ph==='number'&&Number.isFinite(row.ph)&&row.ph>=0&&row.ph<=14
   &&[1,2,3,4].includes(row.corner)
   &&typeof row.timestamp==='number'&&Number.isFinite(row.timestamp)&&row.timestamp>0
   &&(row.method===paperPhMethod||row.method===meterPhMethod));
 }catch{
  return[];
 }
}
export function manualPhId(c:Pick<Crypto,'randomUUID'>|Partial<Crypto>|undefined=globalThis.crypto){
 if(typeof c?.randomUUID==='function')return `manual-${c.randomUUID()}`;
 return `manual-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

export function readManualPh(key:string):ManualPh[]{
 const rows=JSON.parse(localStorage.getItem(key)||'[]');
 if(!Array.isArray(rows))throw new Error('Không đọc được số pH đã lưu.');
 return rows;
}

export async function syncManualPh(owner:string,reading:ManualPh,services={
 identity:ensureFirebaseIdentity,profile:ensureFirebaseUserProfile,authorize:authenticatedDatabaseUrl,send:fetch,
}){
 if(!/^manual-[a-zA-Z0-9-]+$/.test(reading.id)||!Number.isFinite(reading.ph)||reading.ph<0||reading.ph>14
   ||(reading.method===paperPhMethod?!Number.isInteger(reading.ph*2):reading.method!==meterPhMethod)
   ||!reading.gardenId||!reading.treeId||![1,2,3,4].includes(reading.corner)
   ||!Number.isFinite(reading.timestamp)||reading.timestamp<=0)throw new Error('Bản ghi pH nhập tay chưa hợp lệ.');
 if(!owner||owner==='guest-device'||await services.identity()!==owner)throw new Error('Hãy đăng nhập đúng tài khoản để đồng bộ.');
 await services.profile(owner);
 const url=`${measurementDatabaseUrl.replace(/\/$/,'')}/users/${encodeURIComponent(owner)}/manual_ph/${reading.id}.json`;
 const response=await services.send(await services.authorize(url),{
  method:'PUT', headers:{'Content-Type':'application/json'}, signal:AbortSignal.timeout(8000),
  body:JSON.stringify({id:reading.id,gardenId:reading.gardenId,treeId:reading.treeId,corner:reading.corner,ph:reading.ph,method:reading.method,timestamp:reading.timestamp}),
 });
 if(!response.ok)throw new Error(`Firebase trả về HTTP ${response.status}.`);
 const key=manualPhKey(owner);
 localStorage.setItem(key,JSON.stringify(readManualPh(key).map(row=>row.id===reading.id?{...row,cloud:'synced'}:row)));
 notifyManualPhChanged();
}
