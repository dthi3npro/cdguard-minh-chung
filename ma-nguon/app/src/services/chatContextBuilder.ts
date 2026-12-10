import type {Garden,CornerIndex} from '../types';
import {roomStorageService,type DetailedMeasurement,type TreeLocation} from './roomStorageService';
import {effectiveTreeGarden} from './treeCareContext';
import {readingPhIndex} from './phIndex';
import {phSensitivity} from '../utils/phSensitivity';
import {CD_MODEL} from '../utils/cdResearchModel';
import {normalizeSoilTexture,soilTextureLabel} from '../config/soilParams';
import {normalizeLimingHistory,limingSummary,evaluateGardenLimeCrsPersistence} from './gardenLiming';
import {validMetricValue,type VisualMetric} from '../config/metricVisuals';
import {phiYenReview} from '../data/phiYenReadings';
import {buildActionableCrsRemediation,evidenceContextForChat,evidenceReadingPoints,evidenceTaskSources,priorityEvidencePoints} from './evidenceSolutions';
import {pendingIncomingReadings} from './incomingSensorReading';
import {pendingMeasurements} from './measurementOutboxService';
import {moduleChatAccount} from './moduleChatHistory';
import {currentGardenCrs} from './currentGardenCrs';
import {localStorageService} from './localStorageService';
import {fieldJournal,type FieldNote} from './fieldJournalService';
import {knowledgeContextForReading} from './knowledgeContextAdapter';
import {choosePrioritySolution} from './solutionDecision';
import {treeLevelReading} from './treeCornerAggregate';
import {readSoilSheet} from './soilSheetStorage';

export interface ChatRuntimeState {
 screen?:string; online?:boolean|null; deviceOnline?:boolean|null; inboxPending?:number|null;
 outboxPending?:number|null; u?:number; ownerUid?:string; standingWater?:boolean;
}
export interface ChatContextOptions {
 treeId?:string;corner?:CornerIndex;module?:'crs'|'care';now?:number;
 trees?:TreeLocation[];readings?:DetailedMeasurement[];runtime?:ChatRuntimeState;notes?:FieldNote[];
}
const safe=<T>(fn:()=>T,fallback:T)=>{try{return fn();}catch{return fallback;}};
const format=(v:number|null|undefined,n=2)=>typeof v==='number'&&Number.isFinite(v)?v.toLocaleString('vi-VN',{maximumFractionDigits:n}):'—';
const count=(v:unknown)=>typeof v==='number'&&Number.isInteger(v)&&v>=0?v:null;
// Non-cryptographic revision ID for local scope invalidation; no security claim.
const revision=(s:string)=>{let n=2166136261;for(let i=0;i<s.length;i++)n=Math.imul(n^s.charCodeAt(i),16777619);return (n>>>0).toString(16);};

export const CHAT_VISION_NOTE='Kết quả Cam AI là gợi ý trên máy cho một ảnh lá, chưa thẩm định; không là chẩn đoán, không chứng minh lá bị ảnh hưởng bởi Cd, không kèm liều thuốc.';
/** Latest Cam AI photo note of exactly this garden + tree. Photo bytes never enter the chat context. */
export function latestTreeVision(notes:FieldNote[],gardenId:string,treeId:string,now:number){
 const n=notes.filter(x=>x.kind==='photo'&&x.gardenId===gardenId&&x.treeId===treeId&&x.createdAt>0&&x.createdAt<=now&&(x.leafAnalysis||x.leafComparison))
  .sort((a,b)=>b.createdAt-a.createdAt||a.id.localeCompare(b.id))[0];
 if(!n)return null;
 const a=n.leafAnalysis,c=n.leafComparison;
 const confidence=a?.confidence??c?.confidence;
 return {noteId:n.id,recordedAt:n.createdAt,modelVersion:a?.modelVersion??c?.modelVersion??null,status:a?.status??null,
  title:a?.title??c?.predictedLabel??null,classId:a?.classId??c?.predictedClassId??null,
  confidence:typeof confidence==='number'&&Number.isFinite(confidence)?confidence:null,
  userConfirmedLabel:c?.userConfirmedLabel||null,reviewStatus:'unreviewed' as const,
  comparison:c?{readingId:c.soil.readingId,measuredAt:c.soil.measuredAt,ph:Number.isFinite(c.soil.ph)?c.soil.ph:null,crsStored:Number.isFinite(c.soil.crs)?c.soil.crs:null}:null,
  note:CHAT_VISION_NOTE};
}

/** Read-only snapshot. Optional sources support fixture testing without touching a real garden. */
export function buildChatContext(garden:Garden,options:ChatContextOptions={}){
 const now=options.now??Date.now(),runtime=options.runtime??{},module=options.module??'crs';
 const owner=runtime.ownerUid??safe(()=>localStorageService.getUserProfile()?.id??moduleChatAccount(),'guest-device');
 const trees=(options.trees??safe(()=>roomStorageService.getTreeLocations(garden.id),[])).filter(t=>t.gardenId===garden.id);
 const tree=options.treeId?trees.find(t=>t.id===options.treeId):undefined;
 const profile=effectiveTreeGarden(garden,tree);
 const ids=new Set(trees.map(t=>t.id));
 const ownLime=profile.limingHistory?.scope==='tree_override';
 const lime=normalizeLimingHistory(profile.limingHistory);
 const limeState=evaluateGardenLimeCrsPersistence(lime,now);
 const records=(options.readings??safe(()=>roomStorageService.getMeasurements(garden.id),[])).filter(r=>r.gardenId===garden.id&&ids.has(r.spotId)
  &&r.timestamp>0&&r.timestamp<=now&&!r.simulated&&!r.researchSource&&!/^demo[-_]/i.test(r.id)&&!/mô phỏng/i.test(r.notes||'')&&!phiYenReview(r).excluded)
  .sort((a,b)=>b.timestamp-a.timestamp||a.id.localeCompare(b.id));
 const eligible=records.filter(r=>readingPhIndex(garden,r,now).analysis?.phUsed!=null);
 const perTree=trees.flatMap(t=>{const r=eligible.find(r=>r.spotId===t.id);return r?[r]:[];});
 const sensitive=perTree.filter(r=>r.ph<5).length;
 const treeRecords=tree?records.filter(r=>r.spotId===tree.id):[];
 const scoped=treeRecords.filter(r=>options.corner==null||r.corner===options.corner);
 const allPoints=tree?evidenceReadingPoints(profile,tree.id,treeRecords,now):[];
 const points=options.corner==null?allPoints:allPoints.filter(point=>point.corner===options.corner);
 const cornerReadings=[1,2,3,4].map(corner=>{
  const point=allPoints.find(p=>p.corner===corner),row=point?.reading;
  return {corner,id:row?.id??null,measuredAt:row?.timestamp??null,ph:row?.ph??null,ec:row?.ec??null,moisture:row?.moisture??null,temperature:row?.temperature??null,n:row?.n??null,p:row?.p??null,k:row?.k??null,
   crs:point?.analysis?.crsDisplay??null,simulated:!!(row?.simulated||row?.synthetic)};
 });
 const selectedPoint=options.corner==null?(priorityEvidencePoints(points,now)[0]??points[0]):points[0];
 const latest=selectedPoint?.reading;
 // Compare same corner and measurement method/device; do not infer a trend across two places or instruments.
 const comparable=latest?eligible.filter(r=>r.spotId===latest.spotId&&r.id!==latest.id&&r.timestamp<latest.timestamp
  &&(latest.corner==null?r.corner==null:r.corner===latest.corner)&&!!latest.deviceId&&r.deviceId===latest.deviceId
  &&r.quality?.depthCm===latest.quality?.depthCm&&selectedPoint.source!==null&&readingPhIndex(profile,r,now).source===selectedPoint.source):[];
 const previous=comparable[0];
 const current=latest?readingPhIndex(profile,latest,now).analysis:null,prior=previous?readingPhIndex(profile,previous,now).analysis:null;
 const metrics=Object.fromEntries((['ph','ec','moisture','temp','n','p','k'] as VisualMetric[]).map(k=>{
  const v=latest?.[k==='temp'?'temperature':k];return[k,validMetricValue(k,v)?v:null];
 })) as Record<VisualMetric,number|null>;
 const inputU=runtime.u??.1,u=Number.isFinite(inputU)&&inputU>=0?inputU:null;
 const sensitivity=current?.crsRaw!=null&&u!==null?phSensitivity(latest!.ph,u,current.L??0):null;
 const plan=evidenceContextForChat(profile,latest,comparable,now,tree?.stage);
 const remediation=tree&&latest&&!['PROT-VERIFY-01','PROT-LAB-CD-01','PROT-DRAIN-01','PROT-SALINITY-01'].includes(plan.protocolPlan?.protocolId||'')
  ?buildActionableCrsRemediation(garden,tree,latest,comparable,now):null;
 const outbox=safe(()=>pendingMeasurements().filter(e=>e.ownerUid===owner&&e.gardenId===garden.id),null);
 const legacy=safe(()=>roomStorageService.getPendingSyncQueue().filter(r=>r.gardenId===garden.id),null);
 const pendingIds=outbox&&legacy?new Set([...outbox.map(x=>x.recordId),...legacy.map(r=>r.id)]).size:null;
 const inbox=runtime.inboxPending!==undefined?count(runtime.inboxPending):safe(()=>pendingIncomingReadings(owner,garden.deviceId).length,null);
 const outboxCount=runtime.outboxPending!==undefined?count(runtime.outboxPending):pendingIds;
 const latestMeasurementId=latest?.id??(tree?'none':records[0]?.id??'none');
 const gardenRevision=revision(perTree.map(r=>`${r.spotId}:${r.id}:${r.timestamp}`).join('|'));
 const notes=options.notes??safe(()=>fieldJournal.listNotes(garden.id),[]);
 const vision=tree?latestTreeVision(notes,garden.id,tree.id,now):null;
 const solution=tree?choosePrioritySolution({garden:profile,tree,reading:treeLevelReading(profile,tree.id,treeRecords,now)?.reading??latest,
  history:treeRecords,notes,now,standingWater:runtime.standingWater,stage:tree.stage&&tree.stage!=='unknown'?tree.stage:garden.careProfile?.stage,soilSheet:safe(()=>readSoilSheet(garden.id,tree.id),null)}):null;
 const priorityChecklist=solution?{title:solution.title,why:solution.why,steps:solution.steps.map(step=>({what:step.what,how:step.how})),sources:solution.sources}:null;
 const profileRevision=revision(JSON.stringify([garden.soilTexture,garden.limingHistory,tree?.limingHistory,tree?.estimatedProfileFields,tree?.height,tree?.canopyWidth,cornerReadings.map(row=>row.id),tree?.stage??garden.careProfile?.stage,plan.protocolPlan?.labOverride,plan.protocolPlan?.protocolId,plan.timeline?.eventId,plan.timeline?.eventAt]));
 const contextKey=[owner,module,garden.id,options.treeId??'@garden',latestMeasurementId,latest?.corner??options.corner??'@priority',tree?(vision?`tree~${vision.noteId}`:'tree'):gardenRevision,profileRevision].map(encodeURIComponent).join(':');
 const aggregate=currentGardenCrs(garden.id,trees.map(t=>t.id),records,now);
 const knowledge=latest&&tree?knowledgeContextForReading(garden,latest,comparable,tree.stage||garden.careProfile?.stage||'unknown',now):null;
 const treeProfile=tree?{heightM:tree.height??null,canopyDiameterM:tree.canopyWidth??null,estimatedFields:tree.estimatedProfileFields??[],
  limeScope:ownLime?'tree_override':'garden_shared',liming:lime,gramsPerCm2:limeState.gramsPerCm2,gramsPerCm3:limeState.gramsPerCm3,
  daysElapsed:limeState.daysElapsed,persistenceDays:limeState.persistenceDays,
  formulaBranch:current?.crsRaw==null?null:current.L!=null?'ph_and_lime':'ph_only',cornerReadings,
  dataUseNote:'Chỉ diễn giải lịch sử đã ghi. Số kích thước đánh dấu ước tính và các bản đo mô phỏng không dùng để kê lượng vôi.'}:null;
 const structuredContext=knowledge?{contextVersion:'cdguard-chat-ctx-v2-20261113',capturedAt:new Date(now).toISOString(),
  gardenContext:{...knowledge.gardenContext,provenanceConfidence:{soilTextureSource:'Hồ sơ vườn',limingSource:'Lịch sử chung vườn',waterSourceReliability:'Thông tin đã ghi; không suy EC đất thành nước'}},
  treeContext:{...knowledge.treeContext,measurement:knowledge.treeContext.measurement?{...knowledge.treeContext.measurement,npkConfidence:'sensor_estimate_uncalibrated_do_not_dose'}:null,
   modelPrediction:current?{modelVersion:CD_MODEL.version,crsRaw:current.crsRaw,crsDisplay:current.crsDisplay,band:current.band.label,cdPredUgKg:current.cPred,cdUnit:current.cdUnit,status:current.status,calibrationDomainPh:[4.445,7.565],uncertaintyNote:'Mô hình sàng lọc, không thay xét nghiệm'}:null},
  appContext:{currentScreen:runtime.screen||'Trợ lý CRS',selectedProtocols:plan.protocolPlan?[plan.protocolPlan.protocolId]:[],activeChecklist:plan.protocolPlan?.selectedActions.map(a=>a.title)??[],scheduledTasks:safe(()=>fieldJournal.listTasks(garden.id),[]).filter(x=>x.treeId===tree!.id&&x.status==='todo'&&x.dueAt).slice(0,5).map(x=>x.title),missingCriticalInputs:plan.protocolPlan?.missingInputs??[]}}:null;
 return {structuredContext,protocolPlan:plan.protocolPlan,version:'chat-context-v1-20261110',capturedAt:now,contextKey,module,latestMeasurementId,
  garden:{id:garden.id,name:garden.name,region:{province:garden.province||null,district:garden.district||null,ward:garden.ward||null},
   soilTypeDeclared:garden.soilType||null,soilTexture:normalizeSoilTexture(garden.soilTexture),soilTextureLabel:soilTextureLabel(garden.soilTexture),
   liming:normalizeLimingHistory(garden.limingHistory),limingText:limingSummary(garden.limingHistory),
   totalTrees:trees.length,declaredTreeCount:garden.declaredTreeCount??null,treesWithEligiblePh:perTree.length,
   sensitivePhBelow5:{count:sensitive,denominator:perTree.length,totalTrees:trees.length,ratio:perTree.length?sensitive/perTree.length:null,note:'Thống kê pH < 5 theo yêu cầu; không là ngưỡng nguy hiểm Cd hay xác suất.'},
   currentCrsMean:aggregate.mean,currentCrsCount:aggregate.count},
  tree:tree?{id:tree.id,name:tree.name,corner:latest?.corner??options.corner??null,latestMeasurementId:latest?.id??null,
   measuredAt:latest?.timestamp??null,deviceId:latest?.deviceId??null,readingSource:latest?.synthetic?'Dữ liệu mô phỏng':selectedPoint?.source??null,metrics,profile:treeProfile,
   units:{ph:'pH',ec:'dS/m',moisture:'%',temp:'°C',n:null,p:null,k:null},npkNote:'N/P/K là ước lượng cảm biến; chưa xác nhận đơn vị hoặc mức đủ/thiếu.',
   result:current?{version:current.version,crs:current.crsRaw,cd:current.cPred,cdUnit:current.cdUnit,band:current.band.label,status:current.status,reasons:current.reasons}:null,
   sensitivity,uncertaintySource:u===null?'invalid':'assumed',uncertaintyNote:'±u là giả định để phân tích độ nhạy, không phải sai số đầu dò đã kiểm định hay khoảng tin cậy.',
   previousMeasurementId:previous?.id??null,previousPh:prior?.phUsed??null,previousCrs:prior?.crsRaw??null,
   deltaPh:current?.phUsed!=null&&prior?.phUsed!=null?current.phUsed-prior.phUsed:null,
   deltaCrs:current?.crsRaw!=null&&prior?.crsRaw!=null?current.crsRaw-prior.crsRaw:null,
   sameLimeInput:current&&prior?current.L===prior.L:null,
   missingData:[...Object.entries(metrics).filter(([,v])=>v===null).map(([k])=>k),...(!previous?['Lần đo trước cùng góc và cùng thiết bị/cách đo']:[])],
   excludedFromContext:scoped.length-(latest?1:0)-comparable.length,
   vision,visionComparedWithLatest:!!(vision?.comparison&&latest&&vision.comparison.readingId===latest.id)}:null,
  app:{screen:runtime.screen?.slice(0,120)||`Trợ lý ${module==='crs'?'CRS':'chăm sóc'}`,online:runtime.online??(typeof navigator!=='undefined'?navigator.onLine:null),
   deviceOnline:runtime.deviceOnline??null,inboxPending:inbox,outboxPending:outboxCount,storageStatus:outbox&&legacy?'readable':'unavailable',
   scopeError:options.treeId&&!tree?'Cây không thuộc vườn đang chọn.':null,suitableChecks:plan.suitableChecks,needsData:plan.needsData,careTimeline:plan.timeline,remediation,priorityChecklist},
  policy:{modelVersion:CD_MODEL.version,noNewDoses:true,noAutonomousActions:true,noTraining:true}};
}
export type ChatContext=ReturnType<typeof buildChatContext>;

/** Short deterministic facts precede both local and hosted answers, never fabricated by an LLM. */
export function chatContextAnchor(c:ChatContext,brief=false){
 const scope=`**${c.garden.name}${c.tree?` · ${c.tree.name}${c.tree.corner?` · góc ${c.tree.corner}`:''}`:' · Toàn vườn'}**`;
 if(brief)return scope;
 if(c.app.scopeError)return `${scope}\n${c.app.scopeError} Chưa dùng số đo cây khác.`;
 const t=c.tree;
 return `${scope}\nSa cấu của vườn: ${c.garden.soilTextureLabel}. `+(t?
  t.metrics.ph!==null?`pH ${format(t.metrics.ph)}${t.previousPh!==null?` (trước ${format(t.previousPh)}; ΔpH ${format(t.deltaPh)})`:'. Chưa có lần trước cùng góc/cách đo để so'}. `
   +(t.result?.crs==null?'Chưa tính CRS/Cd của lần này. ':'')
   +(t.missingData.length?`Còn thiếu: ${t.missingData.slice(0,3).join(', ')}.`:'')
   :'Chưa có pH hợp lệ của cây này; không mượn số đo cây khác.':`${!c.garden.treesWithEligiblePh?'Chưa có mẫu hợp lệ trong vườn đang chọn. ':''}${c.garden.treesWithEligiblePh}/${c.garden.totalTrees} cây có pH đủ điều kiện; tỷ lệ pH dưới 5 là ${c.garden.sensitivePhBelow5.ratio===null?'chưa tính':format(c.garden.sensitivePhBelow5.ratio*100)+'%'} trên các cây có số đo.`);
}

/** Explicit state/temporal questions use deterministic evidence instead of asking an LLM to calculate. */
export function contextualFollowupReply(question:string,c:ChatContext):string|null{
 const q=question.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/đ/g,'d'),t=c.tree;
 const follow=c.protocolPlan?.followUp;
 const timeline=c.app.careTimeline?.summary;
 if(t&&c.app.priorityChecklist&&/(?:vi sao|tai sao|ly do).*(?:checklist|giai phap|uu tien|buoc dau)|(?:checklist|giai phap).*(?:vi sao|tai sao|co hop ly)/.test(q)){
  const {title,why,steps}=c.app.priorityChecklist;
  return `**${title}**\n${why}\n\nBước đầu: ${steps[0]?.what??'chưa có'}. ${steps[0]?.how??''}\n\nNếu tình trạng ngoài vườn đã đổi, hãy mô tả điều bạn quan sát được để mình đối chiếu lại.`;
 }
 if(/\b(?:cay khac|vuon khac|doi cay|doi vuon|tat ca cac vuon|so sanh cac vuon|chua doi cay)\b/.test(q))return 'Trợ lý đang dùng phạm vi đã chọn. Muốn xem cây khác, chọn lại ở mục Phạm vi. Muốn xem vườn khác, đổi vườn trước khi hỏi.';
 if(/so le.*giay thu|(?:nhap|luu|chon).*(?:ph|giay thu)|(?:ph|giay thu).*nhap/.test(q)&&/(?:nhap|bam dau|giay thu|may do|thu cong)/.test(q))
  return 'Mở Hôm nay → Đo đất → Đo CRS, rồi chọn cây và góc. Chọn màu giấy thử theo bảng trên hộp (chọn Mốc 0,5 nếu có số lẻ) hoặc mở Nhập số máy đo pH để gõ số. Bấm Lưu pH, rồi kiểm tra lại trong hồ sơ cây.';
 if(t&&/\b(?:dong nuoc|nuoc dong|ung nuoc|u nuoc|ngap ung)\b/.test(q)&&!/khong (?:co )?(?:dong nuoc|nuoc dong|ung nuoc|u nuoc|ngap ung)/.test(q))
  return 'Theo tình trạng bạn vừa mô tả, ưu tiên khơi thông đường thoát nước quanh gốc. Tạm ngừng tưới và hoãn rải vôi, phân ở vùng đang đọng nước. Có thể đánh dấu “Gốc cây đang đọng nước” trong Giải pháp để checklist hiện theo tình trạng này.';
 if(t&&t.metrics.ph===null&&/\b(?:chua do|doan ph)\b/.test(q))
  return 'Cây chưa có pH hợp lệ, nên chưa tính được CRS. Mở Đo đất → Đo CRS, chọn đúng cây và góc rồi lưu pH thực đo.';
 if(t&&c.module==='care'&&!/\bnpk\b/.test(q)&&/\b(?:ec|do am|kali|dat (?:nay chua|uot|kho)|dat man|dat hoi chua)\b/.test(q)){
  if(/\bec\b|dat man/.test(q))return t.metrics.ec===null?'Chưa có EC của lần đo đang xem.':`EC đã lưu: ${format(t.metrics.ec,3)} dS/m. EC phản ánh độ dẫn điện, có liên quan đến muối hòa tan. Cần đối chiếu cách đo, độ ẩm và lần đo trước khi kết luận đất mặn.`;
  if(/\bkali\b/.test(q))return `K của lần đo đang xem: ${format(t.metrics.k)}. ${t.npkNote}`;
  if(/\bdo am\b|dat (?:uot|kho)/.test(q))return `Độ ẩm của lần đo đang xem: ${format(t.metrics.moisture)}%. Xem tình trạng đất hiện tại và giai đoạn cây trước khi đổi tưới. Nếu có đọng nước, ưu tiên thoát nước.\n\n${timeline??''}`;
  return `pH đã lưu: ${format(t.metrics.ph)}. ${t.metrics.ph===null?'Chưa đủ số đo để đánh giá độ chua.':t.metrics.ph<5.5?'Thấp hơn khoảng quản lý 5,5–6,5 đang dùng trong app. Xem bước phù hợp trong Giải pháp trước khi thay đổi vật tư.':t.metrics.ph<=6.5?'Nằm trong khoảng quản lý 5,5–6,5 của app.':'Cao hơn khoảng quản lý 5,5–6,5 của app.'}`;
 }
 if(t&&c.module==='crs'&&/rui ro|nguy co|co dang lo|co nguy hiem/.test(q)){
  const result=t.result;
  if(!result||result.status!=='research'||result.crs===null)return `**Chưa đủ căn cứ đánh giá CRS của ${t.name}.** pH đang có: ${format(t.metrics.ph)}. ${result?.reasons.join(' ')||'Chưa có kết quả hợp lệ cho lần đo đang chọn.'} Mở CRS → Kết quả để xem lý do; không dùng điểm của cây khác.`;
  const location=t.corner?`${t.name}, góc ${t.corner}`:t.name;
  const riskLevel=result.band.replace(/^Chỉ số /,'');
  const trend=t.sameLimeInput===true&&t.deltaPh!==null&&t.deltaPh<0
   ?`pH giảm từ ${format(t.previousPh)} xuống ${format(t.metrics.ph)} tại cùng góc. Với cùng đầu vào vôi, đất chua hơn làm CRS dự đoán tăng.`:'';
  const checks=c.app.suitableChecks.slice(0,2);
  const sources=[...new Map(checks.flatMap(evidenceTaskSources).map(s=>[s.url,s])).values()].slice(0,2);
  return [
   `**${location}: Nguy cơ Cd linh động mức ${riskLevel} theo CRS.** CRS ${format(result.crs)}/100. pH ${format(t.metrics.ph)}.`,
   trend,
   `Cd linh động dự đoán ${format(result.cd,4)} ${result.cdUnit}; không phải số đo Cd trực tiếp.`,
   'Mức CRS này chỉ là kết quả sàng lọc trong mô hình; không kết luận đất hay quả đã an toàn cadimi.',
   ...checks.map(task=>`**${task.title}**\n${task.reason}\n${task.steps.slice(0,2).map(step=>'• '+step).join('\n')}`),
   sources.length?'Nguồn: '+sources.map(s=>`[${s.title}](${s.url})`).join(' · '):'',
  ].filter(Boolean).join('\n\n');
 }
 if(t&&/(?:lan do|so do|do dat).*(?:cach day|tu khi nao|da lau)|(?:cach day bao lau|do luc nao)/.test(q)){
  return timeline??'Chưa có lần đo đã lưu trong phạm vi cây và góc đang xem.';
 }
 if(t&&follow&&/(?:bao lau|bao gio|khi nao|may ngay|lich).*(?:do lai|kiem tra|theo doi)|do lai.*(?:khi nao|bao lau)/.test(q)){
  const days=follow.earliestDays===null?'Chưa xác định ngày cố định':follow.latestDays===null?`${follow.earliestDays} ngày`:`${follow.earliestDays}–${follow.latestDays} ngày`;
  return [`**${t.name} · Lịch kiểm tra**`,timeline,`${days}. Tính từ: ${follow.triggerEvent}.`,`Cần kiểm tra: ${follow.measurements.join(' · ')}.`,follow.delayConditions.length?`Hoãn khi: ${follow.delayConditions.join(' · ')}.`:''].filter(Boolean).join('\n\n');
 }
 if(/man hinh nao|dang o|inbox|outbox|cho (?:luu|xac nhan|dong bo)|dong bo|ket noi|offline|online/.test(q))return `Bạn đang ở ${c.app.screen}. Có ${c.app.inboxPending??'chưa rõ số'} bản đo chờ xác nhận và ${c.app.outboxPending??'chưa rõ số'} bản chờ đồng bộ của vườn. Số đo đã lưu vẫn xem được khi mất mạng. ${c.app.online===false?'Máy đang offline.':c.app.online===true?'Máy đang có mạng; điều này chưa chứng minh thiết bị đo đang online.':'Chưa rõ kết nối mạng.'} Mở “Số đo mới nhất” để kiểm tra cây/góc và trạng thái lưu.`;
 if(t&&/\b(?:benh|tinh trang|anh|chup|vet|dom|chay|vang|heo|kho) la\b|\bla (?:cay|bi|vang|chay|heo|kho|dom|sau rieng|nay)\b|cam ai/.test(q)){
  const v=t.vision,soil=t.metrics.ph!==null?`pH ${format(t.metrics.ph)}${t.result?.crs!=null?`, CRS ${format(t.result.crs)} (${t.result.band}${t.result.status==='outside'?', ngoài miền hiệu chỉnh':''})`:', chưa tính CRS'}`:'chưa có pH hợp lệ của cây này';
  const leafText=v?`Ảnh lá gần nhất của ${t.name} (${new Date(v.recordedAt).toLocaleDateString('vi-VN')}): Cam AI gợi ý “${v.title??'chưa rõ'}”${v.confidence!==null?`, điểm nhóm ảnh ${format(v.confidence,0)}/100`:''}${v.status==='unclear'?' (ảnh chưa đủ rõ)':''}${v.userConfirmedLabel?`; nhãn bạn ghi: ${v.userConfirmedLabel}`:''}. Kết quả chưa thẩm định.`
   :`Chưa có ảnh lá đã phân tích của ${t.name}. Trước tiên, xem lá già hay lá non đổi màu, dấu hiệu ở một cành hay nhiều cành và đất quanh gốc có đọng nước không. Mở Chụp lá → chọn đúng cây rồi chụp lá có dấu hiệu.`;
  return `${leafText}\nĐất cùng cây: ${soil}.\nĐây là hai bằng chứng độc lập: ảnh lá chỉ gợi ý triệu chứng nhìn thấy; CRS chỉ ước tính nguy cơ Cd linh động từ pH. Không suy lá bệnh do Cd và không kê thuốc hay liều. Nếu vết lá lan rộng, nhờ cán bộ bảo vệ thực vật xem trực tiếp; muốn biết Cd thật cần mẫu xét nghiệm.`;
 }
 if(/do nhay|sai so.*(?:ph|dau do)|\bu\b|khoang.*crs/.test(q)){
  const s=t?.sensitivity;if(!s)return 'Chưa có pH hợp lệ hoặc giả định sai số hợp lệ cho đúng cây. Mở CRS để kiểm tra đầu vào.';
  return `Với giả định u = ${format(s.u)}, CRS nằm trong [${format(s.crsLower)}; ${s.unboundedHigh?'không có cận trên hữu hạn':format(s.crsUpper)}], Cd dự đoán trong [${format(s.cdLower,4)}; ${s.unboundedHigh?'không hữu hạn':format(s.cdUpper,4)}] µg/kg. ${t!.uncertaintyNote} ${s.extrapolated?'Khoảng có phần nằm ngoài miền hiệu chỉnh. ':''}Mở CRS để đối chiếu pH và đo lại cùng góc/cách đo.`;
 }
 if(t&&/thay doi|bien thien|chua (?:di|hon)|crs.*tang|(?:tai sao|vi sao|ly do).*(?:crs|diem)|pH.*truoc/i.test(q)){
  if(t.deltaPh===null||t.deltaCrs===null)return 'Chưa có hai lần đo đủ điều kiện cùng cây, cùng góc và cùng thiết bị/cách đo để tính thay đổi. Mở Theo dõi vườn → chọn cây → Lịch sử để kiểm tra, rồi đo lặp cùng cách.';
  const reason=t.sameLimeInput===false?'Hai lần dùng đầu vào vôi khác nhau. Chỉ từ số đo này chưa tách được ảnh hưởng của pH và vôi.'
   :t.deltaPh<0?'Với cùng đầu vào vôi, pH giảm làm CRS ước tính tăng.':t.deltaPh>0?'Với cùng đầu vào vôi, pH tăng làm CRS ước tính giảm.':'pH và đầu vào vôi dùng để tính đều không đổi.';
  return `Ở cùng cây/góc, pH từ ${format(t.previousPh)} về ${format(t.metrics.ph)} (ΔpH ${format(t.deltaPh)}); CRS từ ${format(t.previousCrs)} về ${format(t.result?.crs)} (ΔCRS ${format(t.deltaCrs)}). ${reason} Hai lần đo chưa chứng minh nguyên nhân hay hiệu quả cải tạo. Mở Theo dõi vườn → chọn cây → biểu đồ pH/CRS, đối chiếu góc đo và nhật ký.`;
 }
 const wantsSoilHelp=/lam sao|xu ly sao/.test(q)&&/dat (?:chua|kho|uot)|\bph\b|\bec\b/.test(q)&&!/(?:cach|huong dan) do|do (?:ph|ec)/.test(q);
 if(wantsSoilHelp||/lam gi|tiep theo|gio sao|can kiem tra|buoc xu ly|giai phap|(?:toi uu|giam|ha|cai thien) (?:diem )?crs/.test(q)){
  if(c.app.suitableChecks.some(task=>task.id==='verify-reading')&&!t)return 'Chọn một cây và mở lần đo trong mục CRS → Giải pháp để xem các bước theo số đo đó.';
  const matchingTask=/\bec\b|man|nuoc tuoi/.test(q)?'ec-change':/do am|tuoi nuoc|dat kho/.test(q)?'water-check':/\bvoi\b|dat chua|ph thap/.test(q)?'acid-soil':null;
  const task=(matchingTask?c.app.suitableChecks.find(item=>item.id===matchingTask):undefined)??c.app.suitableChecks[0];
  if(!task)return 'Chưa có hướng dẫn phù hợp với dữ liệu đang xem. Mở hồ sơ để kiểm tra loại cây và lần đo.';
  const sources=evidenceTaskSources(task).map(source=>`[${source.title}](${source.url}) · ${source.section}`);
  return [
   `**${task.title}**\n${task.reason}`,
   timeline,
   c.app.remediation?[c.app.remediation.soilAdvice,c.app.remediation.stageAdvice,c.app.remediation.limeAdvice].join(' '):'',
   t?.readingSource&&t.measuredAt?`Số liệu dùng: ${t.readingSource} · ${new Date(t.measuredAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}.`:'',
   task.steps.map((step,i)=>`${i+1}. ${step}`).join('\n'),
   sources.length?`Tài liệu làm cơ sở: ${sources.join(' · ')}`:'',
   'Mở CRS → Giải pháp để xem các việc khác và chọn ngày kiểm tra.',
  ].filter(Boolean).join('\n\n');
 }
 if(t&&/npk|n\s*[/, ]\s*p\s*[/, ]\s*k|du.*ec|doc.*ec|7 (?:kenh|chi so)/.test(q))return `Lần đo của ${t.name}: pH ${format(t.metrics.ph)}; EC ${format(t.metrics.ec,3)} dS/m; ẩm ${format(t.metrics.moisture)}%; nhiệt ${format(t.metrics.temp)} °C; N ${format(t.metrics.n)}, P ${format(t.metrics.p)}, K ${format(t.metrics.k)}. ${t.npkNote} Mở Chăm sóc vườn → chọn cây → Chỉ số/Lịch sử. Dấu “—” nghĩa là chưa có, không phải bằng không.`;
 if(t&&/lich su.*voi|ghi.*bon voi|kich thuoc|duong kinh tan|chieu cao/.test(q)&&t.profile){
  const p=t.profile,l=p.liming,scope=p.limeScope==='tree_override'?'lịch sử riêng của cây':'lịch sử chung vườn';
  return `${t.name} · Cao ${format(p.heightM)} m${p.estimatedFields.includes('height')?' (ước tính)':''} · Tán ${format(p.canopyDiameterM)} m${p.estimatedFields.includes('canopyWidth')?' (ước tính)':''}. Từ ${scope}: ${limingSummary(l)}. Mật độ bề mặt ${format(p.gramsPerCm2,5)} g/cm² · đất xới ${format(p.gramsPerCm3,6)} g/cm³. Theo dõi ${format(p.daysElapsed,0)}/${p.persistenceDays} ngày. Nhánh của số đo đang xem: ${p.formulaBranch==='ph_and_lime'?'pH + vôi':p.formulaBranch==='ph_only'?'chỉ theo pH':'chưa tính được'}. Mở hồ sơ cây → Sửa hồ sơ để đổi phạm vi lịch sử vôi.`;
 }
 if(/sa cau|lich su.*voi|ghi.*bon voi/.test(q))return `Sa cấu dùng chung: ${c.garden.soilTextureLabel}. ${c.garden.limingText}. Mở Hồ sơ vườn → Sa cấu & vôi để xem hoặc cập nhật lịch sử chung. Đây là thông tin đã ghi, không phải lượng khuyên bón.`;
 return null;
}
