import React from 'react';
import { GuidedTour, type TourStep } from './GuidedTour';

export const CHAT_TUTORIAL_KEY = 'cdguard-chat-tutorial-v1';
export const CHAT_EXAMPLE_QUESTION = 'Hôm nay tôi nên kiểm tra gì trong vườn?';
export const CHAT_EXAMPLE_ANSWER = 'Đây là câu trả lời minh họa.\n\nMình sẽ xem số đo và thời điểm đo của vườn bạn chọn. Nếu thiếu dữ liệu, mình sẽ hỏi thêm.\n\nBạn có thể hỏi tiếp: “Vì sao cần đo lại?”';

const CHAT_STEPS: TourStep[] = [
  { tab: 'ai_assistant', target: 'chat-scope', title: 'Chọn vườn hoặc cây đang hỏi', text: 'Trợ lý theo vườn trên thanh đầu trang. Ở đây bạn chọn toàn vườn hoặc một cây cụ thể để hỏi đúng dữ liệu.' },
  { tab: 'ai_assistant', target: 'chat-question', title: 'Nhập câu hỏi bằng lời của bạn', text: 'Ví dụ: “Hôm nay tôi nên kiểm tra gì trong vườn?”. Bạn cũng có thể nhập bằng nút micro rồi xem lại chữ trước khi gửi.' },
  { tab: 'ai_assistant', target: 'chat-send', title: 'Gửi và chờ câu trả lời', text: 'Chạm nút mũi tên để gửi. Trợ lý hiện trạng thái đang xử lý, sau đó gõ câu trả lời dần ra màn hình.' },
  { tab: 'ai_assistant', target: 'chat-example-answer', title: 'Đọc và hỏi tiếp', text: 'Câu trả lời này chỉ minh họa cách dùng, không phải phân tích vườn. Khi chat thật, bạn có thể hỏi thêm, mở nguồn đối chiếu hoặc lưu gợi ý thành việc cần làm.' },
  { tab: 'ai_assistant', target: 'chat-compare', title: 'So sánh khi cần nhiều vườn', text: 'Bấm So sánh, chọn từ hai vườn trở lên rồi gửi câu hỏi. Mỗi vườn được đối chiếu bằng số đo và thời điểm riêng.' },
  { tab: 'ai_assistant', target: 'chat-new', title: 'Bắt đầu lại từ đầu', text: 'Nút Bắt đầu mới cho bạn xóa cuộc trò chuyện hiện tại hoặc cất vào hồ sơ trước. Khi đóng hướng dẫn, tin nhắn minh họa tự biến mất để bạn bắt đầu hỏi.' },
];
const stayInChat = () => {};

export function ChatTutorial({ onClose, onStepChange }: { onClose: () => void; onStepChange: (index: number) => void }) {
  return <GuidedTour steps={CHAT_STEPS} label="Hướng dẫn chat" finishLabel="Bắt đầu hỏi" onNavigate={stayInChat} onClose={onClose} onStepChange={onStepChange} />;
}
