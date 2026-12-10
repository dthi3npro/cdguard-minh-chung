import {calibrationFit} from '../utils/cdResearchModel';
/** Answer model questions locally without confusing them with device accuracy. */
export function learningIntentReply(question:string):string|null {
 const q=question.toLocaleLowerCase('vi-VN');
 if(/máy đo|thiết bị|cảm biến|đầu đo|đầu dò|con em|học thêm cách|học cách/i.test(q))return null;
 if(/(độ chính xác|chính xác|sai số|độ tin cậy)/i.test(q)&&/\bcrs\b|\bcd\b|cadimi|cadmium|dự đoán|mô hình|công thức/i.test(q)){
  const fit=calibrationFit(),mae=fit.mae.toLocaleString('vi-VN',{minimumFractionDigits:3,maximumFractionDigits:3});
  return `Công thức CRS khớp trên ${fit.n} nhóm thí nghiệm (Cd đo AAS); sai số tuyệt đối trung bình trên chính bộ này khoảng ${mae} µg/kg. Chưa kiểm định độc lập; CRS hỗ trợ ưu tiên cây cần xét nghiệm, không thay xét nghiệm. Thông tin tham khảo, nên hỏi cán bộ khuyến nông.`;
 }
 if(!/(học|huấn luyện)/i.test(q)||!/(\bapp\b|\bai\b|mô hình|trợ lý|\bcrs\b|dữ liệu)/i.test(q))return null;
 return 'Hiện chưa. CRS dùng công thức cố định khớp từ thí nghiệm của nhóm; kết quả chưa kiểm định độc lập. App có khung học thử nghiệm từ mẫu Cd phòng lab trong chế độ Nghiên cứu; việc có mẫu mới và kết quả kiểm định cần được kiểm tra riêng. Số đo cảm biến không tự thay đổi công thức. Thông tin tham khảo, nên hỏi cán bộ khuyến nông.';
}
