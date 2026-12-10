import type {Garden} from '../types';
import type {DetailedMeasurement} from './roomStorageService';
import {getLabLinks} from './researchData';
import {normalizeLimingHistory} from './gardenLiming';
import {selectKnowledgeProtocols,type KnowledgeContext} from './knowledgeProtocolSelector';
import {careEventsForGarden} from './gardenAlertService';
import {listWaterReadings} from './waterReadingService';
import {fieldJournal} from './fieldJournalService';
import {paperPhMethod} from './manualPhStorage';
import rules from '../alerts/alertRules.json';

function treeCareEvents(garden:Garden,treeId:string,now:number){
 try {
  return careEventsForGarden(garden).filter(e=>e.gardenId===garden.id&&(!e.treeId||e.treeId===treeId)&&e.occurredAt<=now)
   .sort((a,b)=>b.occurredAt-a.occurredAt);
 } catch { return []; }
}

const localDay=(at:number)=>Math.floor((at+7*3600000)/86400000);
const afterReading=(e:ReturnType<typeof treeCareEvents>[number],measuredAt:number)=>
 e.precision==='day'?localDay(e.occurredAt)>localDay(measuredAt):e.occurredAt>measuredAt;

export function readingCareTimeline(garden:Garden,reading:DetailedMeasurement,now:number){
 const readingAgeMinutes=Math.floor((now-reading.timestamp)/60000);
 const days=Math.floor(readingAgeMinutes/1440),hours=Math.floor(readingAgeMinutes/60);
 const age=days>0?`${days} ngày`:hours>0?`${hours} giờ`:readingAgeMinutes>0?`${readingAgeMinutes} phút`:'chưa tới 1 phút';
 const events=treeCareEvents(garden,reading.spotId,now);
 const after=events.find(e=>afterReading(e,reading.timestamp));
 const sameDay=events.find(e=>e.precision==='day'&&localDay(e.occurredAt)===localDay(reading.timestamp));
 const labels={lime:'bón vôi',fertilizer:'bón phân',watering:'tưới',flood:'ngập',flood_ended:'hết ngập',drought:'khô hạn'};
 const date=(at:number)=>new Date(at).toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'});
 const event=after??sameDay;
 const amendment=events.find(e=>(e.type==='lime'||e.type==='fertilizer')
  &&(afterReading(e,reading.timestamp)||e.precision==='day'&&localDay(e.occurredAt)===localDay(reading.timestamp)));
 const summary=`Số đo cách đây ${age}.`+(after
  ? ` Sau lần đo có ghi nhận ${labels[after.type]} (${date(after.occurredAt)}). Dùng số đo này làm mốc trước sự kiện.`
  : sameDay?` Cùng ngày có ghi nhận ${labels[sameDay.type]}, chưa rõ xảy ra trước hay sau lần đo.`:'');
 return {readingAgeMinutes,summary,eventId:event?.id??null,eventType:event?.type??null,eventAt:event?.occurredAt??null,amendmentAt:amendment?.occurredAt??null};
}

export function knowledgeContextForReading(garden:Garden,reading:DetailedMeasurement,history:DetailedMeasurement[],stage:string,now:number,standingWaterNow=false):KnowledgeContext{
 const n=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)?v:null;
 const l=normalizeLimingHistory(garden.limingHistory);
 const previous=history.filter(r=>r.gardenId===garden.id&&r.spotId===reading.spotId&&r.corner===reading.corner&&r.deviceId===reading.deviceId&&r.manualMethod===reading.manualMethod&&r.phMethod===reading.phMethod&&r.ecMethod===reading.ecMethod&&r.quality?.depthCm===reading.quality?.depthCm&&!r.simulated&&!r.researchSource&&r.timestamp<reading.timestamp&&r.timestamp>0).sort((a,b)=>b.timestamp-a.timestamp)[0];
 let lab:ReturnType<typeof getLabLinks>[number]|undefined;
 try{lab=getLabLinks(garden.id).filter(x=>x.treeId===reading.spotId&&x.measurementId===reading.id&&x.measuredAt===reading.timestamp).sort((a,b)=>b.updatedAt-a.updatedAt)[0];}catch{/* No lab result is inferred when storage is unavailable. */}
 const stored=<T>(fn:()=>T,fallback:T)=>{try{return fn();}catch{return fallback;}};
 const events=treeCareEvents(garden,reading.spotId,now);
 const water=stored(()=>listWaterReadings(garden.id),[]).find(r=>r.measuredAt<=now);
 const flood=events.find(e=>e.type==='flood'||e.type==='flood_ended');
 const standingWater=standingWaterNow?true:flood&&afterReading(flood,reading.timestamp)
  ?flood.type==='flood':reading.standingWater??(flood?flood.type==='flood':null);
 const photo=stored(()=>fieldJournal.listNotes(garden.id),[]).find(x=>x.treeId===reading.spotId&&x.createdAt<=now&&x.leafAnalysis&&['attention','likely_disease','healthy'].includes(x.leafAnalysis.status));
 const leaf=photo?.leafAnalysis;
 return {gardenContext:{gardenId:garden.id,gardenName:garden.name,soilTexture:garden.soilTexture||'unknown',soilTypeDeclared:garden.soilType||null,
  waterCondition:{waterSource:garden.waterSource||null,waterEcUsCm:water?.ec??null,salinityRiskSeason:rules.policy.dryMonths.includes(new Date(now+7*3600000).getUTCMonth()+1),...garden.knowledgeWater},
  limingHistoryShared:{status:l.status,scope:'garden_shared',product:l.product||null,amountKg:l.unit==='kg'?l.amount:l.unit==='g'&&l.amount!=null?l.amount/1000:l.amountPerTreeKg??null,appliedOn:l.appliedOn||null}},
 treeContext:{treeId:reading.spotId,treeName:reading.locationName,growthStage:stage,corner:reading.corner??null,siteContext:reading.siteContext??null,
  measurement:{measurementId:reading.id,measuredAt:new Date(reading.timestamp).toISOString(),method:reading.phMethod==='water_1_5'?'lab_ph_h2o':reading.phMethod==='cacl2_0_01M'?'lab_ph_cacl2':reading.deviceId?'es_soil_7in1':reading.manualMethod===paperPhMethod?'manual_ph_paper':'manual_ph_meter',
   ecMethod:reading.ecMethod??null,depthCm:reading.quality?.depthCm??null,ph:n(reading.ph),ecDsM:reading.ecMethod==='irrigation_water'?null:n(reading.ec),moisturePct:n(reading.moisture),tempC:n(reading.temperature),nRaw:n(reading.n),pRaw:n(reading.p),kRaw:n(reading.k),standingWater,qualityFlags:reading.qualityFlags??[]},
  comparableHistory:{comparable:!!previous,previousEcDsM:reading.ecMethod==='irrigation_water'?null:n(previous?.ec),previousPh:n(previous?.ph)},
  recentActions:reading.recentCareActions??events.slice(0,8).map(e=>({actionType:e.type,description:[e.product,e.note].filter(Boolean).join(' · '),performedOn:new Date(e.occurredAt).toISOString()})),
  leafObservation:reading.leafObservation??(leaf?{camAiLabel:leaf.title,confidencePct:leaf.confidence*100,uncertaintyNote:'Gợi ý từ ảnh lá, chưa xác nhận bệnh hay nguyên nhân Cd.'}:null),
  labResults:lab?{cdTotalMgKg:lab.cdTotalMgKg??lab.totalCdMgKg??null,cdExtractableUgKg:lab.cdLabileCaCl2UgKg??lab.availableCdUgKg??null,cdFruitMgKgFresh:lab.cdFruitMgKgFresh??null,cdFruitMethod:lab.method??null,sampledAt:lab.sampledAt??null,belowLoq:lab.belowLoq??false}:null}};
}
export function knowledgePlanForReading(g:Garden,r:DetailedMeasurement|undefined,history:DetailedMeasurement[],stage:string,now:number,standingWaterNow=false){
 if(!r||r.gardenId!==g.id||r.simulated||r.researchSource||!Number.isFinite(r.timestamp)||r.timestamp<=0||r.timestamp>now)return null;
 return selectKnowledgeProtocols(knowledgeContextForReading(g,r,history,stage,now,standingWaterNow),now);
}
