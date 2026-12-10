import {assistantQuestionContext,normalizeAssistantText} from './assistantConversation';
import {durianPhCare} from './durianPhCare';
import type {ChatMessage} from '../types';
import {soilTextureLabel,SOIL_TEXTURE_OBSERVATIONS,normalizeSoilTexture,SOIL_TEXTURE_GUIDE_SOURCE} from '../config/soilParams';
import {limingSummary} from './gardenLiming';
import {calculateCdResearch,CD_MODEL,crsResearchBand,type CdResearchResult} from '../utils/cdResearchModel';

/** Labels and transitions come from the model's existing band function. */
function bandSummary(){
 const starts=Array.from({length:101},(_,n)=>n).filter(n=>n===0||crsResearchBand(n).label!==crsResearchBand(n-1).label);
 if(starts.length!==4)return 'Xem các mức minh họa trong màn CRS.';
 const [a,b,c]=starts.slice(1);
 return `Thấp dưới ${a}; Vừa ${a}–${b}; Cao ${b}–${c}; Rất cao từ ${c}. Mỗi mức giữa không bao gồm cận trên; đây là phân mức minh họa.`;
}
export const CRS_ASSISTANT_DISCLAIMER='CRS không thay xét nghiệm cadimi. Thông tin tham khảo, nên hỏi cán bộ khuyến nông.';
export function localCRSAnswer(question:string,history:ChatMessage[],scopeName:string,texture:unknown,liming:unknown,unavailable=false,readings:{id?:string;measuredAt:number;ph?:number;crs?:number|null;version?:string|null;treeId?:string}[]=[],result?:CdResearchResult|null){
 const q=normalizeAssistantText(assistantQuestionContext(question,history));
 const intro=''; void unavailable;
 if(/co che|hoa hoc|nguyen ly|tai sao do ph|vi sao do ph|cacl2|linh dong|ion|ket tua|bat dong hoa|tan vao re/.test(q)){
  return `${intro}**Vì sao app dùng pH?**\n\n`
   + `• **pH cho biết đất chua đến mức nào.** Khi đất chua hơn, một phần cadimi có thể dễ hòa tan và rễ dễ hấp thu hơn. pH không phải phép đo cadimi trực tiếp.\n\n`
   + `• **Cd linh động** là phần cadimi dễ hòa tan trong đất, khác với toàn bộ cadimi có trong đất. App dùng pH đã đo để dự đoán phần này.\n\n`
   + `• **Vôi có thể giúp giảm chua**, nhưng chưa thể kết luận hiệu quả cho vườn chỉ từ một số đo. App không tự đưa liều vôi hay dùng lượng vôi để tính CRS hiện tại.\n\n`
   + `Kết quả còn thử nghiệm, không kết luận cây đã hấp thu bao nhiêu cadimi hoặc quả có an toàn hay không. Muốn biết lượng cadimi thực tế cần xét nghiệm.\n\n${CRS_ASSISTANT_DISCLAIMER}`;
 }
 if(/crs.*(?:la gi|nghia la)|(?:la gi|nghia la).*crs/.test(normalizeAssistantText(question)))return `${intro}CRS (Dự đoán độ linh động Cadimi) là chỉ số theo dõi đất trong CDGuard. Điểm càng cao thì mô hình dự đoán cadimi càng dễ linh động. Xác nhận nồng độ cadimi và độ an toàn của nông sản cần xét nghiệm phù hợp. ${bandSummary()} Công thức mới kiểm chứng trên đất thí nghiệm của nhóm, chưa kiểm định độc lập.\n\nBạn muốn xem hồ sơ ${scopeName} hay kiểm tra dữ liệu còn thiếu?\n\n${CRS_ASSISTANT_DISCLAIMER}`;
 if(/crs|cadimi|cadmium|cong thuc|mo phong/.test(q)){
  const latest=result?readings.find(r=>r.id===result.input.measurementId&&r.ph===result.phUsed&&(r.measuredAt>0?r.measuredAt:null)===result.input.measuredAt):undefined;
  const model=latest&&result?.version===CD_MODEL.version?calculateCdResearch(result.input,result.calculatedAt):null;
  const ph=model?.phUsed??undefined,raw=model?.crsRaw??null;
  const care=durianPhCare(ph);
  const values=raw===null?'Chưa đủ pH, nguồn và thời điểm để tính; chọn lần đo đã xác nhận trong Quản lý CRS.':`Mẫu gần nhất: pH ${ph}, CRS dự đoán ${raw.toFixed(2)}, Cd linh động dự đoán ${model!.cPred!.toFixed(4)} µg/kg (dự đoán, không phải xét nghiệm). ${model!.band.label}. ${ph!<CD_MODEL.phMin||ph!>CD_MODEL.phMax?'pH nằm ngoài khoảng đã dùng xây dựng công thức; cần kiểm tra thêm.':''} Ngày đo: ${latest!.measuredAt?new Date(latest!.measuredAt).toLocaleString('vi-VN'):'chưa có ngày đo trong dữ liệu nguồn'}. Đây không phải chỉ số đại diện mọi cây.${care?.state==='above'?' pH cao hơn mục tiêu sầu riêng; không bón thêm vôi để nâng pH. CRS thấp không đồng nghĩa với việc đất đã phù hợp mọi mặt cho cây.':''}`;
  if(!/cong thuc|phien ban|mo hinh/.test(q))return `${intro}**${scopeName}**\n${raw===null?'Mình chưa có đủ số đo để xem CRS. Bạn chọn cây, đo rồi lưu số đo trước nhé.':`CRS hiện tại: **${raw.toLocaleString('vi-VN',{maximumFractionDigits:2})}/100** (mức ${model!.band.label.replace(/^Chỉ số /i,'')}).\npH của mẫu gần nhất: **${ph!.toLocaleString('vi-VN',{maximumFractionDigits:2})}**.${care?.state==='above'?'\npH cao hơn mục tiêu sầu riêng; không bón thêm vôi để nâng pH. CRS thấp không đồng nghĩa với việc đất đã phù hợp mọi mặt cho cây.':''}`}\n\nCRS tính từ độ chua của đất, không phải số đo cadimi trực tiếp hay kết luận quả an toàn.\n\n${CRS_ASSISTANT_DISCLAIMER}`;
  return `${intro}**${scopeName} · mô hình ${CD_MODEL.version}**\n${values}\n\nChỉ dùng pH thực đo để tính CRS và Cd linh động dự đoán. Đây không phải nồng độ cảm biến đo trực tiếp. Vôi và sa cấu chỉ là thông tin lưu kèm; không tham gia công thức. Không mô phỏng vôi hoặc dự báo tương lai.\n\nPhân mức minh họa, chưa phải ngưỡng an toàn cho cây hoặc quả. Mô hình hiệu chỉnh trên tám nhóm, chưa kiểm định độc lập. Điểm cũ giữ nguyên. ${CRS_ASSISTANT_DISCLAIMER}`;
 }
 if(/sa cau|cam nhan|ve dat|dat cat|dat set/.test(q))return `${intro}**${scopeName} · Sa cấu: ${soilTextureLabel(texture)}**\n${SOIL_TEXTURE_OBSERVATIONS[normalizeSoilTexture(texture)]}\n\nSa cấu dùng chung cho cả vườn. Nếu chưa xác định, mở hồ sơ vườn để nhập một lần; không nhập riêng cho cây.\n\n[Nguồn đối chiếu: USDA NRCS](${SOIL_TEXTURE_GUIDE_SOURCE.url})\n\n${CRS_ASSISTANT_DISCLAIMER}`;
 if(/voi|sau bon|phan ung/.test(q))return `${intro}**${scopeName}**\n${limingSummary(liming)}\n\nChưa có phép tính lượng vôi được duyệt. Đối chiếu ngày bón và các lần đo pH thực tế trước–sau; chưa kết luận hiệu quả chỉ từ một lần đo. Ngày, loại và lượng vôi chỉ cập nhật trong hồ sơ vườn, áp dụng chung cho mọi cây.\n\n${CRS_ASSISTANT_DISCLAIMER}`;
 if(/thieu|bo sung|can.*du lieu/.test(q))return `${intro}**${scopeName}**\nCần đối chiếu pH thực đo, sa cấu và lịch sử bón vôi. Các mục chưa biết được giữ trống; không tự điền. CRS dự đoán tính từ pH trong màn Quản lý CRS, không cần vôi ở chế độ đo. Số đo pH theo từng cây; sa cấu và vôi chỉ bổ sung ở hồ sơ vườn.\n\n${CRS_ASSISTANT_DISCLAIMER}`;
 if(/\bph\b|\bcrs\b|so do|chi so/.test(q)&&readings.length){
  const r=readings[0],ph=typeof r.ph==='number'&&Number.isFinite(r.ph)?r.ph.toLocaleString('vi-VN',{maximumFractionDigits:2}):'chưa có';
  const score=typeof r.crs==='number'&&Number.isFinite(r.crs)?`${r.crs.toLocaleString('vi-VN',{maximumFractionDigits:2})} (đã lưu; phiên bản ${r.version||'chưa ghi'})`:'chưa có';
  return `${intro}**${scopeName}**\npH của mẫu gần nhất: ${ph}. CRS lịch sử: ${score}. Ngày đo: ${r.measuredAt?new Date(r.measuredAt).toLocaleString('vi-VN'):'chưa có ngày đo trong dữ liệu nguồn'}.${r.treeId?' Đây là mẫu của một cây, không đại diện CRS toàn vườn.':''}\n\nMở Quản lý CRS để tính phân tích mới từ pH, giữ nguyên điểm lịch sử. Bạn muốn đối chiếu pH, sa cấu hay lịch sử bón vôi?\n\n${CRS_ASSISTANT_DISCLAIMER}`;
 }
 return `${intro}**${scopeName}**\nCRS (Dự đoán độ linh động Cadimi) là chỉ số ước tính từ pH, mới kiểm chứng trên đất thí nghiệm của nhóm. Bạn muốn giải thích pH đã lưu, xác định sa cấu hay kiểm tra việc bón vôi?\n\n${CRS_ASSISTANT_DISCLAIMER}`;
}
