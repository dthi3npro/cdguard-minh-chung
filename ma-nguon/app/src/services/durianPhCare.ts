import {phReference,validMetricValue} from '../config/metricVisuals';
import {detectCrop} from '../data/leafDiseaseCatalog';

/** Reuse the existing sourced target. A missing value is never replaced by zero. */
export function durianPhCare(ph:number|null|undefined,crop='sầu riêng'){
 const target=phReference(crop);
 if(!target||ph==null||!validMetricValue('ph',ph))return null;
 const state=ph<target.min?'below':ph>target.max?'above':'within';
 const plans={
  above:{label:'Cao hơn mục tiêu',symbol:'↑',color:'#b45309',tint:'#fffbeb',reason:'pH cao hơn khoảng phù hợp cho sầu riêng.',
   actions:['Kiểm tra lại đầu dò và đo lại cùng vị trí.','Đối chiếu lịch sử vôi, phân bón và dinh dưỡng.','Không bón thêm vôi để nâng pH; trao đổi với cán bộ kỹ thuật.']},
  below:{label:'Dưới mục tiêu',symbol:'↓',color:'#b45309',tint:'#fffbeb',reason:'pH thấp hơn khoảng phù hợp cho sầu riêng.',
   actions:['Kiểm tra lại đầu dò và đo lại cùng vị trí.','Đối chiếu thoát nước, lịch sử phân bón và nguyên nhân đất chua.','Đánh giá nhu cầu cải tạo cùng cán bộ kỹ thuật; chưa tự suy liều vôi.']},
  within:{label:'Phù hợp',symbol:'✓',color:'#047857',tint:'#ecfdf5',reason:'pH nằm trong khoảng mục tiêu, chưa xác nhận an toàn cadimi.',
   actions:['Duy trì điều kiện đất và theo dõi pH.','Đối chiếu độ ẩm, EC và dinh dưỡng trước khi thay đổi cách chăm sóc.']},
 };
 return {state,ph,target,...plans[state],recheck:'Chọn lịch đo lại theo điều kiện thực tế hoặc hướng dẫn kỹ thuật; app chưa tự đặt số ngày.'};
}

export function carePhReply(question:string,scopeName:string,ph:number|null|undefined,crop='sầu riêng'){
 const text=question.toLocaleLowerCase('vi');
 const askedCrop=detectCrop(question);if(askedCrop&&askedCrop!=='durian'||/cà\s*phê|ca\s*phe/i.test(question))return null;
 if(!/\bph\b|vôi|đất chua/.test(text)||/cadimi|cadmium|\bcrs\b/.test(text))return null;
 const care=durianPhCare(ph,crop);if(!care)return null;
 return `**${scopeName} · pH đã lưu ${care.ph.toLocaleString('vi-VN')}**\n${care.label}; mục tiêu 5,5–6,5.\n\n${care.actions.map(a=>`• ${a}`).join('\n')}\n\npH phù hợp cho cây được đánh giá riêng với CRS. Đây là khoảng quản lý tham khảo, không phải ngưỡng gây hại tuyệt đối. Thông tin tham khảo, nên hỏi cán bộ khuyến nông.`;
}
