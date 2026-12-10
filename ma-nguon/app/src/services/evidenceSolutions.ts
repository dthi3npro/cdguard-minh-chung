import library from '../data/researchEvidence.json';
import type {Garden} from '../types';
import type {CareStage} from '../alerts/types';
import {ALERT_CONFIG} from '../alerts/config';
import type {DetailedMeasurement,TreeLocation} from './roomStorageService';
import {effectiveTreeGarden} from './treeCareContext';
import {readingPhIndex} from './phIndex';
import {DEFAULT_LIME_PERSISTENCE_DAYS,evaluateGardenLimeCrsPersistence,limingDaysElapsed,limingSummary,normalizeLimingHistory} from './gardenLiming';
import {gardenSoilLabel} from '../config/soilParams';
import {durianPhCare} from './durianPhCare';
import {validMetricValue,type VisualMetric} from '../config/metricVisuals';
import {CD_MODEL,crsFromPhAndL} from '../utils/cdResearchModel';
import {thresholds} from '../config/cdguard_rules_engine';
import {evaluateReadingQuality} from '../utils/crsCalculator';
import {phiYenReview} from '../data/phiYenReadings';
import {calculateLimingRing} from '../utils/limingRing';
import {REMEDIATION_PROTOCOLS,REMEDIATION_SOURCES,REMEDIATION_VERSION} from '../data/treeRemediationProtocols';
import {knowledgePlanForReading,readingCareTimeline} from './knowledgeContextAdapter';
import {KB_SOURCES,type ProtocolFollowUp} from './knowledgeProtocolSelector';
import {listManualPhForTree,manualPhToMeasurement,meterPhMethod,paperPhMethod,type ManualPh} from './manualPhStorage';
import type {FieldNote} from './fieldJournalService';
export {selectKnowledgeProtocols as buildEvidencePlanFromContext} from './knowledgeProtocolSelector';
export {buildCrossModalSop,reviewFourCorners,SOP_SOURCES,SOP_LEAF_PROTOCOLS,SOP_REFERENCE_FRAMES,SOP_VERSION} from './crossModalSop';

export const RESEARCH_EVIDENCE=library.entries;
export const EVIDENCE_VERSION=library.version;
export const EVIDENCE_UPDATED_ON=library.updatedOn;
export type SolutionPeriod='today'|'week'|'month';
export interface EvidenceTask {id:string;title:string;reason:string;period:SolutionPeriod;sourceIds:string[];steps:string[];followUp?:ProtocolFollowUp;outcome?:string;protocolVersion?:string;references?:{title:string;url:string;scope:string}[]}

const DAY_MS=86400000;
const localDay=(at:number)=>Math.floor((at+7*3600000)/DAY_MS);
const formNumber=(value:number)=>value.toLocaleString('vi-VN',{maximumFractionDigits:2});
const limeReviewDays=Number(ALERT_CONFIG.rules.find(rule=>rule.id==='VOI_DANG_PHAN_UNG')!.params.days);
const durianGuidance={title:'Sổ tay kỹ thuật sầu riêng VietGAP',scope:'Mục 1.1 và 1.5 · pH đất, thoát nước và quản lý vôi',
 url:'https://wasi.org.vn/wp-content/uploads/2025/11/7.-So-tay-ToF_cay-sau-rieng_VietGAP.pdf'};
const limeGuidance={title:'Quy trình canh tác sầu riêng kèm Quyết định 1899',scope:'Hướng dẫn vôi theo pH và giai đoạn canh tác',
 url:'https://www.ppd.gov.vn/tin-moi-nhat-289/quy-trinh-canh-tac-sau-rieng-ben-vung-bao-dam-an-toan-thuc-pham.html'};
const phMethodReference={title:'ISO 10390:2021',scope:'Phân biệt pH đo trong nước, CaCl₂ và KCl',url:'https://www.iso.org/standard/75243.html'};
const sensitivePhStage=(stage?:CareStage)=>stage==='xiet_nuoc'||stage==='ra_hoa'||stage==='nuoi_trai'||stage==='truoc_thu_hoach';
export const phNeedsConfirmation=(reading?:DetailedMeasurement)=>reading?.manualMethod===paperPhMethod||reading?.phMethod==='cacl2_0_01M';
export function solutionPhSource(reading:DetailedMeasurement){
 if(reading.phMethod==='water_1_5')return 'pH trong nước (1:5)';
 if(reading.phMethod==='cacl2_0_01M')return 'pH CaCl₂ (0,01 M)';
 return reading.manualMethod||(reading.phMethod==='probe_direct'||reading.deviceId?'Đầu dò cắm trực tiếp':'Chưa ghi cách đo');
}

function phCareChecklist(garden:Garden,reading:DetailedMeasurement|undefined,now:number,outside:boolean,
 water:boolean,lab:boolean,recentLime:boolean,stage?:CareStage):EvidenceTask[]{
 const lime=normalizeLimingHistory(garden.limingHistory);
 const ph=reading?.ph;
 const limeDate=lime.appliedOn?Date.parse(lime.appliedOn+'T00:00:00+07:00'):NaN;
 const beforeLime=!!reading&&lime.status==='applied'&&Number.isFinite(limeDate)&&limeDate<=now
  &&localDay(limeDate)>=localDay(reading.timestamp);
 const location=reading?`${reading.locationName} · Góc ${reading.corner??'chưa ghi'} · pH ${formNumber(reading.ph)} · ${solutionPhSource(reading)}.`:'Vùng gốc đang đọng nước.';
 const reason=location+(outside?' pH ngoài miền hiệu chỉnh 4,445–7,565.':'');
 const task=(id:string,title:string,period:SolutionPeriod,steps:string[],limeSource=false):EvidenceTask=>({
  id,title,reason,period,steps,sourceIds:['durian-ph-guidance'],references:[durianGuidance,...(limeSource?[limeGuidance]:[]),
   ...(phNeedsConfirmation(reading)?[phMethodReference]:[])],
 });
 if(water)return [
  task('ph-standing-water','Thoát nước quanh gốc trước','today',[
   'Tạm dừng tưới tại gốc đang đọng. Dọn vật cản ở lối thoát nước hiện có và theo dõi nước rút.',
   'Hoãn bón vôi và phân tại vùng còn úng.',
  ]),
  task('ph-after-water','Kiểm tra gốc khi nước rút','week',[
   'Khi mặt mô ráo, kiểm tra nước có đọng lại sau mưa hoặc tưới không. Ghi tình trạng rễ và lá nếu cây suy.',
  ]),
  task('ph-water-review','Theo dõi điểm úng tái diễn','month',[
   'Nếu nước tiếp tục đọng, đánh dấu vị trí và rà mặt mô, rãnh; tránh tự đào sâu vào tầng đất chưa xác định.',
  ]),
 ];
 if(lab||!reading||ph==null||!validMetricValue('ph',ph)||evaluateReadingQuality(reading).isSuspectReading)return [];
 const mode=beforeLime?'before-lime':recentLime?'recent-lime':ph<5.5&&sensitivePhStage(stage)?'sensitive-stage'
  :ph<5?'strong-acid':ph<5.5?'mild-acid':ph>6.5?'high':'maintain';
 const action=mode==='before-lime'
  ? ['Giữ số đo làm mốc trước lần bón. Nếu bón và đo cùng ngày, ghi lại thứ tự thực tế.', 'Khoan bón thêm. Ghi ngày, loại, vùng rải và cách trộn của lần bón đã có.']
  :mode==='recent-lime'
  ? ['Kiểm tra góc đo có nằm trong vùng đã rải vôi không. Tránh đặt đầu dò hoặc lấy mẫu ngay trên hạt vôi còn thấy được.', 'Khoan bón thêm. Rà lại ngày, vật liệu và vùng rải đã ghi.']
  :mode==='sensitive-stage'
  ? ['Giữ ẩm vùng rễ ổn định theo giai đoạn hiện tại. Tránh xới sâu hoặc cải tạo mạnh khi cây đang làm bông hay nuôi trái.',
     'Rà lịch tưới, phân và vôi tại điểm đo. Khoan bón thêm khi chưa rõ đợt vôi trước. Theo dõi pH trước khi đổi vật tư.']
  :mode==='strong-acid'
  ? ['Giữ pH đã lưu làm mốc. Kiểm tra vùng rễ có nước đọng, vệt phân mới hoặc vệt vôi không và ghi nhật ký.',
     'Rà lịch vôi và phân lân. Chỉ xác nhận lại pH khi nguồn đo chưa rõ, đọc bằng giấy thử pH hoặc điều kiện vùng rễ đã thay đổi.',
     ...(stage==='sau_thu_hoach'?['Sau thu hoạch, dùng phiếu nhu cầu vôi hoặc kết quả đo khả năng đệm của đất để lập phương án cho vùng xử lý.']:[])]
  :mode==='mild-acid'
  ? ['Đối chiếu pH các góc có số liệu và lịch phân/vôi gần nhất. Giữ riêng số của từng góc.',
     'Chưa thêm vôi chỉ vì pH thấp hơn 5,5. Duy trì thoát nước và xem lại khi có số đo cùng phương pháp.',
     ...(stage==='sau_thu_hoach'?['Nếu pH tiếp tục giảm, đối chiếu phiếu khả năng đệm trước khi lập phương án cải tạo.']:[])]
  :mode==='high'?['Tạm ngưng bón thêm vôi để nâng pH. Rà điểm lấy mẫu, vệt vôi cũ và nguồn nước tưới nếu pH cao lặp lại.']
  :['Giữ cách chăm sóc hiện tại. Quan sát đất quanh góc đã đo và duy trì thoát nước. Chưa cần thêm vôi để nâng pH.'];
 const title=mode==='before-lime'?'Giữ số đo trước đợt bón vôi':mode==='recent-lime'?'Kiểm tra vùng đã bón vôi'
  :mode==='sensitive-stage'?'Bảo vệ rễ khi làm bông hoặc nuôi trái'
  :mode==='strong-acid'?'Xử lý đất chua tại góc đã đo':mode==='mild-acid'?'Theo dõi đất hơi chua':mode==='high'?'Rà nguyên nhân pH cao':'Duy trì pH vùng rễ';
 const next=mode==='strong-acid'
  ? 'Nếu pH dưới 5 được xác nhận, tìm kết quả phân tích nhu cầu vôi và đối chiếu giai đoạn cây trước khi chọn vật tư. Tránh đặt lượng từ điểm CRS hoặc pH đơn lẻ.'
  :mode==='before-lime'||mode==='recent-lime'?'Khi vùng rễ ổn định sau lần xử lý, đo lại đúng điểm đã đánh dấu. Tránh lấy mẫu ngay trên vệt vôi chưa tan.'
  :mode==='sensitive-stage'?'Giữ lịch nước theo giai đoạn cây. Khi vùng rễ ổn định, đối chiếu pH cùng góc trước khi lập kế hoạch cải tạo.'
  :mode==='high'?'Nếu pH cao lặp lại, kiểm tra nguồn nước và đối chiếu với kết quả phân tích đất trước khi cân nhắc điều chỉnh.'
  :mode==='mild-acid'?'Duy trì thoát nước và rà loại phân đang dùng. Mở lại việc kiểm tra nhu cầu vôi khi có số đo xác nhận thấp hơn 5,0.'
  :'Kiểm tra lại tình trạng vùng rễ nếu lịch tưới, phân bón hoặc thời tiết thay đổi. Ghi sự thay đổi vào nhật ký cây.';
 return [
  task(`ph-${mode}`,title,'today',[
   ...(reading.manualMethod===paperPhMethod?['Giấy thử pH chỉ cho số ước lượng. Xác nhận pH bằng máy ở cùng góc và độ sâu nếu kết quả có thể đổi hướng xử lý hoặc trước khi chọn lượng vôi.']
    :reading.phMethod==='cacl2_0_01M'?['Giữ riêng số pH CaCl₂. Xác nhận bằng phép đo pH trong nước trước khi áp dụng hướng dẫn theo ngưỡng pH nước.']:[]),
   ...action,
  ],true),
  task('ph-review-conditions','Rà điều kiện trước khi đổi cách chăm','week',[next],true),
  task('ph-follow-up','So lại sau khi có số đo đối chứng','month',[
   'Khi có số đo sau xử lý hoặc vùng rễ đã ổn định, so cùng cây, góc, độ sâu và phương pháp. Giữ các pH từng góc để thấy điểm lệch.',
   'Chỉ cập nhật CRS từ số đo phù hợp với mô hình. Phần đối chiếu Cd đất hoặc Cd quả dùng kết quả xét nghiệm tương ứng.',
  ]),
 ];
}

export function soilCareSignals(garden:Garden,reading:DetailedMeasurement|undefined,stage?:CareStage,standingWater=false){
 const ec=validMetricValue('ec',reading?.ec)&&reading?.ecMethod!=='irrigation_water'&&reading?.ecMethod!=='saturated_paste_ECe'?reading!.ec:null;
 const moisture=validMetricValue('moisture',reading?.moisture)?reading!.moisture:null;
 const saline=ec!==null&&ec>thresholds.saline_toxicity, wet=standingWater||moisture!==null&&moisture>thresholds.waterlogged;
 const dry=moisture!==null&&moisture<(stage==='xiet_nuoc'?30:45);
 const verifiedEc=reading?.ecMethod==='bulk_probe'&&!!garden.careProfile?.ecChannelVerified&&!!garden.careProfile.ecVerificationReference?.trim();
 const verifiedMoisture=reading?.moistureMethod==='volumetric';
 const water=standingWater?'Tạm ngưng tưới, mở rãnh cho nước thoát khỏi mô.'
  :wet?`Ẩm ${formNumber(moisture!)}%. Kiểm tra nước đọng và thoát nước trước khi tưới thêm.`
  :dry&&saline?`Ẩm ${formNumber(moisture!)}%, EC ${formNumber(ec!)} dS/m. Nếu vùng rễ khô, rãnh thoát tốt và nước tưới đã xác nhận là nước ngọt, chia tưới thành các đợt nhỏ. Tạm hoãn NPK và KCl trong lúc rà nguồn muối.`
  :dry?`Ẩm ${formNumber(moisture!)}%. Kiểm tra béc tưới, tưới nhẹ dưới tán rồi chờ đất thấm trước khi tưới đợt nhỏ thứ hai. Dừng khi nước bắt đầu chảy tràn hoặc đọng trên mô.`
  :saline?`EC ${formNumber(ec!)} dS/m. Rà nguồn nước và lần bón gần nhất trước khi đổi lịch tưới.`
  :moisture!==null?`Ẩm ${formNumber(moisture)}%. Duy trì lịch tưới nếu vùng rễ thoáng và cây ổn định.`
  :'Chưa có số ẩm. Quan sát vùng rễ và rãnh thoát nước theo lịch tưới hiện tại.';
 return {ec,moisture,saline,wet,dry,verifiedEc,verifiedMoisture,
  water:stage==='xiet_nuoc'&&!standingWater&&dry?`Ẩm ${formNumber(moisture!)}%. Kiểm tra vùng rễ theo lịch xiết nước trước khi thay đổi tưới.`:water};
}

export const SOLUTION_CARE_LABELS={drainage:'Khơi thông thoát nước',lime:'Bón vôi',other:'Điều chỉnh cách chăm đất'} as const;
type SolutionCareKind=keyof typeof SOLUTION_CARE_LABELS;

export function crsAfterCareStep(kind:SolutionCareKind,waiting:boolean,crs:number|null,standingWater:boolean){
 if(standingWater)return 'Ưu tiên khơi thông lối thoát nước. Khi mô ráo và nước đã rút, đo lại pH tại góc này.';
 if(waiting)return kind==='drainage'?'Kiểm tra sau mưa hoặc tưới. Khi vùng rễ đã ráo, đo lại pH tại cùng góc, độ sâu và cách đo.'
  :kind==='lime'?'Kiểm tra vùng đã rải sau mưa hoặc tưới. Đợi mô ổn định rồi đo lại cùng góc, độ sâu và cách đo, tránh điểm còn hạt vôi.'
  :'Đo lại pH tại cùng góc, độ sâu và cách đo khi vùng rễ ổn định sau xử lý.';
 if(crs===null)return 'pH đã lưu. Xem trạng thái lần đo mới; khi có số pH hợp lệ trong miền mô hình, app sẽ tính CRS.';
 if(crs<25)return 'CRS lần đo lại dưới 25/100. Tiếp tục theo dõi tại góc này trong các lần chăm sóc sau.';
 if(kind==='lime')return 'Khoan bón thêm vôi. Đối chiếu ngày bón, vùng đã rải và vị trí đo; xem lại nhu cầu vôi của đất nếu pH vẫn thấp.';
 if(kind==='drainage')return 'Kiểm tra xem nước có đọng lại sau mưa hoặc tưới. Nếu mô đã thoát nước tốt mà đất vẫn chua, rà lịch vôi và nhu cầu vôi của đất.';
 return 'Đối chiếu việc đã làm với lịch tưới, phân và vôi tại góc này. Rà nước đọng hoặc vật tư mới trước khi đổi cách xử lý.';
}

export function buildActionableCrsRemediation(sharedGarden:Garden,tree:TreeLocation,reading:DetailedMeasurement|undefined,history:DetailedMeasurement[],now=Date.now(),notes:FieldNote[]=[],preferMonth=false){
 const garden=effectiveTreeGarden(sharedGarden,tree);
 const usable=(row:DetailedMeasurement)=>row.gardenId===garden.id&&row.spotId===tree.id&&row.timestamp>0&&row.timestamp<=now
  &&!row.simulated&&!row.synthetic&&!row.researchSource&&!evaluateReadingQuality(row).isSuspectReading;
 if(!reading||reading.gardenId!==garden.id||reading.spotId!==tree.id||!/sầu\s*riêng|sau\s*rieng|durian/i.test(garden.crop||''))return null;
 const snapshot=readingPhIndex(garden,reading,now).analysis;
 if(!snapshot||snapshot.phUsed===null||reading.timestamp<=0||reading.timestamp>now||reading.researchSource)return null;
 const verified=usable(reading)&&snapshot.status==='research'&&snapshot.crsRaw!==null;
 if(!verified&&reading.ph>=4.5&&snapshot.status==='research')return null;
 const crs=verified?snapshot.crsRaw:null;
 const lime={...normalizeLimingHistory(garden.limingHistory),scope:garden.limingHistory?.scope};
 const persistence=evaluateGardenLimeCrsPersistence(lime,now);
 const appliedAt=persistence.daysElapsed===null?null:Date.parse(`${lime.appliedOn}T00:00:00+07:00`);
 const care=readingCareTimeline(garden,reading,now);
 const amendmentAt=Math.max(appliedAt??0,care.amendmentAt??0);
 const readingAgeDays=Math.floor((now-reading.timestamp)/DAY_MS);
 const amendedSinceReading=amendmentAt>0&&localDay(amendmentAt)>=localDay(reading.timestamp);
 const stale=readingAgeDays>7||amendedSinceReading;
 const stage=tree.stage&&tree.stage!=='unknown'?tree.stage:garden.careProfile?.stage;
 const sensitiveStage=stage==='xiet_nuoc'||stage==='ra_hoa'||stage==='nuoi_trai'||stage==='truoc_thu_hoach';
 const acidic=reading.ph<5.5;
 const recentLime=persistence.daysElapsed!==null&&persistence.daysElapsed<limeReviewDays;
 const candidate=verified&&!phNeedsConfirmation(reading)&&reading.ph<5&&!stale&&!recentLime&&!persistence.stillPersists&&(lime.status==='never'||persistence.daysElapsed!==null)
  &&(stage==='ra_dot'||stage==='sau_thu_hoach');
 const texture=garden.soilTexture;
 const soilAdvice=!texture||texture==='unknown'?'Bổ sung loại đất trong hồ sơ vườn trước khi chọn cách rải vôi.'
  :['sand','loamy_sand','sandy_loam','light_loam'].includes(texture)?'Đất nhẹ dễ rửa trôi. Duy trì lớp phủ hữu cơ đã hoai và hỏi kỹ thuật viên về chia đợt nếu cần bón vôi.'
  :/clay|heavy_loam/.test(texture)?'Đất nhiều sét dễ đọng nước. Khơi rãnh quanh mô trước, tránh xới sâu làm đứt rễ.'
  :'Giữ đất thoáng và phủ hữu cơ hoai, chừa khoảng thoáng sát thân.';
 const stageAdvice=sensitiveStage?'Giữ lịch nước theo giai đoạn cây. Hoãn xới hoặc đổi lịch tưới trong đợt làm bông và nuôi trái.'
  :stage==='sau_thu_hoach'?'Sau thu hoạch, làm thông rãnh và phục hồi vùng rễ trước khi chọn vật tư.'
  :stage==='ra_dot'?'Theo dõi độ ẩm vùng rễ và bố trí cải tạo vào thời điểm phù hợp với cơi đọt.'
  :'Ghi giai đoạn cây trước khi đổi lịch tưới hoặc bón.';
 const comparable=reading.corner==null||!usable(reading)?[]:history.filter(row=>usable(row)&&row.id!==reading.id&&row.timestamp<reading.timestamp
  &&row.corner===reading.corner&&row.manualMethod===reading.manualMethod&&row.phMethod===reading.phMethod
  &&row.quality?.depthCm===reading.quality?.depthCm
  &&(reading.manualMethod||!!reading.deviceId&&row.deviceId===reading.deviceId)
  &&readingPhIndex(garden,row,now).analysis?.phUsed!=null).sort((a,b)=>b.timestamp-a.timestamp);
 const loggedCare=reading.corner==null||!usable(reading)?undefined:notes
  .filter(note=>note.gardenId===garden.id&&note.treeId===tree.id&&note.createdAt<=now
   &&note.solutionAction&&Object.hasOwn(SOLUTION_CARE_LABELS,note.solutionAction.kind)
   &&(note.solutionAction.readingId===reading.id&&reading.timestamp<=note.createdAt
    ||comparable.some(row=>row.id===note.solutionAction!.readingId&&row.timestamp<=note.createdAt)))
  .sort((a,b)=>b.createdAt-a.createdAt)[0];
 const awaitingCareRecheck=!!loggedCare&&loggedCare.createdAt>=reading.timestamp;
 const monthAt=reading.timestamp-30*DAY_MS;
 const monthBaseline=preferMonth&&!loggedCare?comparable.filter(row=>Math.abs(row.timestamp-monthAt)<=3*DAY_MS
  &&readingPhIndex(garden,row,now).analysis?.status==='research')
  .sort((a,b)=>Math.abs(a.timestamp-monthAt)-Math.abs(b.timestamp-monthAt))[0]:undefined;
 const previous=awaitingCareRecheck?undefined:loggedCare
  ?comparable.find(row=>row.id===loggedCare.solutionAction?.readingId):monthBaseline??comparable[0];
 const previousAnalysis=previous?readingPhIndex(garden,previous,now).analysis:undefined;
 const previousCrs=previousAnalysis?.status==='research'?previousAnalysis.crsRaw:null;
 const sameL=(previousAnalysis?.L??0)===(snapshot.L??0);
 const recheck=previous?{beforePh:previous.ph,afterPh:reading.ph,beforeCrs:previousCrs,afterCrs:crs,
  beforeAt:previous.timestamp,afterAt:reading.timestamp,days:Math.floor((reading.timestamp-previous.timestamp)/DAY_MS),sameL,
  deltaCrs:sameL&&previousCrs!==null&&crs!==null?Number((crs-previousCrs).toFixed(2)):null}:null;
 const delta=previous?Number((reading.ph-previous.ph).toFixed(6)):null;
 const achieved=reading.ph>=5.5&&reading.ph<=6.5&&crs!==null&&crs<25;
 const comparison=!verified||delta===null||!previous?null:`Cùng góc và cách đo: pH ${formNumber(previous.ph)} → ${formNumber(reading.ph)}. `+
  (achieved?'Đạt mục tiêu pH và CRS sàng lọc. Duy trì chăm sóc và theo dõi.'
   :delta>=0.3&&acidic?'pH đang tăng nhưng đất còn chua. Giữ lịch chăm sóc và tránh bón dồn.'
   :delta<0.3?'Kiểm tra nước đọng, đất khô hoặc mưa lớn và nhật ký phân trước khi đổi cách xử lý.'
   :'Tiếp tục theo dõi đến lần kiểm tra cùng điểm.');
 const targetPh=crs!==null&&crs>=25?[5.5,5.8,6,6.2,6.5].find(ph=>ph>=reading.ph&&(crsFromPhAndL(ph,snapshot.L??0)??Infinity)<25):undefined;
 const targetCrs=targetPh===undefined?null:crsFromPhAndL(targetPh,snapshot.L??0);
 return {readingAgeDays,amendedSinceReading,stale,verified,comparison,recheck,loggedCare,awaitingCareRecheck,soilAdvice,stageAdvice,stage,acidic,candidate,appliedAt,
  daysLeft:persistence.daysElapsed===null?null:Math.max(0,limeReviewDays-persistence.daysElapsed),crs,band:snapshot.band.label,
  targetPh,targetCrs,reviewDays:limeReviewDays,limeAdvice:recentLime
   ?`${lime.scope==='tree_override'?'Cây':'Vườn'} đã bón ${lime.amountPerTreeKg?`${formNumber(lime.amountPerTreeKg)} kg/gốc `:''}${lime.product||'vôi'} cách đây ${persistence.daysElapsed} ngày. Không bón chồng trong thời gian theo dõi.`
   :candidate?'Đối chiếu phiếu đất và điều kiện vườn trước khi chọn vôi. Dùng khung tham khảo và công cụ vòng rải bên dưới.'
   :acidic?'Rà lịch sử vôi, giai đoạn cây và tình trạng thoát nước trước khi quyết định bón đợt mới.'
   :'Duy trì pH và thoát nước. Chưa có lý do để thêm vôi từ số đo này.'};
}

/** Use the latest stored reading per point, keeping unusable readings visible for rechecks. */
export function evidenceReadingPoints(garden:Garden,treeId:string,records:DetailedMeasurement[],now:number,manualRows?:ManualPh[],treeName?:string){
 const points=new Map<number|null,DetailedMeasurement>();
 const seenIds=new Set(records.map(r=>r.id));
 const manual=(manualRows??listManualPhForTree(garden.id,treeId))
  .filter(row=>!seenIds.has(row.id))
  .map(row=>manualPhToMeasurement(row,treeName));
 const rows=[...records,...manual].filter(r=>r.gardenId===garden.id&&r.spotId===treeId&&!r.simulated&&!r.researchSource&&!/^demo[-_]/i.test(r.id)&&!/mô phỏng/i.test(r.notes||'')&&Number.isFinite(r.timestamp)&&r.timestamp>0&&r.timestamp<=now)
  .sort((a,b)=>b.timestamp-a.timestamp||a.id.localeCompare(b.id));
 for(const row of rows){
  const point=row.corner??null;
  if(!points.has(point))points.set(point,row);
 }
 return [...points].map(([corner,reading])=>{
  const {analysis,source}=readingPhIndex(garden,reading,now);
  const resolvedSource=reading.manualMethod===paperPhMethod||reading.manualMethod===meterPhMethod?reading.manualMethod:source;
  return {corner,reading,source:resolvedSource,analysis};
 });
}

export function priorityEvidencePoints(points:ReturnType<typeof evidenceReadingPoints>,now:number){
 const fresh=points.filter(point=>Math.floor((now-point.reading.timestamp)/DAY_MS)<=7&&point.analysis?.status==='research'
  &&!evaluateReadingQuality(point.reading).isSuspectReading);
 return (fresh.length?fresh:points).filter(point=>point.corner!==null&&point.analysis?.status==='research'&&!evaluateReadingQuality(point.reading).isSuspectReading)
  .sort((a,b)=>(b.analysis?.crsRaw??0)-(a.analysis?.crsRaw??0));
}

function readingPoint(reading?:DetailedMeasurement) {
 const corner=reading?.corner;
 const depth=reading?.quality?.depthCm;
 const location=corner&&corner>=1&&corner<=4?`góc ${corner} của cây`:'vị trí đã đánh dấu trên cây';
 const depthNote=typeof depth==='number'&&Number.isFinite(depth)&&depth>0
  ? `Độ sâu đầu dò đã ghi: ${depth.toLocaleString('vi-VN')} cm. Giữ cùng độ sâu khi đo lại.`
  : 'Ghi độ sâu đặt đầu dò để dùng lại khi đo đối chiếu.';
 return `Đo tại ${location}. ${depthNote}`;
}

export function evidenceTaskSources(task:Pick<EvidenceTask,'sourceIds'>){
 return task.sourceIds.flatMap(id=>[...RESEARCH_EVIDENCE.filter(e=>e.id===id&&e.review!=='awaiting_review')
  .map(e=>({title:e.sourceTitle,url:e.backupUrl||e.url,section:e.section,review:e.review})),...KB_SOURCES.filter(s=>s.sourceId===id&&s.urlOrDoi.startsWith('https://')).map(s=>({title:s.title,url:s.urlOrDoi,section:s.sectionOrPage+' · '+s.limitations,review:s.readScope==='abstract_only'?'abstract':'guidance'}))]);
}

/** Chat consumes the same N2 selector; missing facts are checks, never a new dosing model. */
export function evidenceContextForChat(garden:Garden,reading:DetailedMeasurement|undefined,history:DetailedMeasurement[],now:number,stage?:CareStage){
 const plan=buildEvidencePlan(garden,reading,history,now,stage);
 const needs=[...(!reading?['Lần đo có nguồn của cây đang chọn']:[]),
  ...(!garden.soilTexture||garden.soilTexture==='unknown'?['Sa cấu trong hồ sơ vườn']:[]),
  ...(plan.liming.status==='unknown'?['Lịch sử bón vôi chung của vườn']:[]),
  ...(['n','p','k'] as const).filter(k=>plan.metrics[k]===null).map(k=>`${k.toUpperCase()} chưa có trong lần đo`)];
 return {protocolPlan:plan.knowledgePlan,state:plan.state,timeline:plan.timeline,suitableChecks:plan.tasks.map(t=>({...t,classification:'Phù hợp kiểm tra' as const})),
  needsData:needs.map(title=>({title,classification:'Cần thêm dữ kiện' as const})),comparedReadingId:plan.comparedReadingId};
}

/** Read-only selection of checks, not a dosing, chemical-response or notification model. */
export function buildEvidencePlan(garden:Garden,reading?:DetailedMeasurement,history:DetailedMeasurement[]=[],now=Date.now(),treeStage?:CareStage,standingWaterNow=false) {
 const stage=treeStage&&treeStage!=='unknown'?treeStage:garden.careProfile?.stage;
 const liming={...normalizeLimingHistory(garden.limingHistory),scope:garden.limingHistory?.scope};
 const limeOwner=liming.scope==='tree_override'?'Cây':'Vườn';
 const metrics=Object.fromEntries((['ph','ec','moisture','temp','n','p','k'] as VisualMetric[]).map(key=>{
  const v=reading?.[key==='temp'?'temperature':key];return [key,validMetricValue(key,v)?v:null];
 })) as Record<VisualMetric,number|null>;
 const tasks:EvidenceTask[]=[];
 const add=(id:string,title:string,reason:string,period:SolutionPeriod,sourceIds:string[],steps:string[])=>tasks.push({id,title,reason,period,sourceIds,steps});
 const cropSupported=/sầu\s*riêng|sau\s*rieng|durian/i.test(garden.crop||'');
 const snapshot=readingPhIndex(garden,reading,now);
 const trusted=!!reading&&reading.gardenId===garden.id&&!reading.researchSource&&!reading.simulated&&!/^demo[-_]/i.test(reading.id)&&!phiYenReview(reading).excluded&&reading.timestamp>0&&reading.timestamp<=now;
 const state=!cropSupported?'unsupported_crop':!reading?'no_reading':!trusted||snapshot.analysis?.status!=='research'?'check_reading':'ready';
 const timeline=trusted?readingCareTimeline(garden,reading,now):null;
 const knowledgePlan=cropSupported?knowledgePlanForReading(garden,reading,history,stage||'unknown',now,standingWaterNow):null;
 const knowledgeTask:EvidenceTask|undefined=knowledgePlan?{id:knowledgePlan.protocolId,title:knowledgePlan.selectedActions[0]?.title||knowledgePlan.protocolId,
  reason:`${reading?.locationName} · Góc ${reading?.corner??'chưa ghi'} · pH ${metrics.ph?.toLocaleString('vi-VN')??'chưa có'}. Phạm vi vôi: chung vườn.`,period:'today',sourceIds:[...new Set([...knowledgePlan.sources.map(s=>s.sourceId),...knowledgePlan.selectedActions.flatMap(a=>a.sourceIds),...knowledgePlan.followUp.sourceIds])],steps:[...knowledgePlan.selectedActions.map(a=>a.title),...knowledgePlan.steps],followUp:knowledgePlan.followUp,protocolVersion:knowledgePlan.version,outcome:knowledgePlan.completionCriteria.join(' · ')}:undefined;
 const applyKnowledge=()=>{if(knowledgeTask){
  const exclusive=['PROT-VERIFY-01','PROT-LAB-CD-01','PROT-DRAIN-01','PROT-SALINITY-01'].includes(knowledgeTask.id);
  if(exclusive){tasks.splice(0,tasks.length,knowledgeTask);return;}
  const first=tasks[0]?.id;
  tasks.splice(first==='cd-confirmation'||(knowledgeTask.id==='PROT-NUTRI-01'&&first==='maintain-soil')?1:0,0,knowledgeTask);
 }};
 const crs=state==='ready'?snapshot.score:null;
 const screenedReading=trusted&&snapshot.analysis?.phUsed!=null?reading:undefined;
 const waterObserved=standingWaterNow||screenedReading?.standingWater===true
   ||knowledgePlan?.selectedActions.some(action=>action.actionId==='ACT-DRAIN-URGENT')===true;
 const limeDays=limingDaysElapsed(liming,now);
 const recentLime=liming.status==='applied'&&limeDays!==null&&limeDays<limeReviewDays;
 const tailoredPh=screenedReading&&(screenedReading.manualMethod||phNeedsConfirmation(screenedReading)||snapshot.analysis?.phExtrapolated
  ||recentLime||screenedReading.ph<5.5&&(sensitivePhStage(stage)||stage==='sau_thu_hoach'));
 const phTasks=cropSupported&&(waterObserved||tailoredPh&&knowledgePlan?.protocolId!=='PROT-SALINITY-01')
  ?phCareChecklist(garden,screenedReading,now,!!snapshot.analysis?.phExtrapolated,waterObserved,!!knowledgePlan?.labOverride,recentLime,stage):[];
 const phCare=state==='ready'?durianPhCare(metrics.ph,garden.crop):null;
 const isPaperPh=reading?.manualMethod===paperPhMethod;
 const isMeterPh=reading?.manualMethod===meterPhMethod;
 const methodNote=isPaperPh?' Nguồn: Giấy thử pH (ước lượng).':isMeterPh?' Nguồn: Máy đo pH (nhập tay).':'';
 const paperVerifyStep='Số đo đang dùng từ giấy thử pH (ước lượng). Nên đối chiếu lại bằng máy đo pH hoặc mẫu đất trước khi bón vôi lượng lớn.';
 const previous=state==='ready'&&reading?.deviceId?history.filter(r=>r.id!==reading.id&&r.gardenId===garden.id&&r.spotId===reading.spotId&&r.deviceId===reading.deviceId
  &&r.corner===reading.corner&&r.quality?.depthCm===reading.quality?.depthCm
  &&r.timestamp>0&&r.timestamp<reading.timestamp&&!r.researchSource&&readingPhIndex(garden,r,now).source===snapshot.source)
  .sort((a,b)=>b.timestamp-a.timestamp)[0]:undefined;
 const changed=(key:VisualMetric,direction:'higher'|'lower'|'different'='different')=>{
  const prior=previous?.[key==='temp'?'temperature':key],current=metrics[key];
  return current!==null&&validMetricValue(key,prior)&&(direction==='higher'?current>prior:direction==='lower'?current<prior:current!==prior);
 };
 if(!cropSupported)return {knowledgePlan,state,timeline,crs,modelVersion:CD_MODEL.version,metrics,soilTexture:garden.soilTexture||'unknown',liming,comparedReadingId:null,tasks};
 if(phTasks.length&&(state!=='ready'||waterObserved||phNeedsConfirmation(reading)
  ||phTasks[0].id==='ph-mild-acid'&&!!reading?.manualMethod
  ||['ph-before-lime','ph-recent-lime'].includes(phTasks[0].id))){
  tasks.push(...phTasks);
  // Báo cáo KHKT Bảng C.3 (cây vừa bón vôi): chặn bón thêm vôi nhưng vẫn giữ việc hỗ trợ hữu cơ cho vùng rễ.
  if(phTasks[0].id==='ph-recent-lime'&&state==='ready'&&!waterObserved)tasks.push({id:'humic-root-support',title:'Bổ sung axit humic và hữu cơ sạch bảo vệ vùng rễ',
   reason:'Cây đang trong kỳ theo dõi sau bón vôi: không bón thêm vôi, chỉ hỗ trợ rễ bằng hữu cơ đã hoai; không tự suy mức giảm Cd.',period:'week',
   sourceIds:['durian-organic-2025','durian-ph-guidance'],steps:['Dùng phân hữu cơ hoai mục hoặc axit humic có nguồn gốc rõ, tách nhịp với đợt vôi đã rải.',
    'Trải đều dưới tán, chừa thoáng cổ rễ; giữ ẩm vừa và ghi vào nhật ký cây.']});
  if(knowledgeTask&&knowledgePlan?.labOverride)tasks.splice(1,0,knowledgeTask);
  return {knowledgePlan,state,timeline,crs,modelVersion:CD_MODEL.version,metrics,soilTexture:garden.soilTexture||'unknown',liming,comparedReadingId:null,tasks};
 }
 if(state!=='ready'){
  add('verify-reading','Kiểm tra lại lần đo','Lần đo còn thiếu thông tin hoặc nằm ngoài phạm vi dùng CRS để chọn việc.','today',['durian-ph-guidance'],[
   'Mở lịch sử, đối chiếu cây, góc đo, ngày đo và nguồn pH.',
   `Nếu số đo thiếu hoặc đáng ngờ, đo lại và ghi điều kiện lúc đo. ${readingPoint(reading?.gardenId===garden.id?reading:undefined)}`,
   'Trong lúc xác minh, kiểm tra và khơi thông đường thoát nước; tránh để nước đọng quanh gốc. Ghi lại nguồn nước tưới và các vật tư đã sử dụng.',
   'Rà lại phân bón, đặc biệt phân lân: giữ bao bì, nguồn gốc và ngày bón; tạm tránh bổ sung vật tư chưa rõ thành phần cadimi.',
   'Nếu pH vẫn ngoài miền hiệu chỉnh, không dùng CRS để kết luận mức Cd. Lấy mẫu đất và nước theo hướng dẫn của phòng thử nghiệm, rồi lưu kết quả vào hồ sơ cây.',
  ]);
  applyKnowledge();return {knowledgePlan,state,timeline,crs,modelVersion:CD_MODEL.version,metrics,soilTexture:garden.soilTexture||'unknown',liming,comparedReadingId:null,tasks};
 }
 const point=readingPoint(reading);
 const water=soilCareSignals(garden,reading,stage,standingWaterNow);
 const needsMoisture=metrics.moisture!==null&&metrics.moisture<40&&!water.wet&&stage!=='xiet_nuoc';
 const cornerLabel=reading.corner?`Góc ${reading.corner}`:'điểm đo này';
 const dryCareSteps=[
  water.water,
  'Phủ cỏ khô hoặc hữu cơ sạch dưới tán, chừa thoáng cổ rễ. Hoãn rải phân hóa học dạng hạt khi mặt mô còn khô.',
  `pH ${formNumber(reading.ph)}${crs===null?'':` · CRS ${formNumber(crs)}/100`}. Chưa cần bón thêm vôi. Khi đất đã ẩm đều, duy trì hữu cơ hoai, dùng humic theo nhãn khi cần và đo lại ẩm, pH tại ${cornerLabel} sau tưới.`,
 ];
 const limeArea=calculateLimingRing(liming).areaM2;
 const number=(value:number)=>value.toLocaleString('vi-VN',{maximumFractionDigits:3});
 const phReason=phCare?`pH ${number(phCare.ph)} · Khoảng quản lý tham khảo ${number(phCare.target.min)}–${number(phCare.target.max)}.${methodNote}`:'';
 const phHistory=previous&&validMetricValue('ph',previous.ph)?` Cùng điểm: lần trước pH ${number(previous.ph)}, lần này ${number(reading.ph)}.`:'';
 if(crs!==null&&/Chỉ số (cao|rất cao)/.test(snapshot.analysis!.band.label))add('cd-confirmation','Ưu tiên đo xác nhận lại tại cùng góc',`CRS ${number(crs)}/100 · ${snapshot.analysis!.band.label}. Ưu tiên xác minh tại đúng điểm đo.`,'today',['durian-ph-guidance','cd-extraction-2012'],[
  `Dùng số đo đã lưu làm mốc trước xử lý; đánh dấu đúng vị trí để theo dõi sau này. ${point}`,
  'Kiểm tra thoát nước quanh gốc, khơi thông lối thoát nếu nước đọng; ghi lại nguồn nước tưới và những lần bón gần đây.',
  'Kiểm tra bao bì, nguồn gốc phân bón, đặc biệt phân lân. Tạm tránh dùng thêm vật tư chưa rõ thành phần cadimi; ghi lại loại và lượng đã dùng.',
  'Nếu đất chua, kiểm tra lịch sử bón vôi và nhu cầu vôi của đất trước khi chọn loại và lượng; không tự bón lặp chỉ dựa trên CRS.',
  'Đo lại đúng góc này bằng thiết bị CDGuard hoặc máy đo pH, cùng độ sâu; lau sạch đầu dò và chờ số ổn định trước khi lưu.',
  'Nếu 2 lần đo cách nhau ít nhất 7 ngày vẫn ở mức cao, làm theo checklist cải tạo pH. Xét nghiệm phòng thí nghiệm chỉ là tuỳ chọn khi vườn cần giấy tờ xuất khẩu; app không bắt buộc.',
 ]);
 if(phCare?.state==='below')add('acid-soil','Xử lý đất chua tại điểm đo',`${phReason}${phHistory} Cần xác định nhu cầu vôi trước khi bón.`,'today',['durian-ph-guidance','soil-buffer-2024'],[
  `Dùng pH đã lưu làm mốc trước xử lý. ${point} Ghi nếu gốc đang đọng nước hoặc vườn vừa tưới, bón.`,
  `Đối chiếu đất và vôi của vườn: ${gardenSoilLabel(garden)} · ${limingSummary({...liming,notes:undefined})}.`,
  ...(isPaperPh?[paperVerifyStep]:[]),
  liming.status==='applied'
   ? 'Khoan bón lặp. Nếu pH vẫn thấp, đưa số đo và lần bón đã ghi cho cán bộ kỹ thuật để kiểm tra nhu cầu vôi còn lại.'
   : 'Nếu pH vẫn thấp, xác nhận nhu cầu vôi từ mẫu đất và nhãn vật liệu (Vôi nông nghiệp CaCO₃ để nâng pH, hoặc Dolomite khi cần bổ sung thêm Mg) trước khi rải đều dưới tán.',
 ]);
 if(phCare?.state==='above')add('high-ph','Không bón thêm vôi để nâng pH',phReason,'today',['durian-ph-guidance'],[
  'Tạm hoãn việc bón vôi nếu mục tiêu là nâng pH.',
  'Giữ mô thoát nước. Nếu cần phủ đất, dùng hữu cơ đã hoai và chừa thoáng cổ rễ. Chỉ dùng humic theo nhãn khi phù hợp.',
  `${point} Giữ cùng cách đo và ghi lần bón hoặc tưới gần nhất.`,
  ...(isPaperPh?[paperVerifyStep]:[]),
  'Nếu lá non vàng giữa gân hoặc cây suy, kiểm tra sắt và kẽm bằng phân tích đất hoặc lá trước khi bổ sung vi lượng.',
 ]);
 if(phCare?.state==='within')add('maintain-soil',needsMoisture?'Cấp ẩm và bảo vệ rễ tơ':'Giữ cách chăm sóc, theo dõi diễn biến',phReason,'today',['durian-ph-guidance','drip-mulch-2025'],
  needsMoisture?dryCareSteps:[water.water,'Giữ mặt mô thoáng. Phủ hữu cơ sạch dưới tán khi cần giữ ẩm, tránh phủ sát thân.',
   `Chưa cần thêm vôi để nâng pH. Kiểm tra lại pH và ẩm tại ${cornerLabel} trong lần chăm sóc sau.`]);
 if(liming.status==='unknown')add('lime-history','Bổ sung lịch sử vôi của vườn','Cần biết vườn đã dùng vật liệu gì để rà khả năng đáp ứng của đất.','today',['soil-buffer-2024'],[
  'Hỏi người chăm vườn hoặc xem lại nhật ký và bao bì còn lưu.',
  'Ghi ngày, loại và lượng thực tế nếu xác nhận được. Giữ trạng thái chưa rõ cho phần thiếu.',
  'Cập nhật tại hồ sơ chung của vườn.',
 ]);
 if(liming.status==='applied')add('lime-response','Đối chiếu lần bón đã ghi','Đáp ứng pH phụ thuộc đất và vật liệu, cần đối chiếu thực tế trước khi quyết định lần bón sau.','week',['soil-buffer-2024','durian-ph-guidance'],[
  'Mở lịch sử vôi và ghi lại ngày, loại, lượng đã dùng và vị trí rải dưới tán nếu có.',
  ...(limeArea===null?[]:[`Vòng đã ghi trong hồ sơ vườn: ${liming.ringInnerM!.toLocaleString('vi-VN')}–${liming.ringOuterM!.toLocaleString('vi-VN')} m tính từ tâm gốc, diện tích hình học khoảng ${limeArea.toLocaleString('vi-VN',{maximumFractionDigits:2})} m². Dùng để xác định lại khu vực đã làm.`]),
  'Tìm hai lần đo trước và sau ngày bón tại cùng góc, cùng cách đo. Ghi rõ nếu thiếu một mốc.',
  'Nếu pH chưa rõ xu hướng, hỏi cán bộ kỹ thuật trước khi bón lặp hoặc đổi vật liệu.',
 ]);
 if(changed('ec','higher'))add('ec-change','Rà nước tưới và lần bón phân',`EC tăng từ ${number(previous!.ec)} lên ${number(metrics.ec!)} dS/m ở cùng điểm đo. Kiểm tra nước và vật tư trước khi diễn giải.`,'today',['durian-ph-guidance','fertilizer-practices-2025'],[
  `Đo lại EC và ghi tình trạng ẩm đất. ${point}`,
  'Kiểm tra nguồn nước có đổi và vườn có vừa bón phân ở khu đó không.',
  'Nếu EC vẫn tăng hoặc nghi mặn, nhờ kiểm tra nước tưới và đất bằng phương pháp phù hợp.',
 ]);
 if(changed('moisture','lower')&&!(needsMoisture&&phCare?.state==='within'))add('water-check','Kiểm tra đất vùng rễ trước khi tưới',`Ẩm giảm từ ${number(previous!.moisture)}% xuống ${number(metrics.moisture!)}% ở cùng điểm đo. Kiểm tra đất và hệ thống tưới tại chỗ.`,'today',['drip-mulch-2025','durian-ph-guidance'],[
  'Xem đất tại góc đo có khô hay còn đọng nước, rồi kiểm tra đầu tưới có tắc hoặc rò.',
  'Nếu đất khô và thoát nước tốt, rà chế độ tưới theo giai đoạn cây. Nếu đọng nước, kiểm tra đường thoát nước trước.',
  `Ghi thời điểm tưới và đo lại để xem đất có ẩm đều. ${point}`,
 ]);
 if(changed('temp'))add('temperature-check','Đối chiếu giờ và vị trí đo nhiệt',`Nhiệt độ đất lần trước ${number(previous!.temperature)} °C, lần này ${number(metrics.temp!)} °C. Kiểm tra giờ đo, nắng mưa và độ sâu.`,'week',['durian-ph-guidance'],[
  'Ghi giờ đo, trời nắng hay mưa và độ sâu đặt đầu dò.',
  `Đo lại gần cùng giờ. ${point}`,
  'Đối chiếu hai lần trong lịch sử trước khi đổi cách tưới hay phủ gốc.',
 ]);
 const nutrientChanged=(['n','p','k'] as const).some(key=>reading.nutrientSources?.[key]==='sensor'&&previous?.nutrientSources?.[key]==='sensor'&&changed(key));
 if(nutrientChanged||(['n','p','k'] as const).some(k=>metrics[k]!==null))add('nutrients-check','Đối chiếu N/P/K với nhật ký phân','Số N/P/K của đầu dò là ước lượng. Phân tích đất và lá giúp kiểm tra khi cần điều chỉnh dinh dưỡng.','week',['dris-2024','fertilizer-practices-2025'],[
  'Ghi lại những kênh N, P, K có số và giữ trống kênh còn thiếu.',
  'Đối chiếu loại phân, ngày bón và giai đoạn cây trong nhật ký.',
  'Trước khi đổi phân, hỏi nơi xét nghiệm cần lấy lá ở vị trí và tuổi lá nào, lấy đất ở độ sâu nào và cần bao nhiêu mẫu. Đối chiếu kết quả với giai đoạn cây.',
 ]);
 if(stage==='sau_thu_hoach')add('organic-review','Kiểm tra hữu cơ sau thu hoạch','Hồ sơ đang ở giai đoạn sau thu hoạch. Kiểm tra thoát nước và vật liệu trước khi bổ sung.','week',['durian-organic-2025','durian-ph-guidance'],[
  'Xem nhãn hoặc hỏi nguồn gốc, thành phần và tình trạng ủ hoai của vật liệu đang dùng.',
  'Kiểm tra thoát nước quanh gốc trước khi bàn việc bổ sung.',
  'Ghi vật liệu đã dùng và mang thông tin đó khi hỏi cán bộ kỹ thuật.',
 ]);
 if(stage==='nuoi_trai'||stage==='truoc_thu_hoach')add('stage-nutrition','Đối chiếu dinh dưỡng giai đoạn trái',`Giai đoạn đang ghi: ${ALERT_CONFIG.stages[stage]}. Rà dinh dưỡng theo mốc đậu trái và thu hoạch của cây.`,'week',['polyhalite-2025','dris-2024'],[
  'Ghi ngày đậu trái, ngày dự kiến thu hoạch và lần bón gần nhất.',
  'Nếu cây có dấu hiệu bất thường, ghi ảnh và đối chiếu kết quả đất/lá hiện có.',
  'Dùng nhật ký và kết quả phân tích khi trao đổi với cán bộ kỹ thuật về K, Ca và Mg.',
 ]);
 add('review-results','So lại cùng cây và cùng cách đo','Lịch sử đo và việc đã làm giúp theo dõi diễn biến của vùng rễ.','month',['durian-ph-guidance','soil-buffer-2024'],[
  'Chọn lại đúng cây và góc. Ghi mốc tưới, bón hoặc xử lý đã thực hiện.',
  `Dùng cùng máy và cách lấy mẫu. ${point} Ghi nếu mưa, giờ đo hoặc độ ẩm khác lần trước.`,
  'So pH và CRS giữa các lần có thể đối chiếu. Dùng xét nghiệm tương ứng nếu cần xác nhận Cd thay đổi.',
 ]);
 // Choose actionable protocols from the actual tree reading and garden history.
 // No chemical dose or expected Cd reduction is inferred from CRS.
 if(reading&&(phCare?.state==='below'||(crs!==null&&crs>=50))){
  const context=`${reading.locationName||reading.spotId} · ${point} pH ${number(metrics.ph!)}; CRS ${number(crs!)}/100; EC ${metrics.ec===null?'chưa có':number(metrics.ec)+' dS/m'}; ẩm ${metrics.moisture===null?'chưa có':number(metrics.moisture)+'%'}. ${gardenSoilLabel(garden)}. Vôi áp dụng theo hồ sơ ${limeOwner.toLowerCase()}: ${limingSummary(liming)}.${phHistory}`;
  const decorate=(task:EvidenceTask,outcome:string)=>Object.assign(task,{protocolVersion:REMEDIATION_VERSION,references:REMEDIATION_SOURCES,outcome});
  const acid=tasks.find(t=>t.id==='acid-soil');
  const limeDays=limingDaysElapsed(liming,now);
  const limeActive=limeDays!==null&&limeDays<=(liming.persistenceDays??DEFAULT_LIME_PERSISTENCE_DAYS);
  const timely=now-reading.timestamp<8*DAY_MS&&!timeline?.amendmentAt&&!evaluateReadingQuality(reading).isSuspectReading;
  const canReviewLime=timely&&!standingWaterNow&&!limeActive&&(liming.status==='never'||limeDays!==null)
   &&(stage==='sau_thu_hoach'||stage==='ra_dot')&&!isPaperPh;
  const organicStep=stage==='sau_thu_hoach'&&(limeDays===null||limeDays<20)
   ?'Trong quy trình sau thu hoạch, rải hữu cơ đã hoai dưới tán sau bón vôi 15–20 ngày. Có thể dùng humic theo nhãn khi phù hợp với đất.'
   :'Khi đất thoát nước và đã qua giai đoạn cần tách nhịp với vôi, rải hữu cơ hoai dưới tán. Dùng humic theo nhãn khi phù hợp, tránh phân tươi và bùn thải.';
  const lowChloride=water.saline
   ?'Tạm hoãn NPK, KCl và phân đậm đặc. Kiểm tra nước tưới và thoát nước trước khi bón trở lại.'
   :'Khi cây cần kali, ưu tiên nguồn ít clorua như K₂SO₄. Chọn phân lân có thông tin kiểm soát Cd; lân nung chảy là một lựa chọn khi phù hợp đất chua.';
  if(acid){
   const protocol=liming.status==='never'?REMEDIATION_PROTOCOLS.limeNever:liming.status==='applied'?REMEDIATION_PROTOCOLS.limeApplied:REMEDIATION_PROTOCOLS.limeUnknown;
   acid.title=protocol.title;acid.reason=`${context}${methodNote}`;
   const limeAction=limeDays!==null&&limeDays<limeReviewDays
    ?`${limeOwner} đã bón ${liming.product||'vôi'} được ${limeDays} ngày. Khoan bón lặp; giữ ẩm vừa và so với lần đo trước ngày bón.`
    :liming.status==='applied'&&liming.soilTilled===false?'Hồ sơ ghi chỉ rải mặt. Kiểm tra lớp mặt mô và tưới nhẹ nếu mô khô, thoát nước tốt; tránh xới sâu hoặc tự bón thêm. Lần này dùng nhánh chỉ theo pH.'
    :liming.status==='applied'&&limeDays===null?'Khoan bón lặp. Hồ sơ đã có lần bón nhưng chưa xác định ngày bón.'
    :canReviewLime?'Sau khi xác định lượng vôi theo mẫu đất, rải đều CaCO₃ hoặc Dolomite phù hợp trong vành dưới tán, chừa thoáng sát thân. Cào nhẹ khi mặt mô đóng váng, rồi tưới ẩm từng đợt, tránh xới đứt rễ.'
    :'Không cộng thêm vôi khi hồ sơ chưa rõ, cây chưa đến giai đoạn phù hợp hoặc lần đo chưa đủ để chọn đợt bón.';
   acid.steps=[
    `Khơi rãnh quanh mô trước nếu có nước đọng. ${limeAction}`,
    isPaperPh?`${paperVerifyStep} ${organicStep}`:organicStep,
    `${lowChloride} So pH và CRS tại ${cornerLabel.toLowerCase()}${reading.quality?.depthCm?`, độ sâu ${number(reading.quality.depthCm)} cm`:''}. ${limeDays===null?'':`Sau bón vôi, mốc theo dõi của app là ngày 30–${limeReviewDays}. `}Mục tiêu theo dõi là pH về 5,5–6,5 và CRS dưới 25.`,
   ];
   decorate(acid,'Đất thoát nước, pH ổn định hơn tại cùng góc. Xét nghiệm giúp xác nhận Cd trong đất hoặc quả.');
   tasks.splice(tasks.indexOf(acid),1);tasks.splice(tasks[0]?.id==='cd-confirmation'?1:0,0,acid);
  }
  for(const [id,protocol,period] of [
   ['cd-input-control',REMEDIATION_PROTOCOLS.inputs,'today'],
   ['cd-organic-soil',REMEDIATION_PROTOCOLS.organic,'week'],
  ] as const){
   const extraSteps=id==='cd-organic-soil'
    ?['Có thể kết hợp axit humic / phân hữu cơ vi sinh đã hoai, nguồn gốc rõ ràng để cải thiện độ tơi xốp và khả năng đệm pH; tách nhịp với lần rải vôi.']
    :[];
   const task:EvidenceTask={id,title:protocol.title,reason:context,period,sourceIds:['durian-ph-guidance'],steps:[...protocol.steps,...extraSteps]};
   decorate(task,id==='cd-input-control'?'Đã xác định vật tư, nguồn nước và các nguồn cần thay; lưu nhãn/lô vào nhật ký cây.':'Lưu vật liệu và việc đã làm; theo dõi đất, pH và điều kiện rễ. Chưa định lượng mức giảm Cd do hữu cơ.');
   tasks.push(task);
  }
  add('humic-root-support','Bổ sung axit humic và hữu cơ sạch bảo vệ vùng rễ',
   'Giúp đất tơi xốp, tăng khả năng giữ đệm pH và hỗ trợ rễ tơ tại cây đang xử lý; không thay thế vôi và chưa tự suy mức giảm Cd.',
   standingWaterNow?'week':'today',['durian-organic-2025','durian-ph-guidance'],[
    'Khơi rãnh cho ráo nếu nước đang đọng quanh mô. Chờ vùng gốc thoáng trước khi bổ sung vật tư.',
    organicStep,
    `Trải đều dưới tán và chừa thoáng cổ rễ. Kiểm tra lại độ ẩm sau tưới tại ${cornerLabel}.`,
   ]);
  add('fertilizer-crs-adjustment','Điều chỉnh phân bón để hạn chế chua đất và CRS tăng',
   'Hạn chế nguồn phân làm tụt pH thêm hoặc tăng độ linh động Cd tại vùng rễ cây đang theo dõi.',
   crs!==null&&crs>=50?'today':'week',['fertilizer-practices-2025','durian-ph-guidance'],[
    lowChloride,
    'Khi bón trở lại, chia nhỏ đợt đạm. Chỉ bổ sung canxi, magie hoặc kẽm khi kết quả đất, lá hoặc kế hoạch dinh dưỡng cho thấy cây cần.',
    `Đo lại pH và EC tại ${cornerLabel} sau điều chỉnh để xem đất đáp ứng ra sao.`,
   ]);
 } else if(phCare?.state==='within'||phCare?.state==='above'){
  add('soil-humic-maintenance',
   phCare.state==='above'?'Dùng hữu cơ hoai, humic và theo dõi vi lượng khi pH cao':'Nuôi đất khỏe bằng hữu cơ hoai, humic để giữ pH ổn định',
   phCare.state==='above'?'pH đang trên 6,5 nên không bón thêm vôi; tập trung cải thiện hữu cơ vùng rễ và theo dõi khả năng hút vi lượng.':'Giữ độ tơi xốp, khả năng đệm pH và nguồn phân sạch để hạn chế tụt pH và tăng CRS trở lại.',
   'week',['durian-organic-2025','fertilizer-practices-2025'],[
    'Bổ sung phân hữu cơ đã hoai kết hợp axit humic có nguồn gốc rõ ràng theo giai đoạn cây để nuôi hệ vi sinh và giữ ẩm đều vùng rễ.',
    'Giữ nguồn phân lân, kali sạch và chia nhỏ lần bón đạm; không bón dư đạm amoni gây chua hóa đất.',
    phCare.state==='above'
     ?'Quan sát lá non để phát hiện sớm dấu hiệu khó tiêu vi lượng (Fe, Zn, Mn) khi pH cao và kiểm tra nước tưới.'
     :'Giữ gốc thông thoáng, tủ ẩm sạch khi nắng khô và đo lại cùng góc để theo dõi diễn biến.',
   ]);
 }
 applyKnowledge();
 if(phTasks[0]?.id==='ph-sensitive-stage'&&!['PROT-VERIFY-01','PROT-LAB-CD-01','PROT-DRAIN-01','PROT-SALINITY-01'].includes(tasks[0]?.id)){
  const observations=tasks.filter(task=>['lime-history','lime-response','ec-change','water-check','temperature-check','nutrients-check','stage-nutrition'].includes(task.id));
  tasks.splice(0,tasks.length,...observations);
 }
 if(phTasks.length&&!['PROT-VERIFY-01','PROT-LAB-CD-01','PROT-DRAIN-01','PROT-SALINITY-01'].includes(tasks[0]?.id)){
  tasks.unshift(...phTasks);
 }
 return {knowledgePlan,state,timeline,crs,modelVersion:CD_MODEL.version,metrics,soilTexture:garden.soilTexture||'unknown',liming,comparedReadingId:previous?.id??null,tasks};
}
