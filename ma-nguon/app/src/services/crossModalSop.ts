import library from '../data/durianSopSources.json';
import type {Garden} from '../types';
import type {DetailedMeasurement} from './roomStorageService';
import type {FieldNote} from './fieldJournalService';
import {readingPhIndex} from './phIndex';
import {durianPhCare} from './durianPhCare';
import {calculateLimingRing} from '../utils/limingRing';
import {CD_MODEL,crsFromPH} from '../utils/cdResearchModel';
import {phiYenReview} from '../data/phiYenReadings';

export const SOP_SOURCES=library.sources;
export const SOP_LEAF_PROTOCOLS=library.leafProtocols;
export const SOP_REFERENCE_FRAMES=library.referenceFrames;
export const SOP_VERSION=library.version;
const DAY=86400000;
export interface SopOptions {now?:number;notes?:FieldNote[];innerM?:number;outerM?:number;standingWater?:boolean;demonstrationClassId?:string;treeAge?:number}
const eligible=(garden:Garden,r:DetailedMeasurement,now:number)=>r.gardenId===garden.id&&!!r.spotId&&r.timestamp>0&&r.timestamp<=now&&!r.simulated&&!r.researchSource&&!/^demo[-_]/i.test(r.id)&&!phiYenReview(r).excluded&&readingPhIndex(garden,r,now).analysis?.status==='research';

/** Select one saved photo of exactly this tree; an uncertain/latest photo supersedes an older accepted one. */
export function treeSopVision(notes:FieldNote[],gardenId:string,treeId:string,now:number){
 const note=notes.filter(n=>n.kind==='photo'&&n.gardenId===gardenId&&n.treeId===treeId&&n.createdAt>0&&n.createdAt<=now&&n.leafAnalysis)
  .sort((a,b)=>b.createdAt-a.createdAt||a.id.localeCompare(b.id))[0];
 const result=note?.leafAnalysis;
 const accepted=!!result&&['healthy','attention','likely_disease'].includes(result.status)&&Number.isFinite(result.confidence)&&result.confidence>=0&&result.confidence<=100;
 return {noteId:note?.id??null,recordedAt:note?.createdAt??null,modelVersion:result?.modelVersion??null,
  classId:accepted&&SOP_LEAF_PROTOCOLS.some(p=>p.classId===result.classId)?result!.classId!:null};
}

/** Deterministic four-step checklist. Geometry scales units only; texture never supplies a dose multiplier. */
export function buildCrossModalSop(garden:Garden,reading:DetailedMeasurement|undefined,history:DetailedMeasurement[]=[],options:SopOptions={}){
 const now=options.now??Date.now();
 const supported=/sầu\s*riêng|sau\s*rieng|durian/i.test(garden.crop||'');
 const ready=!!reading&&supported&&eligible(garden,reading,now);
 const vision=treeSopVision(options.notes??[],garden.id,reading?.spotId??'',now);
 const classId=options.demonstrationClassId||vision.classId;
 const leaf=SOP_LEAF_PROTOCOLS.find(p=>p.classId===classId)??null;
 const area=calculateLimingRing({ringInnerM:options.innerM,ringOuterM:options.outerM}).areaM2;
 const phCare=ready?durianPhCare(reading!.ph,garden.crop):null;
 const phSourceKey=(r:DetailedMeasurement)=>readingPhIndex(garden,r,now).source;
 const previous=ready&&reading?.deviceId?history.filter(r=>eligible(garden,r,now)&&r.spotId===reading.spotId&&r.deviceId===reading.deviceId&&r.corner===reading.corner&&phSourceKey(r)!==null&&phSourceKey(r)===phSourceKey(reading)&&r.timestamp<reading.timestamp)
  .sort((a,b)=>b.timestamp-a.timestamp)[0]:undefined;
 const ecRising=!!previous&&Number.isFinite(reading!.ec)&&reading!.ec>0&&Number.isFinite(previous.ec)&&previous.ec>0&&reading!.ec>previous.ec;
 const wetScreen=ready&&Number.isFinite(reading!.moisture)&&reading!.moisture>80&&reading!.moisture<=100;
 const physical=[!ready?'Kiểm tra nguồn và đo lại trước khi chọn can thiệp theo số đo.':
  options.standingWater?'Có nước đọng: kiểm tra và khai thông đường thoát nước hiện có; điều tiết tưới, tránh xới làm tổn thương rễ.':
  wetScreen?'Ẩm >80%: kiểm tra lại độ ẩm và nước đọng tại gốc, tạm rà lịch tưới/thoát nước trước khi đổi vật tư. Mốc >80% là sàng lọc của dự án, chưa phải ngưỡng úng đã hiệu chuẩn.':
  'Kiểm tra đất vùng rễ, mưa gần đây và đường nước; điều tiết tưới theo tình trạng thực tế.',
  'Nếu mặt đất đóng váng sau ngập, chỉ phá váng nông 1–3 cm khi phù hợp; không xới sâu hay làm đứt rễ. Trên đất phèn, không tự hạ mực nước quá mức vì có thể oxy hóa pyrit và phát sinh nước chua.',
  'Tỉa cành sát gốc, cành bệnh hoặc giao tán để tăng thông thoáng; thu gom tàn dư bệnh. Với lá khỏe, không cắt tỉa hay dùng thuốc chỉ do kết quả ảnh.',
  ...(ecRising?['EC tăng so với lần trước cùng cây/góc/máy: kiểm tra nguồn nước tưới và nhật ký phân; chưa kết luận mặn nếu phương pháp đo chưa được đối chiếu.']:[]),
  ...(leaf?[leaf.inspect,...leaf.actions]:['Ảnh chưa đủ căn cứ: chụp bổ sung hai mặt lá và toàn tán; chưa phân loại tác nhân.'])];
 const root=[area===null?'Nhập khoảng cách từ tâm gốc đến ranh trong r₁ và mép tán r₂ để tính diện tích.':`Vùng hình học A = π(r₂² − r₁²) = ${area.toLocaleString('vi-VN',{maximumFractionDigits:2})} m².`,
  'r₁ là ranh chừa quanh gốc, không phải bán kính thân; r₂ là tán quy ước hình tròn. Diện tích này không đo được phân bố rễ thực.',
  phCare?.state==='above'?'pH cao hơn mục tiêu hiện có: không bón thêm vôi để nâng pH.':phCare?.state==='below'?'Đất chua: đối chiếu nhu cầu vôi và sức đệm đất trước khi chọn vật liệu.':'Đối chiếu pH và hồ sơ vôi trước khi đổi vật liệu.',
  'Sa cấu và vôi dùng chung hồ sơ vườn. Không đào trộn sâu quanh rễ; vị trí phân bố vật liệu theo tài liệu và hướng dẫn tại vườn.'];
 const references=[...(!ready||phCare?.state==='above'?['Chưa chọn khung vôi cho số đo này.']:['Khung tài liệu chỉ được dùng khi khớp tuổi cây, giai đoạn sau thu hoạch, trạng thái đất và điều kiện thoát nước; đây là tài liệu tham khảo, không phải đơn tự động.']),
  'Nếu nghi hạn mặn, xác minh độ mặn của nguồn nước/đất bằng phương pháp phù hợp trước; quy trình phục hồi hạn mặn của SOFRI là quy trình riêng, không được kích hoạt chỉ từ EC đầu dò.',
  'N/P/K đầu dò là ước lượng; cần đối chiếu đất/lá và giai đoạn, không suy lượng phân từ đầu dò.',
  ...(leaf?.actives.length?[`Tài liệu kỹ thuật có nhắc hoạt chất: ${leaf.actives.join(', ')}. Đây không phải kết luận AI hay chỉ định dùng thuốc; cần xác minh tác nhân, đúng sản phẩm–sầu riêng–đối tượng trong danh mục hiện hành và làm theo nhãn/4 đúng.`]:['Không chọn hoạt chất từ nhãn khỏe, Blight hoặc ảnh chưa rõ; cần cán bộ BVTV xác minh nếu bệnh lan.']),
  'Nguồn hiện có không lập ma trận liều đủ theo tuổi × đường kính tán × 12 lớp USDA. Sa cấu dùng chung vườn; diện tích chỉ mô tả hình học, không tự đổi thành kg/cây hay liều bón.'];
 const verify=['Đánh dấu đúng bốn góc cũ; giữ máy, nguồn pH, độ sâu và cách lấy mẫu, ghi thêm mưa/tưới/bón.',
  'Ghi ngày đã can thiệp; so với lần đo nền trong 24 giờ trước và lần đo ngày 7–14. Cửa sổ theo dõi do dự án đề xuất, chưa phải thời gian phục hồi đã kiểm định.',
  'Tính từng góc ΔpH = pH_sau − pH_trước, ΔCRS = R_v3(pH_sau) − R_v3(pH_trước); chỉ tổng hợp khi đủ 4/4 cặp.',
  'Ghi ảnh lá mới, vết mới và diễn biến tán; nếu cây suy nhanh hoặc vết lan, nhờ BVTV sớm, không chờ hết cửa sổ.',
  'Biến thiên mô tả diễn biến; chưa chứng minh hiệu quả xử lý hay Cd thực tế giảm.'];
 return {version:SOP_VERSION,state:!supported?'unsupported_crop':ready?'ready':'check_reading',areaM2:area,soilTexture:garden.soilTexture??'unknown',treeAge:options.treeAge??null,liming:garden.limingHistory??{status:'unknown'},
  crs:ready?readingPhIndex(garden,reading,now).score:null,vision,leaf,demonstration:!!options.demonstrationClassId,ecRising,wetScreen,
  steps:[{title:'Xử lý vật lý và thủy lợi tại gốc',items:physical,sourceIds:['S3','S7',...(leaf?.sourceIds??[])]},
   {title:'Khoanh vùng rễ theo tán, rà đất',items:root,sourceIds:['S1','S3','S8']},
   {title:'Khung vật tư và hoạt chất có nguồn',items:references,sourceIds:['S1','S2','S5','S8',...(leaf?.sourceIds??[])]},
   {title:'Đo lại và đối chiếu bốn góc',items:verify,sourceIds:[]}],
  referenceFrames:SOP_REFERENCE_FRAMES};
}

/** Recalculate BOTH sides using the same current version. Never subtract old saved CRS from current CRS. */
export function reviewFourCorners(garden:Garden,treeId:string,records:DetailedMeasurement[],interventionAt:number,now=Date.now()){
 const validDate=Number.isFinite(interventionAt)&&interventionAt>0&&interventionAt<=now;
 const usable=validDate?records.filter(r=>eligible(garden,r,now)&&r.spotId===treeId&&!!r.deviceId):[];
 const rows=([1,2,3,4] as const).map(corner=>{
  const before=usable.filter(r=>r.corner===corner&&r.timestamp<=interventionAt&&r.timestamp>=interventionAt-DAY).sort((a,b)=>b.timestamp-a.timestamp)[0];
  const beforeSource=before?readingPhIndex(garden,before,now).source:null;
  const after=before?usable.filter(r=>r.corner===corner&&r.timestamp>=interventionAt+7*DAY&&r.timestamp<=interventionAt+14*DAY&&r.deviceId===before.deviceId&&beforeSource!==null&&readingPhIndex(garden,r,now).source===beforeSource&&r.quality?.depthCm===before.quality?.depthCm).sort((a,b)=>a.timestamp-b.timestamp)[0]:undefined;
  const crsBefore=before?crsFromPH(before.ph):null,crsAfter=after?crsFromPH(after.ph):null;
  const comparable=!!before&&!!after&&crsBefore!==null&&crsAfter!==null;
  const days=comparable?(after!.timestamp-before!.timestamp)/DAY:null;
  return {corner,beforeId:before?.id??null,afterId:after?.id??null,phBefore:before?.ph??null,phAfter:after?.ph??null,crsBefore,crsAfter,days,
   deltaPh:comparable?after!.ph-before!.ph:null,deltaCrs:comparable?crsAfter!-crsBefore!:null,
   phPerDay:comparable&&days!>0?(after!.ph-before!.ph)/days!:null};
 });
 const coverage=rows.filter(r=>r.deltaPh!==null).length;
 return {modelVersion:CD_MODEL.version,validDate,coverage,rows,meanDeltaPh:coverage===4?rows.reduce((sum,r)=>sum+r.deltaPh!,0)/4:null,
  meanDeltaCrs:coverage===4?rows.reduce((sum,r)=>sum+r.deltaCrs!,0)/4:null,
  note:'Cùng phiên bản v3 cho hai mốc; điểm đã lưu giữ nguyên. Chưa chứng minh quan hệ nhân quả hay Cd xét nghiệm giảm.'};
}
