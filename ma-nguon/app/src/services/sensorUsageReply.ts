/** Product support answers describe existing UI; they do not infer a live connection or invent readings. */
export function sensorUsageReply(question: string): string | null {
 const q=question.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
 const reminder='Tham khảo thêm cán bộ khuyến nông. CRS không thay xét nghiệm.';
 let answer:string;
 if(/(?:firebase|gui|ket noi|loi).*(?:401|403)|(?:401|403).*(?:firebase|loi)/.test(q)){
  answer='Firebase đang từ chối yêu cầu. Cần xem mã HTTP và nội dung Reply trên Serial để kiểm tra token hoặc quyền truy cập. Không mở toàn bộ Rules công khai. WiFi vào được mạng chưa có nghĩa số đo đã gửi thành công.';
 }else if(/\bnpk\b|n\/p\/k/.test(q)&&/chua|khong|gui|len app|nhan|thieu/.test(q)){
  answer='App chỉ hiện N/P/K khi gói gửi từ máy có các số này. Kiểm tra values trên Firebase có n, p, k không. Nếu chưa có thì cần cập nhật firmware trong máy ESP32; cài APK không đổi code máy đo. Ô trống là chưa có số, không phải bằng không.';
 }else if(/so do|ban do|du lieu/.test(q)&&/chua luu|luu ngay|bo so do|xoa so do|so do moi|moi nhat|gan nhat/.test(q)){
  answer='Khi app nhận số đo mới, mở “Số đo mới nhất” để xem giờ đo, các chỉ số và CRS tính từ pH. Bấm Lưu ngay, chọn đúng vườn, cây và góc, đối chiếu số trên máy rồi xác nhận Lưu vào cây. Bỏ số đo chỉ bỏ bản chờ trên máy này, không xóa dữ liệu gốc Firebase. Chọn Để sau nếu chưa muốn xử lý. Chỉ báo đồng bộ khi hệ thống đã xác nhận.';
 }else if(/wifi|firebase|ket noi|nhan so do/.test(q)&&/chua|khong|kiem tra|lam sao|sao|gui|thanh cong/.test(q)){
  answer='WiFi kết nối được chỉ là máy đã vào mạng, chưa chắc Firebase nhận được số đo. Hãy đo một lần rồi xem OLED báo đã gửi; trên Serial, HTTP 200 kèm name là Firebase đã nhận bản ghi POST. App cần đúng mã thiết bị của vườn và số đo còn mới. “Chưa nhận số đo mới” không khẳng định máy mất WiFi. Nếu Firebase có bản mới mà app chưa hiện, kiểm tra quyền đọc và tải lại app.';
 }else return null;
 return `${answer}\n\nNguồn: Luồng nhận và lưu số đo CDGuard.\n\n${reminder}`;
}
