import {evaluateReadingQuality} from '../utils/crsCalculator';
import type { AlertReading, CareProfile, CareEvent, GardenAlert } from './types';
import { ALERT_CONFIG } from './config';
/** Units are supplied by the storage contract, NEVER inferred from the number. */
export function toAlertReading(row: { id: string; gardenId: string; spotId?: string; treeId?: string; sessionId?: string; deviceId?: string; timestamp: number; ph?: number; ec?: number; moisture?: number; temperature?: number; qualityFlags?: string[]; simulated?: boolean; corner?: number; source?: AlertReading['source']; notes?: string }, ecUnit: 'dS/m' | 'µS/cm'): AlertReading {
  return { id: row.id, gardenId: row.gardenId, treeId: row.treeId || row.spotId, sessionId: row.sessionId,
    deviceId: row.deviceId, medium: 'soil', ecUnit:'µS/cm', measuredAt: row.timestamp, ph: row.ph,
    ec: typeof row.ec === 'number' ? row.ec * (ecUnit === 'dS/m' ? 1000 : 1) : undefined,
    moisture: row.moisture, temperature: row.temperature, corner: row.corner,
    legacyFlags: evaluateReadingQuality({ph:row.ph ?? NaN,ec:row.ec ?? NaN,moisture:row.moisture ?? NaN,ecUnit,qualityFlags:row.qualityFlags as import('../types').QualityFlag[]}).qualityFlags, simulated: row.simulated || /^demo[-_]/i.test(row.id) || /mô phỏng/i.test(row.notes || ''),
    source: row.source || (row.deviceId ? 'sensor' : 'unknown') };
}
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 4000;
const time = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
export function validCareProfile(v: unknown): v is CareProfile {
  if (!object(v)) return false;
  return (v.stage === undefined || Object.hasOwn(ALERT_CONFIG.stages, String(v.stage)))
    && (v.soilRisk === undefined || ['unknown','phen','other'].includes(String(v.soilRisk)))
    && ['coastal','ecChannelVerified','waterProbeSupported'].every(k=>v[k]===undefined||typeof v[k]==='boolean')
    && ['ecVerificationReference','waterProbeReference'].every(k=>v[k]===undefined||typeof v[k]==='string'&&String(v[k]).length<=4000)
    && (!v.ecChannelVerified || text(v.ecVerificationReference)) && (!v.waterProbeSupported || text(v.waterProbeReference))
    && (v.harvestAt===undefined || time(v.harvestAt))
    && (v.saturation===undefined || object(v.saturation)&&typeof v.saturation.value==='number'&&Number.isFinite(v.saturation.value)&&v.saturation.value>=0&&v.saturation.value<=100&&time(v.saturation.measuredAt)&&text(v.saturation.readingId));
}
export function validCareEvent(v: unknown): v is CareEvent {
  return object(v)&&text(v.id)&&text(v.gardenId)&&(v.treeId===undefined||text(v.treeId))&&time(v.occurredAt)&&time(v.createdAt)
    && ['lime','fertilizer','watering','flood','drought','flood_ended'].includes(String(v.type))
    && (v.precision===undefined||['day','instant'].includes(String(v.precision)))
    && ['product','unit','note'].every(k=>v[k]===undefined||typeof v[k]==='string'&&String(v[k]).length<=4000)
    && (v.amount===undefined||typeof v.amount==='number'&&Number.isFinite(v.amount)&&v.amount>0);
}
export function validGardenAlert(v: unknown): v is GardenAlert {
  return object(v)&&text(v.id)&&object(v.scope)&&text(v.scope.gardenId)&&(v.scope.treeId===undefined||text(v.scope.treeId))
    && ALERT_CONFIG.rules.some(r=>r.id===v.ruleId)&&['info','chu_y','canh_bao'].includes(String(v.level))
    && ['mo','da_xu_ly','tam_an'].includes(String(v.status))&&['nguon','nen_vuon'].includes(String(v.confidence))
    && text(v.message)&&text(v.readingId)&&time(v.measuredAt)&&time(v.lastEvaluatedAt)
    && ['createdAt','updatedAt'].every(k=>typeof v[k]==='string'&&Number.isFinite(Date.parse(String(v[k]))))
    && ['snoozeUntil','resolvedAt','doneAt'].every(k=>v[k]===undefined||typeof v[k]==='string'&&Number.isFinite(Date.parse(String(v[k]))))
    && ['actions','sourceIds','clearReadingIds'].every(k=>Array.isArray(v[k])&&(v[k] as unknown[]).every(text))
    && Array.isArray(v.trigger)&&v.trigger.every(t=>object(t)&&text(t.param)&&typeof t.value==='number'&&Number.isFinite(t.value)&&typeof t.ref==='number'&&Number.isFinite(t.ref)&&['nguong','nen_vuon'].includes(String(t.refType)));
}
export function validWaterReading(v: unknown): v is AlertReading & {savedAt:number} {
  return object(v)&&v.medium==='water'&&text(v.id)&&text(v.gardenId)&&time(v.measuredAt)&&time(v.savedAt)
    && (v.ecUnit===undefined||v.ecUnit==='µS/cm')&&typeof v.ec==='number'&&Number.isFinite(v.ec)&&v.ec>=0&&['manual','sensor'].includes(String(v.source));
}
export function uniqueReadings(rows: AlertReading[], gardenId: string, until = Infinity): AlertReading[] {
  const byId = new Map<string, AlertReading>();
  for (const r of rows) if (r.gardenId === gardenId && !r.simulated && r.measuredAt <= until && Number.isFinite(r.measuredAt) && r.measuredAt > 0) {
    const key = JSON.stringify([r.gardenId, r.medium, r.deviceId || '', r.id.replace(/^firebase:/, '')]);
    if (!byId.has(key)) byId.set(key, r);
  }
  return [...byId.values()].sort((a,b) => a.measuredAt - b.measuredAt || a.id.localeCompare(b.id));
}
