import { ALERT_CONFIG } from './config';
import type { AlertConfig, Evaluation, GardenAlert } from './types';
/** Replaying old packets or opening the page again does not count as another healthy reading. */
export function reconcileAlerts(previous: GardenAlert[], evaluations: Evaluation[], now: number, config: AlertConfig = ALERT_CONFIG): GardenAlert[] {
  const rows = previous.filter(a=>!a.childIds).map(a=>({...a,clearReadingIds:[...a.clearReadingIds]}));
  for (const e of [...evaluations].sort((a,b)=>a.reading.measuredAt-b.reading.measuredAt)) {
    if (!e.quality.valid) continue;
    const matching=(a:GardenAlert)=>a.scope.gardenId===e.reading.gardenId && a.scope.treeId===e.reading.treeId;
    for (const candidate of e.alerts) {
      if (rows.some(a=>matching(a)&&a.ruleId===candidate.ruleId&&a.lastEvaluatedAt>e.reading.measuredAt)) continue;
      const prior = [...rows].reverse().find(a=>matching(a)&&a.ruleId===candidate.ruleId&&e.reading.measuredAt>=a.measuredAt
        && (a.status!=='da_xu_ly'||e.reading.measuredAt-a.measuredAt<=config.policy.dedupeDays*86400000));
      if (!prior) { rows.push(candidate); continue; }
      const newer=e.reading.measuredAt>prior.lastEvaluatedAt;
      if (e.reading.measuredAt<prior.measuredAt) continue;
      Object.assign(prior,{...candidate,id:prior.id,createdAt:prior.createdAt,updatedAt:newer?candidate.updatedAt:prior.updatedAt,
        status:prior.status==='tam_an'&&Date.parse(prior.snoozeUntil||'')>now?'tam_an':'mo',snoozeUntil:prior.snoozeUntil,doneAt:prior.doneAt,
        clearReadingIds:[],resolvedAt:undefined});
    }
    for (const a of rows) if (matching(a)&&a.status!=='da_xu_ly'&&e.evaluable.includes(a.ruleId)&&!e.alerts.some(v=>v.ruleId===a.ruleId)
      &&e.reading.measuredAt>a.lastEvaluatedAt&&!a.clearReadingIds.includes(e.reading.id)) {
      a.clearReadingIds.push(e.reading.id); a.lastEvaluatedAt=e.reading.measuredAt; a.updatedAt=new Date(now).toISOString();
      if (a.clearReadingIds.length>=config.policy.clearReadings) {a.status='da_xu_ly';a.resolvedAt=a.updatedAt;}
    }
  }
  return rows;
}
export function aggregateGardenAlerts(alerts: GardenAlert[], measuredTreeIds: string[], config: AlertConfig = ALERT_CONFIG): GardenAlert[] {
  const trees=new Set(measuredTreeIds), groups=new Map<string,GardenAlert[]>(), result=[...alerts];
  if (!trees.size) return result;
  for (const a of alerts) if (a.scope.treeId && trees.has(a.scope.treeId) && a.status==='mo') {
    const key=JSON.stringify([a.scope.gardenId,a.ruleId]);groups.set(key,[...(groups.get(key)||[]),a]);
  }
  for (const list of groups.values()) {
    const ids=[...new Set(list.map(a=>a.scope.treeId!))];
    if (ids.length/trees.size<config.policy.aggregateFraction) continue;
    const seed=list[0];result.push({...seed,id:JSON.stringify([seed.scope.gardenId,'garden',seed.ruleId]),scope:{gardenId:seed.scope.gardenId},
      childIds:list.map(a=>a.id),affectedTreeIds:ids,updatedAt:list.reduce((v,a)=>a.updatedAt>v?a.updatedAt:v,seed.updatedAt)});
  }
  return result;
}
