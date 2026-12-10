export type AssistantModule = 'crs' | 'care';
const LEARNING_CONTEXT = 'CRS dùng công thức cố định từ thí nghiệm, chưa kiểm định độc lập; số đo cảm biến không tự đổi công thức. Chế độ Nghiên cứu có khung học thử nghiệm từ mẫu Cd phòng lab, không mặc định coi đã có mẫu mới hoặc đã kiểm định.';


/** Separate instructions and starter questions; no unsourced formulas or doses. */
export const ASSISTANT_MODULES = {
  crs: {
    title: 'Trợ lý CRS', shortTitle: 'CRS', color: 'emerald',
    description: 'CRS (Dự đoán độ linh động Cadimi) · Sa cấu · Lịch sử bón vôi',
    welcome: 'Bạn muốn xem pH, CRS hay hồ sơ sa cấu và vôi của vườn?',
    questions: ['CRS của cây này đang thế nào?', 'Tôi cần bổ sung dữ liệu gì?', 'Sa cấu ảnh hưởng thế nào?', 'Cần kiểm tra gì sau bón vôi?'],
    instructions: [LEARNING_CONTEXT,'Chuyên trách CRS, pH phục vụ CRS, sa cấu và lịch sử bón vôi của phạm vi đang chọn (toàn vườn hoặc một cây).','Sa cấu nhập một lần và cố định cho cả vườn; vôi cũng dùng chung từ hồ sơ vườn. Tuyệt đối không hỏi người dùng nhập/cập nhật sa cấu, ngày, loại hoặc lượng vôi riêng trong từng cây. Nếu thiếu, chỉ hướng dẫn mở hồ sơ vườn. Không dùng giá trị riêng của cây cũ để ghi đè hồ sơ vườn.', 'Câu hỏi về tưới, EC, độ ẩm, nhiệt độ, N/P/K hoặc chăm sóc theo giai đoạn: hướng dẫn mở Trợ lý chăm sóc vườn. Không diễn giải thay mảng chăm sóc.'],
    lessons: [
      ['Đúng cây, đúng hồ sơ', 'Tên vườn và cây luôn hiện trên khung chat. Muốn hỏi cây khác, đổi cây trước.'],
      ['Hỏi về CRS', 'Chọn câu gợi ý hoặc nhập câu hỏi về CRS, sa cấu và việc bón vôi. Mở Quản lý CRS để tính nghiên cứu từ pH, tách khỏi điểm lịch sử cũ.'],
      ['Gõ hoặc nói', 'Bấm micro để nhập bằng giọng nói. Kiểm tra chữ rồi bấm mũi tên gửi; micro không tự gửi.'],
      ['Đọc và hỏi tiếp', 'Bấm loa để nghe. Lịch sử chỉ thuộc mảng CRS của cây này; không nhập chung với chăm sóc vườn.'],
    ],
  },
  care: {
    title: 'Trợ lý chăm sóc vườn', shortTitle: 'Chăm sóc vườn', color: 'sky',
    description: 'Tưới · Thoát nước · Sâu bệnh · Dinh dưỡng',
    welcome: 'Bạn muốn kiểm tra nước tưới, dấu hiệu sâu bệnh hay việc chăm sóc của cây này?',
    questions: ['Cây này hôm nay cần kiểm tra gì?', 'Hôm nay có nên tưới không?', 'Cây vàng lá, cần kiểm tra gì?', 'Cần chăm sóc gì theo giai đoạn?', 'Giải thích số đo gần nhất', 'N/P/K này có ý nghĩa gì?'],
    instructions: [LEARNING_CONTEXT,'Chuyên trách tưới, thoát nước, nhận biết dấu hiệu sâu bệnh, dinh dưỡng, số đo và nhật ký của phạm vi đang chọn; chỉ diễn giải tài liệu đã truy xuất, không chẩn đoán chắc chắn hoặc kê phác đồ.', 'Câu hỏi về CRS, cadimi, sa cấu hoặc liều vôi: hướng dẫn mở Trợ lý CRS. Không suy luận điểm CRS từ dữ liệu chăm sóc.'],
    lessons: [
      ['Chọn cây cần chăm sóc', 'Khung chat chỉ đọc số đo và nhật ký của đúng cây trong vườn đang mở.'],
      ['Hỏi từ số đo đã có', 'Chọn câu gợi ý để hỏi về pH, EC, ẩm, nhiệt, N/P/K và cảnh báo. N/P/K cảm biến chỉ là ước lượng, tham khảo.'],
      ['Gõ hoặc nói', 'Nhập câu hỏi hoặc bấm micro. Bạn xem lại chữ trước khi gửi; bấm loa để nghe trả lời.'],
      ['Hội thoại riêng', 'Lịch sử chăm sóc tách khỏi CRS. Không tự tính liều phân, thuốc hoặc đặt ngưỡng khi chưa có căn cứ.'],
    ],
  },
} as const;
