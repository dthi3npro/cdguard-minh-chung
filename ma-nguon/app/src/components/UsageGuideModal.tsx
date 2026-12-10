import { MeasurementVideoGuideButton } from './MeasurementVideoGuide';
import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, CircleHelp, Search, X, Play, Pause } from 'lucide-react';
import type { TabType } from './BottomNav';
import { GuidedTour } from './GuidedTour';
import { SpeakSummaryButton } from './SpeakSummaryButton';
import { TUTORIAL_STEPS } from '../tutorial/steps';

type GuideMode = 'menu' | 'tour';

const GUIDE_TOPICS = TUTORIAL_STEPS.map(step => ({
  ...step, description: step.text, steps: step.labels,
}));
type GuideTopic = (typeof GUIDE_TOPICS)[number];

interface UsageGuideModalProps {
  onReplayBasics?: () => void;
  initialMode: GuideMode;
  onClose: () => void;
  onNavigate: (tab: TabType) => void;
}

export const UsageGuideModal: React.FC<UsageGuideModalProps> = ({ initialMode, onClose, onNavigate, onReplayBasics }) => {
  const [mode, setMode] = useState<GuideMode>(initialMode);
  const [tourConfirmed, setTourConfirmed] = useState(false);
  const [stepIndex, setStepIndex] = useState(initialMode === 'tour' ? 0 : -1);
  const [isPlaying, setIsPlaying] = useState(initialMode === 'tour');
  const [query, setQuery] = useState('');
  const topics = useMemo(() => {
    const normalized = query.toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim();
    if (!normalized) return GUIDE_TOPICS;
    const tokens = normalized.split(/\s+/).filter(Boolean);
    return GUIDE_TOPICS.filter(topic => {
      const text = `${topic.title} ${topic.description} ${topic.steps.join(' ')}`.toLocaleLowerCase('vi').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
      return tokens.some(token => text.includes(token));
    });
  }, [query]);
  const selected = stepIndex >= 0 ? GUIDE_TOPICS[stepIndex] : null;

  const openTour = () => { setMode('tour'); setTourConfirmed(false); setStepIndex(0); setIsPlaying(true); };
  const selectTopic = (topic: GuideTopic) => { setMode('menu'); setStepIndex(GUIDE_TOPICS.indexOf(topic)); setIsPlaying(false); };

  if (mode === 'tour' && !tourConfirmed) return (
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
      <section role="dialog" aria-modal="true" aria-labelledby="tutorial-invitation-title" className="relative w-full max-w-sm rounded-3xl border border-emerald-100 bg-white p-6 shadow-2xl">
        <button type="button" onClick={onClose} className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-600" aria-label="Đóng lời mời tutorial"><X className="h-4 w-4" /></button>
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-800"><BookOpen className="h-7 w-7" /></div>
        <h2 id="tutorial-invitation-title" className="text-xl font-extrabold text-slate-900">Bạn muốn xem tutorial không?</h2>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">Mình sẽ hướng dẫn từng bước trên màn hình CDGuard, với mũi tên và khung khoanh đúng chức năng cần dùng.</p>
        <button type="button" autoFocus onClick={() => setTourConfirmed(true)} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 py-3 text-sm font-extrabold text-white"><Play className="h-4 w-4" />Xem hướng dẫn</button>
        <button type="button" onClick={onClose} className="mt-2 w-full rounded-xl bg-slate-100 px-4 py-3 text-sm font-bold text-slate-600">Để sau</button>
        <p className="mt-4 text-center text-xs leading-relaxed text-slate-500">Bạn có thể mở lại từ nút trợ lý nổi hoặc Tiện ích → Cài đặt.</p>
      </section>
    </div>
  );
  if (mode === 'tour') return <GuidedTour steps={GUIDE_TOPICS} onNavigate={onNavigate} onClose={onClose} onShowTopics={() => { setTourConfirmed(false); setMode('menu'); setStepIndex(-1); }} />;

  return (
    <div className="fixed inset-0 z-[90] bg-slate-950/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="usage-guide-title" className="w-full max-w-lg max-h-[88dvh] overflow-hidden rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl border border-emerald-100 flex flex-col">
        <style>{`@keyframes cdguard-guide-step-in{from{opacity:0;transform:translateX(22px) scale(.985)}to{opacity:1;transform:translateX(0) scale(1)}}.cdguard-guide-step-in{animation:cdguard-guide-step-in .55s cubic-bezier(.2,.75,.25,1) both}`}</style>
        <header className="flex items-center gap-3 p-4 border-b border-slate-100 shrink-0">
          {selected && <button type="button" onClick={() => setStepIndex(-1)} className="w-9 h-9 rounded-xl bg-slate-100 flex items-center justify-center text-slate-700" aria-label="Quay lại danh sách"><ArrowLeft className="w-4 h-4" /></button>}
          <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center"><BookOpen className="w-5 h-5" /></div>
          <div className="flex-1 min-w-0"><h2 id="usage-guide-title" className="font-extrabold text-slate-900">Trợ lý hướng dẫn CDGuard</h2><p className="text-xs text-slate-500">{mode === 'tour' ? `Hướng dẫn nhanh · Bước ${Math.max(stepIndex, 0) + 1}/${GUIDE_TOPICS.length}` : 'Bạn muốn xem lại hướng dẫn nào?'}</p></div>
          <button type="button" onClick={onClose} className="w-9 h-9 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center" aria-label="Đóng hướng dẫn"><X className="w-4 h-4" /></button>
        </header>

        {selected ? (
          <div key={selected.title} className="p-5 overflow-y-auto cdguard-guide-step-in" aria-live="polite">
            <div className="mb-4"><p className="text-xs font-bold uppercase tracking-wide text-emerald-800">{mode === 'tour' ? 'Hướng dẫn từng bước' : 'Hướng dẫn chức năng'}</p><h3 className="mt-1 text-xl font-extrabold text-slate-900">{selected.title}</h3><p className="mt-2 text-sm leading-relaxed text-slate-600">{selected.description}</p></div>
            {mode === 'tour' && <div className="mb-4"><div className="h-1.5 overflow-hidden rounded-full bg-emerald-100"><div className="h-full rounded-full bg-emerald-600 transition-[width] duration-700" style={{ width: `${((stepIndex + 1) / GUIDE_TOPICS.length) * 100}%` }} /></div><div className="mt-2 flex items-center justify-between"><span className="text-[11px] text-slate-500">{isPlaying ? 'Đang phát · tự chuyển sau 5 giây' : 'Đã tạm dừng'}</span><button type="button" onClick={() => setIsPlaying(value => !value)} className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800">{isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}{isPlaying ? 'Tạm dừng' : 'Phát tiếp'}</button></div></div>}
            <div className="mb-4"><SpeakSummaryButton scope={`usage-guide:${selected.title}`} text={[selected.title, selected.description, ...selected.steps].join('. ')} label="Nghe hướng dẫn" /></div>
            {selected.id === 'measure' && <div className="mb-4"><MeasurementVideoGuideButton /></div>}
            <ol className="space-y-3">{selected.steps.map((step, index) => <li key={step} className="flex gap-3 rounded-xl bg-emerald-50/70 p-3 text-sm leading-relaxed text-slate-700"><span className="w-6 h-6 shrink-0 rounded-full bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center">{index + 1}</span><span>{step}</span></li>)}</ol>
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => { onNavigate(selected.tab); onClose(); }} className="flex-1 rounded-xl bg-emerald-800 text-white font-extrabold text-sm px-4 py-3 flex items-center justify-center gap-2">Mở {selected.title}<ArrowRight className="w-4 h-4" /></button>
              {mode === 'tour' && stepIndex > 0 && <button type="button" onClick={() => { setIsPlaying(false); setStepIndex(index => index - 1); }} className="rounded-xl border border-emerald-200 text-emerald-900 font-bold text-sm px-3 py-3">Trước</button>}
              {mode === 'tour' && stepIndex < GUIDE_TOPICS.length - 1 && <button type="button" onClick={() => { setIsPlaying(false); setStepIndex(index => index + 1); }} className="rounded-xl border border-emerald-200 text-emerald-900 font-bold text-sm px-4 py-3">Tiếp</button>}
              {mode === 'tour' && stepIndex === GUIDE_TOPICS.length - 1 && <button type="button" onClick={onClose} className="rounded-xl border border-emerald-200 text-emerald-900 font-bold text-sm px-4 py-3">Hoàn tất</button>}
            </div>
          </div>
        ) : (
          <div className="p-4 overflow-y-auto">
            {onReplayBasics && <button type="button" onClick={onReplayBasics} className="mb-4 min-h-12 w-full rounded-xl bg-emerald-800 px-4 py-3 font-bold text-white">Xem lại 6 bước làm quen với app</button>}
            {mode === 'menu' && <div className="mb-4 rounded-2xl bg-emerald-50 p-4"><div className="flex gap-3"><CircleHelp className="w-5 h-5 text-emerald-800 shrink-0 mt-0.5" /><div><h3 className="font-extrabold text-slate-900">Bạn cần giúp phần nào?</h3><p className="mt-1 text-sm text-slate-600">Chọn một chức năng để xem lại từng bước, hoặc xem lại tour bắt đầu.</p></div></div><button type="button" onClick={openTour} className="mt-3 w-full rounded-xl bg-emerald-800 px-4 py-3 text-sm font-extrabold text-white">Xem lại hướng dẫn từ đầu</button></div>}
            {mode === 'tour' && <div className="mb-4 rounded-2xl bg-emerald-50 p-4"><h3 className="font-extrabold text-slate-900">Chào mừng bạn đến với CDGuard</h3><p className="mt-1 text-sm text-slate-600">Mình sẽ chỉ các mục chính. Bạn có thể bỏ qua, hoặc chọn mở màn hình ngay trong từng hướng dẫn.</p><button type="button" onClick={() => setStepIndex(0)} className="mt-3 w-full rounded-xl bg-emerald-800 px-4 py-3 text-sm font-extrabold text-white">Bắt đầu tutorial</button></div>}
            <div className="mb-4"><MeasurementVideoGuideButton /></div>
            <label className="relative block mb-3"><Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Tìm chức năng muốn xem lại..." className="w-full rounded-xl border border-slate-300 py-3 pl-10 pr-3 text-sm outline-none focus:border-emerald-700" /></label>
            <div className="space-y-2">{topics.map(topic => <button key={topic.title} type="button" onClick={() => selectTopic(topic)} className="w-full rounded-xl border border-slate-200 p-3 text-left hover:border-emerald-400"><span className="block text-sm font-bold text-slate-900">{topic.title}</span><span className="mt-1 block text-xs leading-relaxed text-slate-500">{topic.description}</span></button>)}{topics.length === 0 && <p className="p-3 text-sm text-slate-500">Chưa tìm thấy hướng dẫn phù hợp. Thử tìm “vườn”, “đo”, “lịch sử” hoặc “trợ lý”.</p>}</div>
            {mode === 'tour' && <button type="button" onClick={onClose} className="mt-4 w-full rounded-xl py-2 text-xs font-bold text-slate-500">Để sau</button>}
          </div>
        )}
      </section>
    </div>
  );
};
