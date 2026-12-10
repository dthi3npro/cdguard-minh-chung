import React, { useMemo, useState } from 'react';
import { ArrowLeft, BookOpen, ChevronRight, CircleHelp, Search, Sparkles } from 'lucide-react';
import type { TabType } from '../components/BottomNav';

interface HelpTopic {
  title: string;
  keywords: string;
  answer: string;
  steps: string[];
  tab: TabType;
  destination: string;
}

const TOPICS: HelpTopic[] = [
  {
    title: 'Bắt đầu sử dụng CDGuard',
    keywords: 'bắt đầu mới lần đầu hướng dẫn sử dụng làm gì đầu tiên',
    answer: 'Bắt đầu bằng cách chọn hoặc tạo vườn, sau đó xem Tổng quan để hiểu tình trạng dữ liệu đang có. Các kết quả phụ thuộc vào dữ liệu đã nhập hoặc số đo đã lưu.',
    steps: ['Mở Vườn để chọn hoặc tạo vườn.', 'Vào Tổng quan để xem chỉ số và cảnh báo hiện có.', 'Chọn Lịch sử đo để xem các lần đo đã lưu.'],
    tab: 'overview', destination: 'Tổng quan'
  },
  {
    title: 'Quản lý vườn và chọn cây',
    keywords: 'vườn cây gốc thêm sửa xóa chọn cây quản lý',
    answer: 'Mục Vườn hiển thị cây của vườn đang chọn. Muốn chuyển vườn, chọn Đổi vườn trong mục Vườn. Mỗi trợ lý chỉ đọc cây đang chọn trong mảng tương ứng.',
    steps: ['Mở Vườn.', 'Chọn vườn cần làm việc hoặc thêm vườn mới.', 'Chọn cây trong danh sách khi cần thao tác cho cây đó.'],
    tab: 'gardens', destination: 'Vườn'
  },
  {
    title: 'Xem số đo và lịch sử',
    keywords: 'lịch sử đo biểu đồ xu hướng số liệu dữ liệu xem lại',
    answer: 'Lịch sử đo hiển thị các dữ liệu đã được ghi nhận để theo dõi thay đổi theo thời gian. Nếu chưa có số đo, màn hình sẽ chưa có dữ liệu lịch sử tương ứng.',
    steps: ['Mở Lịch sử đo.', 'Chọn vườn muốn xem.', 'Đối chiếu các lần đo đã lưu theo thời gian.'],
    tab: 'trends', destination: 'Lịch sử đo'
  },
  {
    title: 'Hỏi đúng trợ lý CRS hoặc chăm sóc',
    keywords: 'trợ lý ai hỏi crs chăm sóc hướng dẫn chat micro',
    answer: 'Chọn trợ lý CRS cho CRS (Dự đoán độ linh động Cadimi), sa cấu và vôi; chọn trợ lý chăm sóc cho số đo và nhật ký. Mỗi mảng có lịch sử riêng của đúng cây đang chọn.',
    steps: ['Mở Trợ lý và chọn mảng cần hỏi.', 'Chọn cây, nhập câu hỏi hoặc dùng micro rồi bấm Gửi.', 'Mở biểu tượng sách để xem lại cách dùng.'],
    tab: 'ai_assistant', destination: 'Hỏi Trợ Lý AI'
  },
  {
    title: 'Xem hướng xử lý đất',
    keywords: 'xử lý đất biện pháp cải tạo khắc phục ec ph hướng dẫn',
    answer: 'Mục Xử lý đất tổng hợp hướng dẫn tham khảo. Hãy đối chiếu với số đo, loại cây và tình trạng thực tế; ứng dụng không thay thế chẩn đoán tại vườn.',
    steps: ['Mở Xử lý đất.', 'Chọn nội dung gần với vấn đề cần tìm.', 'Đối chiếu hướng dẫn với dữ liệu và điều kiện thực tế của vườn.'],
    tab: 'remediation', destination: 'Xử lý đất'
  },
  {
    title: 'Tìm tiện ích, tra cứu cây hoặc ảnh lá',
    keywords: 'tiện ích ảnh lá bệnh cây tra cứu kiến thức báo cáo bản đồ',
    answer: 'Các công cụ tra cứu và tiện ích mở rộng nằm trong mục Tiện ích. Kết quả nhận dạng ảnh, nếu được cung cấp, chỉ nên xem là gợi ý để kiểm tra thêm.',
    steps: ['Mở Tiện ích.', 'Chọn công cụ cần dùng như tra cứu, ảnh lá hoặc báo cáo.', 'Làm theo hướng dẫn hiển thị trong công cụ đó.'],
    tab: 'extensions', destination: 'Tiện ích'
  },
  {
    title: 'Đo bằng thiết bị phần cứng',
    keywords: 'đo thiết bị phần cứng máy đo esp32 realtime cảm biến hiện trường',
    answer: 'Đo hiện trường cần thiết bị đã cấu hình và kết nối với hệ thống. Chọn đúng vườn/cây trước khi lấy số đo; dữ liệu mô phỏng hoặc dữ liệu cũ không phải phép đo trực tiếp mới.',
    steps: ['Chọn đúng vườn và cây.', 'Mở Đo và lưu dữ liệu, gửi cây cho máy rồi bấm đo trên phần cứng.', 'Nhận số đo, kiểm tra kết quả rồi bấm Lưu dữ liệu lên Firebase.'],
    tab: 'overview', destination: 'Tổng quan'
  }
];

const normalize = (value: string) => value.toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');

interface AppHelpTabProps {
  onBack: () => void;
  onNavigateToTab: (tab: TabType) => void;
}

export const AppHelpTab: React.FC<AppHelpTabProps> = ({ onBack, onNavigateToTab }) => {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<HelpTopic | null>(null);
  const matches = useMemo(() => {
    const normalized = normalize(query.trim());
    if (!normalized) return TOPICS;
    const terms = normalized.split(/\s+/).filter(Boolean);
    return TOPICS.map(topic => {
      const haystack = normalize(`${topic.title} ${topic.keywords} ${topic.answer}`);
      const score = terms.reduce((sum, term) => sum + (haystack.includes(term) ? 1 : 0), 0);
      return { topic, score };
    }).filter(item => item.score > 0).sort((a, b) => b.score - a.score).map(item => item.topic);
  }, [query]);

  return (
    <section className="flex flex-col h-full min-h-0 bg-white rounded-2xl border border-slate-200 shadow-md overflow-hidden">
      <header className="flex items-center gap-3 p-3 border-b border-slate-200 shrink-0">
        <button onClick={onBack} className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center" aria-label="Quay lại trợ lý nông nghiệp">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center"><BookOpen className="w-5 h-5" /></div>
        <div className="min-w-0">
          <h2 className="font-extrabold text-slate-900">Trợ lý hướng dẫn CDGuard</h2>
          <p className="text-xs text-slate-500">Tìm cách dùng và mở đúng chức năng</p>
        </div>
      </header>

      <div className="p-4 border-b border-slate-100 shrink-0">
        <div className="flex items-start gap-2 text-sm text-slate-700 mb-3">
          <Sparkles className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
          <p>Chưa biết bắt đầu từ đâu? Hãy nhập tên chức năng hoặc điều bạn muốn làm.</p>
        </div>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input value={query} onChange={event => { setQuery(event.target.value); setSelected(null); }} placeholder="Ví dụ: trợ lý CRS, chăm sóc cây, lịch sử đo..." className="w-full pl-10 pr-3 py-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-600 text-sm" />
        </div>
        <div className="flex gap-2 overflow-x-auto mt-3 pb-1">
          {['Bắt đầu từ đâu?', 'Cách chọn vườn', 'Hai trợ lý'].map(prompt => (
            <button key={prompt} onClick={() => { setQuery(prompt); setSelected(null); }} className="shrink-0 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900">{prompt}</button>
          ))}
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
        {selected ? (
          <article className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
            <button onClick={() => setSelected(null)} className="text-xs font-bold text-emerald-800 mb-3">← Kết quả tìm kiếm</button>
            <h3 className="text-base font-extrabold text-slate-900">{selected.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">{selected.answer}</p>
            <ol className="mt-3 space-y-2">
              {selected.steps.map((step, index) => <li key={step} className="flex gap-2 text-sm text-slate-700"><span className="w-5 h-5 rounded-full bg-emerald-700 text-white text-xs font-bold flex items-center justify-center shrink-0">{index + 1}</span>{step}</li>)}
            </ol>
            <button onClick={() => onNavigateToTab(selected.tab)} className="mt-4 w-full flex items-center justify-between rounded-xl bg-emerald-800 px-4 py-3 text-sm font-extrabold text-white">
              <span>Mở {selected.destination}</span><ChevronRight className="w-4 h-4" />
            </button>
          </article>
        ) : matches.length ? (
          <>
            <p className="px-1 text-[11px] font-extrabold uppercase tracking-wide text-slate-500">{query ? `${matches.length} hướng dẫn phù hợp` : 'Chọn điều bạn muốn làm'}</p>
            {matches.map(topic => <button key={topic.title} onClick={() => setSelected(topic)} className="w-full flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left hover:border-emerald-400">
              <CircleHelp className="w-5 h-5 text-emerald-700 shrink-0" />
              <span className="flex-1"><span className="block text-sm font-bold text-slate-900">{topic.title}</span><span className="block mt-1 text-xs text-slate-500 line-clamp-2">{topic.answer}</span></span>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>)}
          </>
        ) : <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">Chưa tìm thấy hướng dẫn phù hợp. Thử từ khóa như “vườn”, “lịch sử đo”, “chăm sóc” hoặc “thiết bị”.</div>}
      </div>
    </section>
  );
};
