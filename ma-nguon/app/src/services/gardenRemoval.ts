import { gardenStorage, gardenStorageKeys } from './gardenAccount';
import type {Garden} from '../types';
import {parseModuleChatStorageKey} from './moduleChatHistory';
export const isProtectedGarden = (id:string) => ['phi-yen-2026-09-05','tuan-tuong-2026-09-06'].includes(id);
const REMOVED_KEY='cdguard_removed_gardens_v1';
const PERMANENT_KEY='cdguard_permanently_removed_garden_ids_v1';
interface RemovedGarden {garden:Garden;removedAt:number}
function profiles():Garden[]{
 const data=JSON.parse(gardenStorage.getItem('cdguard_gardens')||'[]');
 if(!Array.isArray(data))throw Error('Không đọc được danh sách vườn. Chưa xóa dữ liệu.');
 return data;
}
export function removedGardens():RemovedGarden[]{
 const data=JSON.parse(gardenStorage.getItem(REMOVED_KEY)||'[]');
 if(!Array.isArray(data)||data.some(item=>!item?.garden?.id))throw Error('Không đọc được danh sách khôi phục. Chưa xóa dữ liệu.');
 return data;
}
export const removedGardenIds=()=>{
 const ids=JSON.parse(gardenStorage.getItem(PERMANENT_KEY)||'[]');
 if(!Array.isArray(ids)||ids.some(id=>typeof id!=='string'))throw Error('Không đọc được danh sách vườn đã xóa.');
 return [...removedGardens().map(item=>item.garden.id),...ids];
};
function write(next:Garden[],removed:RemovedGarden[]){
 const settings=JSON.parse(gardenStorage.getItem('cdguard_settings')||'{}');
 const writes={[REMOVED_KEY]:JSON.stringify(removed),cdguard_gardens:JSON.stringify(next),cdguard_settings:JSON.stringify({...settings,currentGardenId:next.some(g=>g.id===settings.currentGardenId)?settings.currentGardenId:next[0]?.id||''})};
 const before=Object.fromEntries(Object.keys(writes).map(key=>[key,gardenStorage.getItem(key)]));
 try{for(const [key,value] of Object.entries(writes))gardenStorage.setItem(key,value);}
 catch(error){for(const [key,value] of Object.entries(before)){if(value===null)gardenStorage.removeItem(key);else gardenStorage.setItem(key,value);}throw error;}
 window.dispatchEvent(new Event('cdguard:gardens-changed'));
 return next;
}
/** Remove from the local selector only. Retain raw histories and a restorable profile. */
export function removeGardenFromList(id:string){
 const all=profiles(),garden=all.find(g=>g.id===id);if(!garden)throw Error('Vườn này không còn trong danh sách. Hãy tải lại trang.');
 return write(all.filter(g=>g.id!==id),[...removedGardens().filter(item=>item.garden.id!==id),{garden,removedAt:Date.now()}]);
}
export function restoreRemovedGarden(id:string){
 const removed=removedGardens(),item=removed.find(row=>row.garden.id===id);if(!item)throw Error('Không tìm thấy vườn cần khôi phục.');
 const all=profiles();return write(all.some(g=>g.id===id)?all:[...all,item.garden],removed.filter(row=>row.garden.id!==id));
}

/** Permanently remove local garden data; cloud and exported files are not touched. */
export function permanentlyRemoveGarden(id:string){
 if(isProtectedGarden(id))throw Error('Vườn này không thể xóa hẳn. Bạn vẫn có thể khôi phục vườn.');
 const removed=removedGardens();
 if(!removed.some(item=>item.garden.id===id)||profiles().some(g=>g.id===id))throw Error('Vườn không còn trong danh sách đã xóa.');
 const writes:Record<string,string|null>={};
 const lists=['room_tree_locations','room_measurements','room_fertilizer_logs','room_disease_scans','room_pending_sync_queue','cdguard_manual_ph_v1','cdguard-research-calibrations-v1','cdguard-research-lab-links-v1','cdguard-care-events-v1','cdguard-water-readings-v1','cdguard-research-analyses-v1','cdguard_archived_consultations','cdguard_measurement_outbox_v1','cdguard-garden-alerts-v1'];
 const readArray=(key:string)=>{const raw=gardenStorage.getItem(key);if(raw===null)return null;const value=JSON.parse(raw);if(!Array.isArray(value))throw Error('Không đọc được dữ liệu vườn. Chưa xóa.');return value;};
 const trees=readArray('room_tree_locations')||[];
 const ids=new Set(trees.filter(t=>t?.gardenId===id).map(t=>t.id));
 for(const key of lists){const rows=readArray(key);if(rows)writes[key]=JSON.stringify(rows.filter(row=>row?.gardenId!==id&&row?.scope?.gardenId!==id));}
 const history=readArray('room_config_history');if(history)writes.room_config_history=JSON.stringify(history.filter(row=>row?.targetId!==id&&!ids.has(row?.targetId)));
 const rawJournal=gardenStorage.getItem('cdguard-field-journal-v1');
 if(rawJournal!==null){const journal=JSON.parse(rawJournal);if(journal?.version!==1||!['tasks','notes','cases'].every(k=>Array.isArray(journal[k])))throw Error('Không đọc được nhật ký. Chưa xóa.');for(const k of ['tasks','notes','cases'])journal[k]=journal[k].filter((row:{gardenId?:string})=>row.gardenId!==id);writes['cdguard-field-journal-v1']=JSON.stringify(journal);}
 for(const prefix of ['cdguard_custom_spot_measurements','cdguard_deleted_spot_ids','cdguard_remediation_tasks','cdguard_chat_history'])writes[`${prefix}_${id}`]=null;
 for(const key of gardenStorageKeys()){const scope=parseModuleChatStorageKey(key);if(scope?.gardenId===id)writes[key]=null;if(key.startsWith('cdguard_manual_ph_v2:')){const rows=readArray(key);if(rows)writes[key]=JSON.stringify(rows.filter(row=>row?.gardenId!==id));}const parts=key.split(':');if(parts.length===3&&parts[0]==='cdguard-incremental-v1'){try{if(decodeURIComponent(parts[2])===id)writes[key]=null;}catch{/* ignore unrelated malformed key */}}}
 const existing=removedGardenIds();writes[PERMANENT_KEY]=JSON.stringify([...new Set([...existing.filter(x=>!removed.some(r=>r.garden.id===x)),id])]);
 writes[REMOVED_KEY]=JSON.stringify(removed.filter(item=>item.garden.id!==id));
 const before=Object.fromEntries(Object.keys(writes).map(key=>[key,gardenStorage.getItem(key)]));
 try{for(const [key,value] of Object.entries(writes)){if(value===null)gardenStorage.removeItem(key);else gardenStorage.setItem(key,value);}}
 catch(error){for(const [key,value] of Object.entries(before)){if(value===null)gardenStorage.removeItem(key);else gardenStorage.setItem(key,value);}throw error;}
 window.dispatchEvent(new Event('cdguard:gardens-changed'));
}
