/** Curated action templates. Transferable soil principles, not durian dose trials. */
export const REMEDIATION_VERSION='tree-soil-actions-20261113';
export {default as KNOWLEDGE_PROTOCOLS} from './knowledgeBase/protocols_kb.json';
export {default as KNOWLEDGE_PROTOCOL_SCHEMA} from './knowledgeBase/protocols_schema.json';
export const REMEDIATION_SOURCES=[
 {title:'NSW DPI · Managing cadmium in vegetables',url:'https://archive.dpi.nsw.gov.au/content/agriculture/horticulture/cadmium',scope:'Nguyên tắc quản lý Cd trong đất; không chuyển ngưỡng pH CaCl₂ hay liều của rau sang sầu riêng.'},
 {title:'NC State Extension · Cadmium in the Garden',url:'https://gardening.ces.ncsu.edu/soils/soil-contaminants/cadmium-in-the-garden/',scope:'Vật tư hữu cơ sạch và kiểm soát nguồn Cd; chưa chứng minh hiệu quả trên cây này.'},
];
export const REMEDIATION_PROTOCOLS={
 limeNever:{title:'Cải tạo độ chua: chuẩn bị bón vôi đúng nhu cầu',steps:[
  'Giữ lại số đo trước xử lý. Xác định nhu cầu vôi từ phân tích đất và loại vật liệu trước khi chọn lượng.',
  'Khi đã có lượng được xác định, chia lượng đó theo khu vực dưới tán cần xử lý, rải đều; tránh đổ thành đống sát cổ rễ. Thực hiện theo hướng dẫn của vật liệu và quy trình canh tác phù hợp.',
  'Ghi loại, lượng, ngày và vùng đã rải trong nhật ký; cập nhật lịch sử vôi ở hồ sơ vườn để tránh bón chồng.',
 ]},
 limeApplied:{title:'Đã bón vôi: kiểm tra đáp ứng trước khi bón tiếp',steps:[
  'Khoan bón lặp. Kiểm tra vùng đã rải: nếu vôi dồn thành đống, ghi vị trí và đối chiếu cách bón trên nhãn; không tự tăng lượng để kéo CRS xuống.',
  'Chọn lần đo trước ngày bón và đo lại đúng vị trí sau xử lý theo lịch của quy trình đang áp dụng. Ghi rõ nếu thiếu số đo trước bón.',
  'Đối chiếu pH, điều kiện ẩm và lượng đã dùng. Chỉ quyết định lần bón tiếp sau khi đánh giá nhu cầu vôi còn lại.',
 ]},
 limeUnknown:{title:'Chốt lịch sử vôi trước khi xử lý đất chua',steps:[
  'Kiểm tra sổ bón và bao bì, hỏi người trực tiếp chăm vườn: đã bón loại gì, ngày nào, lượng bao nhiêu, vùng nào.',
  'Ghi thông tin xác nhận được ở hồ sơ vườn; giữ chưa rõ ở mục không xác nhận được. Không cộng thêm một lượt vôi khi chưa rõ lần trước.',
  'Trong lúc xác minh, rà vật tư đầu vào và đường thoát nước của cây; giữ số đo hiện tại làm mốc.',
 ]},
 inputs:{title:'Giảm nguồn Cd đưa thêm vào vùng rễ',steps:[
  'Chụp nhãn và ghi lô phân lân, phân hữu cơ đang dùng cho cây. Hỏi nhà cung cấp thông tin kiểm soát Cd của sản phẩm.',
  'Không dùng tiếp vật tư không xác định được nguồn gốc ở vùng đang rà soát. Chọn sản phẩm có thông tin chất lượng, điều chỉnh phân theo phân tích đất thay vì bón tăng để chữa CRS.',
  'Ghi nguồn nước tưới; nếu nghi nguồn ô nhiễm hoặc mặn, lấy mẫu nước theo chỉ dẫn của nơi phân tích trước khi chọn nguồn thay thế.',
 ]},
 organic:{title:'Cải thiện đất bằng hữu cơ có nguồn gốc sạch',steps:[
  'Kiểm tra khả năng thoát nước và vật liệu hữu cơ hiện có. Nếu gốc đọng nước, làm thoát nước trước.',
  'Chọn vật liệu đã hoai, có thông tin nguồn gốc và kiểm soát chất lượng; không dùng bùn thải hay phân tươi không rõ nguồn để xử lý Cd.',
  'Chỉ bổ sung theo quy trình phù hợp giai đoạn cây và lịch vôi đang dùng; ghi loại, lượng thực tế và ngày. Chưa tự chọn lượng khi thiếu dữ kiện đất.',
 ]},
} as const;
