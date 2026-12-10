import { gardenStorage } from './gardenAccount';
import type { Garden } from '../types';
import type { AlertReading } from '../alerts/types';
import { validWaterReading } from '../alerts/adapters';
import { readF2Rows, ALERT_EVENT } from './gardenAlertService';
export const WATER_KEY='cdguard-water-readings-v1';
export function listWaterReadings(gardenId:string) {return readF2Rows(WATER_KEY,validWaterReading).filter(r=>r.gardenId===gardenId).sort((a,b)=>b.measuredAt-a.measuredAt);}
export function saveWaterReading(garden:Garden,input:{ec:number;measuredAt:number;source:'manual'|'sensor';deviceId?:string}) {
  const p=garden.careProfile;
  if(!p?.waterProbeSupported||!p.waterProbeReference?.trim()||!p.ecChannelVerified||!p.ecVerificationReference?.trim()) throw new Error('Chưa xác nhận thiết bị hỗ trợ đo nước và kênh EC đã kiểm định.');
  const row:AlertReading & {savedAt:number}={...input,id:crypto.randomUUID(),gardenId:garden.id,medium:'water',ecUnit:'µS/cm',savedAt:Date.now()};
  if(!validWaterReading(row)||row.measuredAt>Date.now()) throw new Error('EC hoặc thời gian đo chưa hợp lệ.');
  gardenStorage.setItem(WATER_KEY,JSON.stringify([...readF2Rows(WATER_KEY,validWaterReading),row]));
  window.dispatchEvent(new Event(ALERT_EVENT));return row;
}
