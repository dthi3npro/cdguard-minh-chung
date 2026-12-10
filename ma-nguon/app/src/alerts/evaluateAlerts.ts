import { ALERT_CONFIG, ALERT_SOURCES, ruleReady, sourcesReady } from './config';
import { buildBaseline, deviates } from './baseline';
import { qualityGate } from './qualityGate';
import { uniqueReadings } from './adapters';
import type { AlertConfig, AlertContext, AlertReading, AlertSource, Evaluation, GardenAlert, Metric } from './types';
const DAY = 86400000;
export function approximateSalinity(ecMicro: number, config = ALERT_CONFIG): number | null {
  return sourcesReady(config.water.sourceIds) && config.water.factor !== null && Number.isFinite(ecMicro)
    && ecMicro >= config.water.minEC && ecMicro < config.water.maxEC ? ecMicro / 1000 * config.water.factor : null;
}
export function evaluateAlerts(r: AlertReading, history: AlertReading[], context: AlertContext, config: AlertConfig = ALERT_CONFIG, sources: AlertSource[] = ALERT_SOURCES): Evaluation {
  const past = uniqueReadings(history, context.gardenId, r.measuredAt);
  const quality = qualityGate(r, past, config), baseline = buildBaseline([...past, r], context.gardenId, r.measuredAt, r.id, config);
  const output: Evaluation = { reading: r, quality, baseline, alerts: [], evaluable: [] };
  if (r.gardenId !== context.gardenId || r.measuredAt > context.now || r.measuredAt < context.now-config.policy.baselineDays*DAY || !quality.valid) return output;
  const soil = r.medium === 'soil', profile = context.profile, stage = context.stage && context.stage !== 'unknown' ? context.stage : profile.stage || 'unknown';
  const events = context.events.filter(e => e.gardenId === r.gardenId && (!e.treeId || e.treeId === r.treeId) && e.occurredAt <= r.measuredAt).sort((a,b) => b.occurredAt-a.occurredAt);
  const latest = (type: string) => events.find(e => e.type === type);
  const elapsedDays = (event: typeof events[number], at: number) => event.precision === 'day' ? (Date.parse(new Date(at).toLocaleDateString('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}))-Date.parse(new Date(event.occurredAt).toLocaleDateString('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'})))/DAY : (at-event.occurredAt)/DAY;
  const age = (type: string) => latest(type) ? elapsedDays(latest(type)!,r.measuredAt) : Infinity;
  const nowLime = context.events.filter(e => e.gardenId === r.gardenId && (!e.treeId || e.treeId === r.treeId) && e.type === 'lime' && e.occurredAt <= context.now).sort((a,b) => b.occurredAt-a.occurredAt)[0];
  const limeRule = config.rules.find(x => x.id === 'VOI_DANG_PHAN_UNG')!;
  const recentLime = ruleReady(limeRule, sources) && nowLime && elapsedDays(nowLime,context.now) < limeRule.params.days!;
  const valid = past.filter(v => v.id !== r.id && v.medium === 'soil' && qualityGate(v, past, config).valid);
  const sameTree = valid.filter(v => v.treeId === r.treeId && !!r.treeId && (r.corner === undefined || v.corner === r.corner));
  const previous = sameTree.at(-1);
  const ecVerified = profile.ecChannelVerified === true && !!profile.ecVerificationReference?.trim();
  const ecHigh = deviates(r.ec, baseline.ec, 'high', config), dry = deviates(r.moisture, baseline.moisture, 'low', config);
  const readyMetric = (m: Metric) => baseline[m].ready && baseline[m].mad !== null && baseline[m].mad! > 0;
  const flood = latest('flood'), floodEnded = latest('flood_ended');
  const activeFlood = flood && (!floodEnded || flood.occurredAt > floodEnded.occurredAt);
  const wetRule = config.rules.find(x => x.id === 'UNG_RE')!;
  const wetLimit = profile.saturation && profile.saturation.measuredAt <= r.measuredAt ? profile.saturation.value : readyMetric('moisture') ? baseline.moisture.p95 : null;
  const wet = typeof r.moisture === 'number' && wetLimit != null && r.moisture >= wetLimit;
  const priorWet = sameTree.find(v => v.measuredAt >= r.measuredAt - wetRule.params.historyDays! * DAY
    && r.measuredAt-v.measuredAt >= wetRule.params.hours! * 3600000 && v.moisture! >= wetLimit!);
  const suspectedFlood = !!activeFlood || (wet && !!priorWet);
  const severe = config.rules.find(x => x.id === 'PH_RAT_CHUA')!;
  for (const rule of config.rules) {
    if (!ruleReady(rule, sources)) continue;
    const p = rule.params;
    const waterRule = rule.id.startsWith('NUOC_');
    if (waterRule ? soil || !ecVerified || !profile.waterProbeSupported || !profile.waterProbeReference?.trim() : !soil) continue;
    if (rule.id.startsWith('EC_') || ['NGHI_NHIEM_MAN','CD_CHUA_MAN_KCL'].includes(rule.id)) {
      if (!ecVerified || !readyMetric('ec')) continue;
    }
    if (['KHO_HON_NEN','KHO_UOT_DOT_NGOT'].includes(rule.id) && !readyMetric('moisture')) continue;
    if (rule.id === 'DAT_NONG_KHO' && (!readyMetric('temperature') || !readyMetric('moisture'))) continue;
    if (rule.id === 'NGUY_CO_THOI_RE' && !baseline.temperature.ready) continue;
    if (rule.id === 'UNG_RE' && !activeFlood && wetLimit == null) continue;
    if (waterRule && approximateSalinity(r.ec!, config) === null) continue;
    output.evaluable.push(rule.id);
    let hit = false, metric: Metric = 'ph', ref = 0;
    switch (rule.id) {
      case 'PH_RAT_CHUA': hit = r.ph! < p.below!; ref=p.below!; break;
      case 'PH_CHUA': hit = r.ph! < p.below! && !(ruleReady(severe,sources) && r.ph! < severe.params.below!); ref=p.below!; break;
      case 'PH_DU_VOI': hit = r.ph! > p.above!; ref=p.above!; break;
      case 'PH_TUT_NHANH': hit = profile.soilRisk === 'phen' && !!previous && previous.ph!-r.ph! >= p.drop! && r.measuredAt-previous.measuredAt <= p.days!*DAY && (age('flood') <= p.days! || age('drought') <= p.days!); ref=previous?.ph || 0; break;
      case 'VOI_DANG_PHAN_UNG': hit=!!recentLime; ref=p.days!; break;
      case 'EC_SAU_BON_PHAN': hit=ecHigh && age('fertilizer') <= p.days!; metric='ec'; ref=baseline.ec.median!; break;
      case 'EC_CAO_KEO_DAI': hit=ecHigh && age('fertilizer') >= p.days! && age('fertilizer') <= p.historyDays! && sameTree.some(v => v.measuredAt > latest('fertilizer')!.occurredAt && v.measuredAt < r.measuredAt && deviates(v.ec, baseline.ec,'high',config)); metric='ec'; ref=baseline.ec.median!; break;
      case 'NGHI_NHIEM_MAN': hit=ecHigh && age('fertilizer') > p.fertilizerDays! && (profile.coastal === true || config.policy.dryMonths.includes(new Date(r.measuredAt).getUTCMonth()+1)); metric='ec'; ref=baseline.ec.median!; break;
      case 'NUOC_TUOI_MAN': { const upper=config.rules.find(x=>x.id==='NUOC_TUOI_RAT_MAN')!; hit=r.ec!>=p.ecAtLeast! && !(ruleReady(upper,sources)&&r.ec!>=upper.params.ecAtLeast!); metric='ec'; ref=p.ecAtLeast!; break; }
      case 'NUOC_TUOI_RAT_MAN': hit=r.ec!>=p.ecAtLeast!; metric='ec'; ref=p.ecAtLeast!; break;
      case 'UNG_RE': hit=suspectedFlood; metric='moisture'; ref=wetLimit ?? r.moisture!; break;
      case 'KHO_HON_NEN': hit=dry && !['xiet_nuoc','truoc_thu_hoach'].includes(stage); metric='moisture'; ref=baseline.moisture.median!; break;
      case 'DANG_XIET_NUOC': hit=stage==='xiet_nuoc'; break;
      case 'NGUNG_TUOI_TRUOC_THU': hit=stage==='truoc_thu_hoach' && !!profile.harvestAt && profile.harvestAt>=r.measuredAt && profile.harvestAt-r.measuredAt<=p.days!*DAY; break;
      case 'KHO_UOT_DOT_NGOT': hit=profile.soilRisk==='phen' && r.moisture!<=baseline.moisture.p10! && sameTree.some(v=>v.measuredAt>=r.measuredAt-p.days!*DAY && v.moisture!>=baseline.moisture.p90!); metric='moisture'; ref=baseline.moisture.p10!; break;
      case 'DAT_NONG_KHO': hit=dry && deviates(r.temperature,baseline.temperature,'high',config); metric='temperature'; ref=baseline.temperature.median!; break;
      case 'NGUY_CO_THOI_RE': hit=(age('flood')<=p.days! || sameTree.some((v,i,rows)=>wetLimit!=null&&v.moisture!>=wetLimit&&r.measuredAt-v.measuredAt<=p.days!*DAY&&rows.slice(i+1).some(other=>other.moisture!>=wetLimit&&other.measuredAt-v.measuredAt>=wetRule.params.hours!*3600000))) && r.temperature!>=baseline.temperature.median!; metric='temperature'; ref=baseline.temperature.median!; break;
      case 'CD_CHUA_MAN_KCL': hit=r.ph!<p.phBelow! && ecHigh && events.some(e=>e.type==='fertilizer'&&/kcl|kali đỏ/i.test(e.product||'')&&r.measuredAt-e.occurredAt<=p.days!*DAY); ref=p.phBelow!; break;
    }
    if (!hit) continue;
    const actions = rule.id === 'PH_CHUA' && recentLime ? rule.actions.filter(a=>!a.includes('Hướng xử lý đất')) : [...rule.actions];
    output.alerts.push({ id: JSON.stringify([r.gardenId,r.treeId||'',rule.id,r.id]), ruleId:rule.id, level:rule.level,
      scope:{gardenId:r.gardenId,...(r.treeId?{treeId:r.treeId}:{})},
      trigger: ['DANG_XIET_NUOC','NGUNG_TUOI_TRUOC_THU'].includes(rule.id) || rule.id==='UNG_RE'&&activeFlood ? [] : [{param:rule.id==='VOI_DANG_PHAN_UNG'?'daysSinceLime':metric,value:rule.id==='VOI_DANG_PHAN_UNG'?Math.floor(elapsedDays(nowLime!,context.now)):r[metric]??0,ref,refType:rule.confidence==='nen_vuon'?'nen_vuon':'nguong'}],
      message:rule.message, actions, sourceIds:rule.sourceIds, confidence:rule.confidence,
      createdAt:new Date(context.now).toISOString(),updatedAt:new Date(context.now).toISOString(),measuredAt:r.measuredAt,
      readingId:r.id,status:'mo',clearReadingIds:[],lastEvaluatedAt:r.measuredAt });
  }
  return output;
}
