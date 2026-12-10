import { Trees, Sprout, Radio, Save, ShieldCheck, MessageCircle } from 'lucide-react';
import type { TabType } from '../components/BottomNav';

export const TUTORIAL_STEPS = [
  { id: 'garden', tab: 'gardens', title: 'Tạo vườn và khai báo đất, vôi', target: 'change-garden', icon: Trees,
    text: 'Nhập tên và số cây để app tự xếp sơ đồ. Chọn sa cấu và ghi lịch sử vôi chung. Nếu đã bón, nhập kg/gốc, khoảng cách rải, ngày bón và có xới đất hay không. App tính mật độ vôi và chọn nhánh CRS khi đủ dữ kiện.',
    labels: ['Tên vườn và số cây', 'Sa cấu và lịch sử bón vôi'] },
  { id: 'tree', tab: 'gardens', title: 'Chọn cây và ghi kích thước', target: 'garden-grid', icon: Sprout,
    text: 'Chạm một cây trên sơ đồ. Màu ô phản ánh mức CRS khi đã có số đo. Ghi chiều cao, đường kính tán và giai đoạn sinh trưởng. Có thể dùng mẫu kích thước ước tính nếu chưa đo cây.',
    labels: ['Sơ đồ → Chọn cây', 'Chiều cao và đường kính tán'] },
  { id: 'measure', tab: 'overview', title: 'Chọn góc và cách đo', target: 'measure-soil', icon: Radio,
    text: 'Chọn Góc 1–4 quanh tán. Nhập pH đọc từ giấy thử hoặc máy pH cầm tay. Nếu dùng ESP32, chọn cây và góc trước khi đo, rồi đợi app nhận gói 7 chỉ số qua Firebase.',
    labels: ['Cây → Góc 1–4', 'Giấy pH, máy pH hoặc ESP32'] },
  { id: 'save', tab: 'overview', title: 'Kiểm tra và lưu số đo', target: 'measure-soil', icon: Save,
    text: 'Kiểm tra đúng cây, góc và giá trị. Với ESP32, kiểm tra thêm thời gian đo. Bấm Lưu số đo và chờ xác nhận trước khi sang góc tiếp theo. Để trống các chỉ số chưa đo.',
    labels: ['Kiểm tra → Lưu số đo', 'Lưu xong → Sang góc tiếp theo'] },
  { id: 'solutions', tab: 'overview', title: 'Xem CRS và việc cần làm', target: 'home-crs', icon: ShieldCheck,
    text: 'Mở CRS (Dự đoán độ linh động Cadimi) rồi vào Giải pháp. Nếu pH 5,5–6,5 và CRS dưới 25, xem việc duy trì. Nếu đất chua, làm theo lộ trình tham chiếu 0–3, 15–20 và 30–35 ngày khi phác đồ của cây có các mốc đó. Mở Bách khoa để đọc tài liệu. CRS không thay xét nghiệm cadimi.',
    labels: ['CRS → Giải pháp của cây', 'Checklist và Bách khoa'] },
  { id: 'chat', tab: 'ai_assistant', title: 'Hỏi trợ lý và kiểm tra ảnh lá', target: 'nav-ai_assistant', icon: MessageCircle,
    text: 'Chọn cây và góc trước khi hỏi Trợ lý CRS hoặc Trợ lý chăm sóc. Dùng micro hoặc câu hỏi gợi ý để hỏi về số đo, đất, vôi và tán cây đã lưu. Mở Cam AI để chụp hoặc tải ảnh lá và xem gợi ý sàng lọc.',
    labels: ['Trợ lý → Chọn cây và góc', 'Tiện ích → Cam AI'] },
] as const satisfies readonly { id: string; tab: TabType; title: string; target: string; icon: typeof Trees; text: string; labels: readonly string[] }[];
