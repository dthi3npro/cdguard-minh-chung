import { ALERT_CONFIG } from './config';
import type { AlertConfig, AlertReading, QualityCode, QualityResult } from './types';
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const repeatCache = new WeakMap<AlertReading[], { threshold:number; ids:Set<string> }>();
const readingKey=(r:AlertReading)=>JSON.stringify([r.gardenId,r.treeId,r.sessionId,r.deviceId,r.id]);
function repeatedIds(history:AlertReading[], threshold:number): Set<string> {
  const cached=repeatCache.get(history); if(cached?.threshold===threshold) return cached.ids;
  const groups=new Map<string,AlertReading[]>(), ids=new Set<string>();
  for(const r of history) if(r.medium==='soil'&&r.sessionId&&r.treeId) {
    const key=JSON.stringify([r.gardenId,r.treeId,r.sessionId,r.deviceId]);groups.set(key,[...(groups.get(key)||[]),r]);
  }
  for(const group of groups.values()) {
    const rows=[...group].sort((a,b)=>a.measuredAt-b.measuredAt||a.id.localeCompare(b.id)); let run:AlertReading[]=[];
    const finish=()=>{if(run.length>=threshold) run.forEach(r=>ids.add(readingKey(r)));};
    for(const r of rows) {
      if(run.length&&!(['ph','ec','moisture','temperature'] as const).every(k=>finite(r[k])&&r[k]===run[0][k])) {finish();run=[];}
      run.push(r);
    }
    finish();
  }
  repeatCache.set(history,{threshold,ids});return ids;
}
export function qualityGate(r: AlertReading, history: AlertReading[] = [], config: AlertConfig = ALERT_CONFIG): QualityResult {
  const q = config.quality, flags: QualityCode[] = [];
  if (typeof r.id!=='string' || !r.id || typeof r.gardenId!=='string' || !r.gardenId || r.ecUnit!==undefined&&r.ecUnit!=='µS/cm' || r.sessionId!==undefined&&typeof r.sessionId!=='string' || !finite(r.measuredAt) || r.measuredAt <= 0 || r.simulated || !['sensor','manual'].includes(r.source)
    || !finite(r.ec) || r.ec < 0 || (r.medium === 'soil' && (!finite(r.ph) || r.ph < 0 || r.ph > 14 || !finite(r.moisture) || r.moisture < 0 || r.moisture > 100 || !finite(r.temperature)))) flags.push('DU_LIEU_LOI');
  if (r.medium === 'soil') {
    if (finite(r.ph) && (r.ph <= q.phLow || r.ph >= q.phHigh)) flags.push('PH_NGOAI_DAI');
    if (finite(r.moisture) && r.moisture < q.moistureLow) flags.push('CHUA_CAM_DAT');
    if (finite(r.temperature) && (r.temperature < q.temperatureLow || r.temperature > q.temperatureHigh)) flags.push('NHIET_LA');
    if (r.legacyFlags?.some(f => ['BOUNDARY_PH_HIGH', 'BOUNDARY_PH_LOW', 'SUSPECT_DRY_OR_ZERO_EC'].includes(f))) flags.push('CO_NGHI_NGO_CU');
  }
  if (r.ec === q.ecZero) flags.push('EC_0');
  // No invented session, and no quadratic scan for every sample in a baseline.
  if(r.sessionId&&r.treeId) {
    const rows=history.some(v=>v.id===r.id&&v.gardenId===r.gardenId)?history:[...history,r];
    if(repeatedIds(rows,q.repeats).has(readingKey(r))) flags.push('LAP_Y_HET');
  }
  return { valid: flags.length === 0, flags: [...new Set(flags)] };
}
