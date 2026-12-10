import kb from '../data/knowledgeBase/protocols_kb.json';
import manifest from '../data/knowledgeBase/sources_manifest.json';
import {CD_MODEL,crsFromPH} from '../utils/cdResearchModel';
import {MODEL_PH_DOMAIN} from '../config/phRanges';
import rules from '../alerts/alertRules.json';

export type KnowledgeProtocol=typeof kb.protocols[number];
export type ProtocolFollowUp=KnowledgeProtocol['followUp'];
export interface KnowledgeContext {
 gardenContext:{gardenId:string;gardenName:string;soilTexture:string;soilTypeDeclared?:string|null;
  waterCondition:{waterSource?:string|null;waterEcUsCm?:number|null;salinityApproxPpt?:number|null;salinityRiskSeason?:boolean};
  limingHistoryShared:{status:'never'|'applied'|'unknown';scope:'garden_shared';product?:string|null;amountKg?:number|null;appliedOn?:string|null}};
 treeContext:{treeId:string;treeName:string;growthStage:string;corner:number|null;siteContext?:string|null;
  measurement:{measurementId:string;measuredAt:string;method:string;ecMethod?:'bulk_probe'|'saturated_paste_ECe'|'irrigation_water'|null;depthCm?:number|null;ph:number|null;ecDsM:number|null;moisturePct:number|null;tempC:number|null;nRaw?:number|null;pRaw?:number|null;kRaw?:number|null;standingWater?:boolean|null;weatherOrIrrigationNote?:string|null;qualityFlags:string[]}|null;
  comparableHistory?:{comparable:boolean;previousEcDsM?:number|null;previousPh?:number|null};
  recentActions:{actionType:string;description:string;performedOn:string}[];
  leafObservation:{camAiLabel:string|null;confidencePct:number|null;uncertaintyNote:string}|null;
  labResults:{cdTotalMgKg?:number|null;cdExtractableUgKg?:number|null;cdFruitMgKgFresh?:number|null;cdFruitMethod?:string|null;sampledAt?:string|null;belowLoq:boolean}|null};
}
export const KB_PROTOCOLS=kb.protocols;
export const KB_SOURCES=manifest.sources;
const actionTitles:Record<string,string>={
 'ACT-RECHECK-PROBE':'Xác minh đầu dò và phương pháp tại đúng góc',
 'ACT-SAFE-FIELD-CHECK':'Kiểm tra thoát nước và nguồn vật tư trong lúc xác minh',
 'ACT-SEGREGATE-EXPORT-LOT':'Tách nhận diện lô mẫu có Cd quả vượt 0,05 mg/kg; đối chiếu phiếu và yêu cầu thị trường trước khi xuất',
 'ACT-POSTHARVEST-ROOT-CAUSE':'Lập kế hoạch sau thu hoạch: rà nguồn nước, phân lân và kết quả Cd đất/quả',
 'ACT-DRAIN-URGENT':'Khơi thông đường thoát nước; chưa bón vật tư vào vùng đang ngập',
 'ACT-VERIFY-LIME-HIST':'Xác minh lịch sử vôi chung vườn',
 'ACT-PLAN-LAB-CD':'Lập kế hoạch lấy mẫu xác nhận Cd',
 'ACT-TEST-WATER':'Đo riêng độ mặn/EC nước tưới, ghi đúng phương pháp',
 'ACT-SWITCH-WATER':'Khi nước đã xác nhận mặn, chuyển sang nguồn đạt yêu cầu; không suy độ mặn nước từ EC đất',
 'ACT-LIME-PREP':'Chuẩn bị cải tạo độ chua, xác định nhu cầu vôi trước khi chọn lượng',
 'ACT-INPUT-AUDIT':'Rà phân lân, kali và chất lượng vật tư',
 'ACT-HOLD-LIME':'Không bón chồng vôi; đánh giá lần bón đã ghi',
 'ACT-CHECK-SPREAD':'Kiểm tra phân bố vật liệu và điều kiện ẩm sau bón',
 'ACT-LIME-LIGHT-SOIL':'Đất nhẹ: xác định sức đệm và kế hoạch chia lượng trước khi dùng vôi',
 'ACT-ORG-CLEAN':'Chọn hữu cơ đã hoai, có nguồn gốc sạch và phù hợp điều kiện đất',
 'ACT-LAB-CONFIRM':'Xác nhận Cd bằng phân tích mẫu đúng phương pháp',
 'ACT-USE-MANUAL-PH':'Dùng pH nhập tay hợp lệ; để trống các kênh chưa đo',
 'ACT-COMPLETE-LIME-LOG':'Bổ sung ngày, loại, lượng vôi từ dữ kiện xác nhận được',
 'ACT-CHECK-P-KCL':'Rà phân lân và kali chứa clo đang dùng',
 'ACT-NO-LIME':'Không bón thêm vôi để nâng pH đang trên khoảng quản lý',
 'ACT-STAGE-INPUTS':'Rà dinh dưỡng theo giai đoạn; không kê phân từ NPK đầu dò',
 'ACT-STAGE-DROUGHT-WATCH':'Giai đoạn xiết nước: theo dõi cây và độ khô, không tự tưới ngập',
 'ACT-STANDARDIZE-TIME':'So nhiệt độ và độ ẩm ở cùng giờ, vị trí và phương pháp',
 'ACT-IRRIGATE-FLOWER':'Kiểm tra béc và điều kiện tưới cho cây ra hoa, tránh tưới dồn',
 'ACT-MULCH-COOL':'Cân nhắc tủ vật liệu sạch khi đất khô, chừa thoáng cổ rễ',
 'ACT-STOP-KCL-AUDIT-DAP':'Rà KCl và lô DAP trên đất chua; điều chỉnh nguồn kali theo nhu cầu đã xác nhận',
 'ACT-PLAN-LIME-AFTER-CHECK':'Lập kế hoạch cải tạo pH phù hợp cây đang mang trái',
 'ACT-LAB-SOIL-FRUIT':'Xét nghiệm đất và lên kế hoạch kiểm tra quả',
 'ACT-LEAF-SANITATION':'Thu gom lá bệnh, vệ sinh dụng cụ và thông thoáng tán; Cam AI chưa là chẩn đoán',
 'ACT-SOIL-LIMING-PREP':'Rà thoát nước và chuẩn bị cải tạo độ chua',
 'ACT-LAB-SOIL-CD':'Lấy mẫu xác nhận Cd đất riêng với chẩn đoán bệnh lá',
};
/** Pure selector: never reads control profiles, expected answers, or user storage. */
export function selectKnowledgeProtocols(context:KnowledgeContext,now=Date.now()){
 const g=context.gardenContext,t=context.treeContext,m=t.measurement,l=g.limingHistoryShared;
 const finite=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n);
 const ph=m?.ph,ec=m?.ecMethod==='saturated_paste_ECe'||m?.ecMethod==='irrigation_water'?null:m?.ecDsM,moist=m?.moisturePct;
 const crs=finite(ph)&&ph>CD_MODEL.p0?crsFromPH(ph):null;
 const invalid=!m||!finite(ph)||m.qualityFlags.some(flag=>flag!=='QUANTIZED_EC_59_118')||ph<=rules.quality.phLow||ph>=rules.quality.phHigh
  ||(finite(m.moisturePct)&&m.moisturePct<rules.quality.moistureLow)||(finite(ec)&&ec<=rules.quality.ecZero)
  ||(finite(m.tempC)&&(m.tempC<rules.quality.temperatureLow||m.tempC>rules.quality.temperatureHigh))
  ||ph<MODEL_PH_DOMAIN[0]||ph>MODEL_PH_DOMAIN[1];
 const lab=t.labResults;
 const fruitOverride=!!lab&&!lab.belowLoq&&finite(lab.cdFruitMgKgFresh)&&lab.cdFruitMgKgFresh>0.05
  &&typeof lab.sampledAt==='string'&&Number.isFinite(Date.parse(lab.sampledAt))&&Date.parse(lab.sampledAt)<=now
  &&/\b(?:ICP-MS|AAS)\b|^AAS_GRAPHITE$/.test(lab.cdFruitMethod??'');
 const flooded=m?.standingWater===true||(m?.standingWater!==false&&t.siteContext==='C_LOW_SPOT'&&finite(moist)&&moist>80);
 const rising=t.comparableHistory?.comparable&&finite(t.comparableHistory.previousEcDsM)&&finite(ec)&&ec>=2*t.comparableHistory.previousEcDsM;
 const saline=g.waterCondition.salinityRiskSeason&&(finite(ec)&&ec>2.5||rising)
  ||finite(g.waterCondition.waterEcUsCm)&&g.waterCondition.waterEcUsCm>=780;
 const incomplete=l.status==='unknown'||l.status==='applied'&&(!l.product||!l.appliedOn||!finite(l.amountKg));
 const fertilizer=t.recentActions.some(a=>{
  const days=(now-Date.parse(a.performedOn))/86400000;
  return days>=0&&days<=14&&a.actionType==='fertilizer'&&/kcl/i.test(a.description)&&/dap/i.test(a.description);
 });
 const leaf=!!t.leafObservation?.camAiLabel&&!( /healthy|khỏe/i.test(t.leafObservation.camAiLabel));
 const dry=finite(moist)&&moist<25;
 let primary='PROT-NUTRI-01',actions:string[]=[],excluded:string[]=[];
 if(invalid){primary='PROT-VERIFY-01';actions=['ACT-RECHECK-PROBE','ACT-SAFE-FIELD-CHECK'];excluded=['PROT-LIME-NEW-01'];}
 else if(fruitOverride){primary='PROT-LAB-CD-01';actions=['ACT-SEGREGATE-EXPORT-LOT','ACT-POSTHARVEST-ROOT-CAUSE'];excluded=['PROT-LIME-NEW-01'];}
 else if(flooded){primary='PROT-DRAIN-01';actions=['ACT-DRAIN-URGENT',...(incomplete?['ACT-VERIFY-LIME-HIST']:[]),...(crs!==null&&crs>=50?['ACT-PLAN-LAB-CD']:[])];excluded=['PROT-ORG-BIO-01','PROT-LIME-NEW-01'];}
 else if(saline){primary='PROT-SALINITY-01';actions=['ACT-TEST-WATER','ACT-SWITCH-WATER'];excluded=['PROT-LIME-NEW-01'];}
 else if(finite(ph)&&ph<5.5){
  primary=incomplete?'PROT-LIME-UNKNOWN-01':l.status==='applied'?'PROT-LIME-APPLIED-01':'PROT-LIME-NEW-01';
  if(incomplete){actions=[...(m?.method==='manual_ph_meter'?['ACT-USE-MANUAL-PH']:[]),'ACT-COMPLETE-LIME-LOG','ACT-CHECK-P-KCL'];excluded=['PROT-LIME-NEW-01'];}
  else if(l.status==='applied'){actions=['ACT-HOLD-LIME','ACT-CHECK-SPREAD'];excluded=['PROT-LIME-NEW-01'];}
  else if(fertilizer){primary='PROT-INPUT-CD-01';actions=['ACT-STOP-KCL-AUDIT-DAP','ACT-PLAN-LIME-AFTER-CHECK','ACT-LAB-SOIL-FRUIT'];excluded=['PROT-DRAIN-01'];}
  else if(leaf){actions=['ACT-LEAF-SANITATION','ACT-SOIL-LIMING-PREP','ACT-LAB-SOIL-CD'];excluded=['PROT-ORG-BIO-01'];}
  else if(['sand','loamy_sand','sandy_loam'].includes(g.soilTexture)){actions=['ACT-LIME-LIGHT-SOIL','ACT-ORG-CLEAN','ACT-LAB-CONFIRM'];excluded=['PROT-DRAIN-01'];}
  else {actions=['ACT-LIME-PREP','ACT-INPUT-AUDIT'];excluded=['PROT-DRAIN-01',...(crs!==null&&crs<50?['PROT-LAB-CD-01']:[])];}
 }else if(dry&&['xiet_nuoc','ra_hoa'].includes(t.growthStage)){
  primary='PROT-ORG-BIO-01';actions=t.growthStage==='xiet_nuoc'?['ACT-STAGE-DROUGHT-WATCH','ACT-STANDARDIZE-TIME']:['ACT-IRRIGATE-FLOWER','ACT-MULCH-COOL'];
  excluded=['PROT-LIME-NEW-01',...(t.growthStage==='xiet_nuoc'?['PROT-DRAIN-01']:[])];
 }else{actions=[...(finite(ph)&&ph>6.5?['ACT-NO-LIME']:[]),'ACT-STAGE-INPUTS'];excluded=['PROT-LIME-NEW-01'];}
 const protocol=kb.protocols.find(p=>p.protocolId===primary)!;
 // An unusable soil reading cannot suppress an independent fruit test or observed flooding.
 if(invalid&&fruitOverride)actions.push('ACT-SEGREGATE-EXPORT-LOT');
 if(invalid&&flooded)actions.push('ACT-DRAIN-URGENT');
 // Preserve the KB's null schedule, including where a synthetic example disagrees.
 const followUp=structuredClone(protocol.followUp);
 if(followUp.earliestDays===null){
  // The catalog sometimes mentions research intervals in prose with no applicable schedule.
  const removeCalendar=(line:string)=>line.replace(/(?:\s*\([^()]*\d[^()]*ngày[^()]*\))|(?:\b(?:sau|trong|ít nhất|đầu)\s+\d+(?:\s*[–-]\s*\d+)?\s+ngày\b)/gi,'').trim();
  followUp.requiredConditions=followUp.requiredConditions.map(removeCalendar);
  followUp.measurements=followUp.measurements.map(removeCalendar);
  followUp.triggerEvent=removeCalendar(followUp.triggerEvent);
  followUp.decisionRules.adjustWhen=removeCalendar(followUp.decisionRules.adjustWhen);
  followUp.decisionRules.continueWhen=removeCalendar(followUp.decisionRules.continueWhen);
 }
 const contextBinding={gardenId:g.gardenId,treeId:t.treeId,corner:t.corner,measurementId:m?.measurementId??null,modelVersion:CD_MODEL.version,createdAt:new Date(now).toISOString()};
 return {schemaVersion:'cdguard-protocol-v1',protocolId:primary,version:protocol.version,evidenceLevel:protocol.evidenceLevel,sources:protocol.sources,contextBinding,
  applicableConditions:protocol.applicableConditions,contraindications:protocol.contraindications,requiredInputs:protocol.requiredInputs,missingInputs:incomplete?['Ngày, loại và lượng vôi xác nhận ở cấp vườn']:[],
  selectedActions:actions.map(actionId=>({actionId,title:actionTitles[actionId]??actionId,priorityTier:actionId==='ACT-SEGREGATE-EXPORT-LOT'?'lab_confirm':actionId==='ACT-DRAIN-URGENT'?'urgent_physical':primary==='PROT-VERIFY-01'?'immediate_verify':primary==='PROT-DRAIN-01'?'urgent_physical':primary==='PROT-LAB-CD-01'?'lab_confirm':'soil_remediation',location:`${t.treeName} · góc ${t.corner??'chưa ghi'}`,materials:[],dosePolicy:'Không suy liều từ CRS hoặc NPK đầu dò',recommendedReferenceRate:null,actualAppliedLog:null,sourceIds:actionId==='ACT-SEGREGATE-EXPORT-LOT'?['SRC-20']:actionId==='ACT-DRAIN-URGENT'?['SRC-11']:protocol.sources.map(s=>s.sourceId)})),
  excludedActions:excluded.map(actionId=>({actionId,reason:'Không đáp ứng điều kiện hoặc bị quy trình ưu tiên hiện tại loại trừ.'})),steps:protocol.steps,completionCriteria:protocol.completionCriteria,followUp,
  labOverride:fruitOverride,crs,contextKey:JSON.stringify([g.gardenId,t.treeId,t.corner,m?.measurementId??null]),
  warnings:['Quy trình nhập từ bộ tri thức; lịch có số ngày là thông tin nguồn cần đối chiếu điều kiện, không là thời gian chứng minh giảm Cd.']};
}
