import React, { useState } from 'react';
import { CircleHelp } from 'lucide-react';
import { GuidedTour, type TourStep } from './GuidedTour';
const stay = () => {};
const STEPS: TourStep[] = [
  {tab:'gardens',target:'measurement-tree',title:'Chọn đúng cây',text:'Vườn đã được chọn. Chọn cây cần đo trong danh sách; chưa có cây thì quay lại Vườn để thêm hồ sơ cây.'},
  {tab:'gardens',target:'measurement-corner',title:'Chọn góc quanh tán',text:'Chọn góc 1–4. Nhãn Đã lưu cho biết góc đã có số đo hôm nay; không tự chuyển số đo sang cây khác.'},
  {tab:'gardens',target:'measurement-context',title:'Bối cảnh là tùy chọn',text:'Có thể chọn sát mương, giữa liếp… hoặc bỏ qua. Không chọn vẫn đo được.'},
  {tab:'gardens',target:'measurement-start',title:'Bắt đầu trên app, rồi đo trên máy',text:'Bấm bắt đầu/gửi cây để mở phiên cho cây và góc đã chọn. Sau đó thao tác trên máy đo. Hướng dẫn này không bấm nút hoặc tạo số đo thay bạn.'},
  {tab:'gardens',target:'measurement-receive',title:'Nhận bản đo Firebase',text:'Sau khi máy gửi số đo, bấm Lấy số đo từ máy. Kiểm tra cây, góc và thời gian đo gốc. Chưa nhận được dữ liệu thì không tự điền số.'},
  {tab:'gardens',target:'measurement-help',title:'Kiểm tra rồi lưu từng điểm',text:'Có bản đo thật mới hiện phần kiểm tra và lưu. Lưu xong, lau kim rồi đổi góc. Đo rảnh tay tự nhận/lưu và dừng khi có mẫu cần kiểm tra.'},
];
export function MeasurementHelp({hasTree,prepared,hasReading,locked=false}:{hasTree:boolean;prepared:boolean;hasReading:boolean;locked?:boolean}) {
  const [open,setOpen]=useState(false);
  const hint=hasReading?'Kiểm tra cây · góc · giờ đo, rồi xác nhận lưu.':prepared?'Đo trên máy → chờ máy gửi Firebase → lấy số đo.':hasTree?'Chọn góc → bắt đầu phiên → bấm đo trên máy.':'Chọn cây cần đo trước. Bối cảnh có thể bỏ qua.';
  return <div data-guide="measurement-help" className="space-y-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-3"><p className="text-sm font-bold text-emerald-950">{hint}</p><button type="button" disabled={locked} onClick={()=>setOpen(true)} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-900 px-3 text-sm font-bold text-white disabled:opacity-40"><CircleHelp size={20}/>Hướng dẫn vẽ từng bước</button>{open&&<GuidedTour steps={STEPS} initialPlaying={false} zIndex={140} scopeSelector="[data-measurement-screen]" label="Cách đo đất" onNavigate={stay} onClose={()=>setOpen(false)}/>}</div>;
}
