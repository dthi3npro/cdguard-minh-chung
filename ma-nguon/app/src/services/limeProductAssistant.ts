import type {Garden,ChatMessage} from '../types';
import {LIMING_PRODUCT_CHOICES,regionalLimeReference} from '../config/limingProducts';
import {normalizeLimingHistory} from './gardenLiming';
import {assistantQuestionContext,normalizeAssistantText} from './assistantConversation';
import {asksForLimeDose} from './limeAdviceGuard';

export const LIME_GUIDANCE_INSTRUCTION='limeGuidance chỉ là tài liệu tham khảo chọn loại vôi và loại đã ghi chung cả vườn. Không coi recordedProduct là loại khuyên dùng, không tự chọn loại/liều từ tỉnh, tên đất hoặc CRS. regionalReference chỉ nói đúng tình huống trong note; chưa xác nhận vườn có tình huống đó. Không viết lại hồ sơ hoặc hỏi nhập vôi riêng từng cây. Nếu thiếu phân tích đất/Mg thì nói cần kiểm tra; không suy thiếu Mg từ EC/NPK. App hiển thị nguồn riêng, không tự bịa tài liệu hoặc thương hiệu.';
export function gardenLimeGuidance(garden:Garden){
 const history=normalizeLimingHistory(garden.limingHistory);
 return {scope:'shared-garden',province:garden.province||null,status:history.status,
  recordedProduct:history.status==='applied'?history.product||null:null,
  products:LIMING_PRODUCT_CHOICES.map(p=>({name:p.label,note:p.note,source:p.source})),
  regionalReference:regionalLimeReference(garden.province),regionalConditionConfirmed:false,dose:null};
}
/** Deterministic, sourced reading aid; never updates garden metadata or invents a dose. */
export function limeProductReply(question:string,garden:Garden,history:ChatMessage[]=[]){
 const q=normalizeAssistantText(assistantQuestionContext(question,history));
 if(asksForLimeDose(question)||!/(?:\bvoi\b|dolomite)/.test(q)||!/loai|chon|nen dung|dia chi|khu vuc|dolomite/.test(q))return null;
 const info=gardenLimeGuidance(garden);
 const recorded=info.recordedProduct?`Hồ sơ vườn đang ghi đã dùng: **${info.recordedProduct}**. Đây không phải khuyến nghị bón thêm.`:info.status==='never'?'Hồ sơ vườn ghi nhận chưa bón vôi.':'Hồ sơ vườn chưa ghi rõ loại vôi đã dùng.';
 const regional=info.regionalReference?`${info.regionalReference.note}\n[Nguồn địa phương](${info.regionalReference.url})`:'Chưa có khuyến cáo riêng đã kiểm chứng cho địa chỉ này. Không tự chọn loại vôi chỉ từ tỉnh/xã.';
 return `${recorded}\n\n${info.province?`Khu vực: ${info.province}. `:''}${regional}\n\n${info.products.map(p=>`• **${p.name}:** ${p.note}\n[Nguồn tham khảo](${p.source.url})`).join('\n\n')}\n\nBạn cần đối chiếu pH và kết quả kiểm tra đất để chốt loại với cán bộ kỹ thuật. Ghi loại và lượng đã bón trong **Hồ sơ vườn → Sa cấu & vôi**; dùng chung mọi cây, không nhập lại ở từng cây. Thông tin tham khảo, nên hỏi cán bộ khuyến nông.`;
}
