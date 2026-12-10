import { createPortal } from 'react-dom';
import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Pause, Play, X } from 'lucide-react';
import type { TabType } from './BottomNav';
import { useMotionSettings } from '../services/motionSettings';

export interface TourStep { tab: TabType; target: string; title: string; text: string }
const TOUR_STEPS: TourStep[] = [
  { tab: 'gardens', target: 'change-garden', title: 'Đổi vườn đang làm việc', text: 'Trong mục Vườn, bấm Đổi vườn để mở danh sách. Các chỉ số và trợ lý sẽ theo vườn bạn chọn.' },
  { tab: 'overview', target: 'today-actions', title: 'Bắt đầu từ Hôm nay', text: 'Đo đất, chụp lá và hỏi trợ lý nằm ở đây. Việc cần làm được lấy từ số đo và nhật ký của vườn.' },
  { tab: 'gardens', target: 'nav-gardens', title: 'Quản lý vườn và cây', text: 'Mục Vườn mở sơ đồ và hồ sơ cây của vườn đang chọn. Đổi vườn có nút riêng trong trang này.' },
  { tab: 'overview', target: 'connection-status', title: 'Trạng thái kết nối', text: 'Nhãn này cho biết máy đã kết nối hay chưa. Để đo, chọn cây trên sơ đồ, mở Đo và lưu dữ liệu, đo trên máy rồi bấm Lưu dữ liệu lên Firebase.' },
  { tab: 'gardens', target: 'garden-grid', title: 'Chọn một cây', text: 'Chạm cây để xem hồ sơ, lịch sử đo, ảnh và việc cần làm. Để đo: gửi cây cho máy, nhận số đo rồi bấm Lưu.' },
  { tab: 'overview', target: 'home-crs', title: 'Mở mảng CRS', text: 'Chạm ô CRS (Dự đoán độ linh động Cadimi) để xem chỉ số, sa cấu và lịch sử vôi. Có trợ lý CRS riêng theo cây.' },
  { tab: 'overview', target: 'home-care', title: 'Mở mảng chăm sóc', text: 'Chạm ô này để xem pH, EC, ẩm, nhiệt, N/P/K, biểu đồ và trợ lý chăm sóc riêng.' },
  { tab: 'ai_assistant', target: 'nav-ai_assistant', title: 'Hai trợ lý riêng', text: 'Chọn Trợ lý CRS hoặc Trợ lý chăm sóc vườn. Có thể chat toàn vườn hoặc chọn một cây; lịch sử từng mảng và phạm vi được lưu riêng.' },
  { tab: 'extensions', target: 'nav-extensions', title: 'Mở các tiện ích', text: 'Bản đồ cây, bách khoa, ảnh lá, báo cáo và cài đặt nằm trong mục Tiện ích.' },
  { tab: 'extensions', target: 'tool-map', title: 'Xem bản đồ cây', text: 'Chọn Bản đồ cây để xem sơ đồ từng cây. Chạm vào cây trên sơ đồ để xem số liệu và vị trí đã ghi.' },
  { tab: 'extensions', target: 'tool-photo', title: 'Chụp ảnh lá', text: 'Mở Chụp ảnh để chọn ảnh lá. Xem kỹ phần nhận diện và đối chiếu triệu chứng trước khi áp dụng khuyến nghị.' },
  { tab: 'extensions', target: 'tool-report', title: 'Tạo báo cáo vườn', text: 'Báo cáo tổng hợp số đo đã lưu theo vườn, thể hiện kỳ đo và so sánh số liệu từng cây. Có thể in hoặc lưu PDF.' },
  { tab: 'extensions', target: 'tool-settings', title: 'Bật lại nút trợ lý nổi', text: 'Mở Cài đặt để bật/tắt nút nổi, tăng cỡ chữ hoặc xem lại tutorial. Dấu × cạnh nút nổi dùng để ẩn nhanh.' }
];

interface Bounds { left: number; top: number; width: number; height: number }
function tourSurface() {
  const shell = document.querySelector<HTMLElement>('.cdg-phone-shell');
  const box = shell?.getBoundingClientRect();
  return { left: box?.left ?? 0, top: box?.top ?? 0,
    width: box?.width ?? window.innerWidth, height: box?.height ?? window.innerHeight };
}
interface GuidedTourProps {
  onNavigate: (tab: TabType) => void; onClose: () => void; onFinish?: () => void; onShowTopics?: () => void;
  scopeSelector?: string; zIndex?: number; initialPlaying?: boolean;
  steps?: TourStep[]; label?: string; finishLabel?: string; onStepChange?: (index: number) => void;
}

export const GuidedTour: React.FC<GuidedTourProps> = ({ onNavigate, onClose, onFinish, onShowTopics, scopeSelector, zIndex = 95, initialPlaying = true, steps = TOUR_STEPS, label = 'CDGuard', finishLabel = 'Hoàn tất', onStepChange }) => {
  const motion = useMotionSettings();
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(initialPlaying);
  const [travelDirection, setTravelDirection] = useState<'next' | 'previous'>('next');
  const [target, setTarget] = useState<Bounds | null>(null);
  const [viewport, setViewport] = useState(() => { const { width, height } = tourSurface(); return { width, height }; });
  const [cardHeight, setCardHeight] = useState(260);
  const cardRef = useRef<HTMLDivElement>(null);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const id = useId().replace(/:/g, '');
  const step = steps[index];
  const goToStep = useCallback((next: number) => {
    const bounded = Math.max(0, Math.min(steps.length - 1, next));
    setTravelDirection(bounded >= index ? 'next' : 'previous');
    setIndex(bounded);
  }, [index, steps.length]);

  useLayoutEffect(() => {
    setTarget(null);
    onNavigate(step.tab);
    onStepChange?.(index);
  }, [step, index, onNavigate, onStepChange]);

  useEffect(() => {
    let frame = 0;
    let scrolledElement: HTMLElement | null = null;
    let observedElement: HTMLElement | null = null;
    const revealedDetails: HTMLDetailsElement[] = [];
    const schedule = () => { if (!frame) frame = window.requestAnimationFrame(() => { frame = 0; measure(); }); };
    const observer = new ResizeObserver(schedule);
    const mountObserver = new MutationObserver(schedule);
    const measure = () => {
      const surface = tourSurface();
      setViewport(previous => previous.width === surface.width && previous.height === surface.height ? previous : { width: surface.width, height: surface.height });
      const roots = scopeSelector ? [...document.querySelectorAll<HTMLElement>(scopeSelector)] : [document.body];
      const element = roots.flatMap(root => [...root.querySelectorAll<HTMLElement>(`[data-guide="${step.target}"]`)])
        .find(el => !el.closest('[hidden]') && el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0);
      if (!element) return;
      // Contextual help must reveal controls moved into optional sections.
      for (let parent = element.parentElement; parent; parent = parent.parentElement) {
        if (parent instanceof HTMLDetailsElement && !parent.open) { parent.open = true; revealedDetails.push(parent); }
      }
      mountObserver.disconnect();
      if (observedElement !== element) { if (observedElement) observer.unobserve(observedElement); observer.observe(element); observedElement = element; }
      const raw = element.getBoundingClientRect();
      const box = { left: raw.left - surface.left, right: raw.right - surface.left,
        top: raw.top - surface.top, bottom: raw.bottom - surface.top, width: raw.width, height: raw.height };
      if (box.width === 0 || box.height === 0) return;
      if (scrolledElement !== element && (box.top < 0 || box.bottom > surface.height)) {
        scrolledElement = element;
        element.scrollIntoView({ block: 'center', behavior: motion.level === 'light' || motion.reduced ? 'auto' : 'smooth' });
      }
      const left = Math.max(3, box.left - 5), top = Math.max(3, box.top - 5);
      const next = { left, top, width: Math.min(surface.width - 3, box.right + 5) - left, height: Math.min(surface.height - 3, box.bottom + 5) - top };
      setTarget(previous => previous && Object.keys(next).every(key => previous[key as keyof Bounds] === next[key as keyof Bounds]) ? previous : next);
    };
    // Wait for a lazy destination to mount; measure only when layout actually changes.
    mountObserver.observe(document.body, { childList: true, subtree: true });
    observer.observe(document.body);
    measure();
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, true);
    return () => { observer.disconnect(); mountObserver.disconnect(); cancelAnimationFrame(frame); window.removeEventListener('resize', schedule); window.removeEventListener('scroll', schedule, true); revealedDetails.reverse().forEach(details => { details.open = false; }); };
  }, [step, motion.level, motion.reduced, scopeSelector]);

  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    const observer = new ResizeObserver(() => setCardHeight(card.getBoundingClientRect().height));
    observer.observe(card);
    return () => observer.disconnect();
  }, [index]);

  useEffect(() => {
    if (!playing || !target) return;
    const timer = window.setTimeout(() => {
      if (index === steps.length - 1) setPlaying(false);
      else goToStep(index + 1);
    }, 7000);
    return () => clearTimeout(timer);
  }, [index, playing, Boolean(target), goToStep, steps.length]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowRight') { setPlaying(false); goToStep(index + 1); }
      if (event.key === 'ArrowLeft') { setPlaying(false); goToStep(index - 1); }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose, goToStep, index]);

  const handleTouchStart = (event: React.TouchEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('button, a, input, textarea, select')) { swipeStart.current = null; return; }
    const touch = event.touches[0];
    swipeStart.current = { x: touch.clientX, y: touch.clientY };
  };
  const handleTouchEnd = (event: React.TouchEvent<HTMLDivElement>) => {
    const start = swipeStart.current;
    swipeStart.current = null;
    if (!start) return;
    const touch = event.changedTouches[0];
    const deltaX = touch.clientX - start.x;
    const deltaY = touch.clientY - start.y;
    if (Math.abs(deltaX) < 58 || Math.abs(deltaX) < Math.abs(deltaY) * 1.25) return;
    setPlaying(false);
    goToStep(index + (deltaX < 0 ? 1 : -1));
  };

  const cardWidth = Math.min(360, viewport.width - 24);
  const cardLeft = (viewport.width - cardWidth) / 2;
  const below = target ? target.top + target.height / 2 < viewport.height / 2 : true;
  const cardTop = target
    ? Math.max(12, Math.min(viewport.height - cardHeight - 12, below ? target.top + target.height + 48 : target.top - cardHeight - 48))
    : Math.max(12, (viewport.height - cardHeight) / 2);
  const startX = cardLeft + cardWidth / 2;
  const startY = below ? cardTop : cardTop + cardHeight;
  const endX = target ? target.left + target.width / 2 : startX;
  const endY = target ? (below ? target.top + target.height + 3 : target.top - 3) : startY;

  return createPortal(<div className="fixed inset-0" style={{ zIndex }} role="dialog" aria-modal="true" aria-labelledby="tour-step-title" onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
    <style>{`@keyframes cdg-tour-ink{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}.cdg-tour-ink{stroke-dasharray:1;animation:cdg-tour-ink .7s ease-out both}@keyframes cdg-tour-enter{from{opacity:0;transform:translateY(16px) scale(.97);filter:blur(3px)}to{opacity:1;transform:translateY(0) scale(1);filter:blur(0)}}@keyframes cdg-tour-next{from{opacity:0;transform:translateX(36px) scale(.98)}to{opacity:1;transform:translateX(0) scale(1)}}@keyframes cdg-tour-previous{from{opacity:0;transform:translateX(-36px) scale(.98)}to{opacity:1;transform:translateX(0) scale(1)}}@keyframes cdg-tour-progress{from{transform:scaleX(0)}to{transform:scaleX(1)}}@keyframes cdg-tour-glow{0%,100%{box-shadow:0 0 0 4px rgba(250,204,21,.18),0 0 16px rgba(250,204,21,.22)}50%{box-shadow:0 0 0 9px rgba(250,204,21,.24),0 0 28px rgba(250,204,21,.5)}}@keyframes cdg-tour-tap{0%{transform:translate(-50%,-50%) scale(.55);opacity:.9}75%,100%{transform:translate(-50%,-50%) scale(2.7);opacity:0}}@keyframes cdg-tour-arrow{to{stroke-dashoffset:-1}}.cdg-tour-card{animation:cdg-tour-enter .48s cubic-bezier(.2,.8,.2,1) both}.cdg-tour-card-next{animation:cdg-tour-next .42s cubic-bezier(.2,.8,.2,1) both}.cdg-tour-card-previous{animation:cdg-tour-previous .42s cubic-bezier(.2,.8,.2,1) both}.cdg-tour-focus{animation:cdg-tour-glow 1.8s ease-in-out infinite}.cdg-tour-tap{animation:cdg-tour-tap 1.35s ease-out infinite}.cdg-tour-arrow{stroke-dasharray:.12 .06;animation:cdg-tour-arrow 1.2s linear infinite}.cdg-tour-progress{animation:cdg-tour-progress 7s linear both;transform-origin:left}@media(prefers-reduced-motion:reduce){.cdg-tour-card,.cdg-tour-focus,.cdg-tour-tap,.cdg-tour-arrow,.cdg-tour-ink,.cdg-tour-progress{animation:none!important;transition:none!important}}`}</style>
    <svg className="absolute inset-0 h-full w-full" aria-hidden="true">
      <defs><mask id={`${id}-mask`}><rect width="100%" height="100%" fill="white" />{target && <rect x={target.left} y={target.top} width={target.width} height={target.height} rx="12" fill="black" />}</mask><marker id={`${id}-arrow`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#facc15" /></marker></defs>
      <rect width="100%" height="100%" fill="rgba(2,12,9,.7)" mask={`url(#${id}-mask)`} />
      {target && <ellipse key={`${step.target}-ink`} className="cdg-tour-ink" pathLength="1" cx={target.left + target.width / 2} cy={target.top + target.height / 2} rx={target.width / 2 + 2} ry={target.height / 2 + 3} fill="none" stroke="#facc15" strokeWidth="3" strokeLinecap="round" transform={`rotate(-2 ${target.left + target.width / 2} ${target.top + target.height / 2})`} />}
      {target && <path className="cdg-tour-arrow" pathLength="1" d={`M ${startX} ${startY} Q ${startX} ${(startY + endY) / 2} ${endX} ${endY}`} fill="none" stroke="#facc15" strokeWidth="3" strokeLinecap="round" markerEnd={`url(#${id}-arrow)`} />}
    </svg>
    {target && <div className="absolute rounded-xl border-[3px] border-yellow-300 pointer-events-none cdg-tour-focus" style={{ left: target.left, top: target.top, width: target.width, height: target.height, transition: 'left .45s cubic-bezier(.2,.8,.2,1),top .45s cubic-bezier(.2,.8,.2,1),width .45s cubic-bezier(.2,.8,.2,1),height .45s cubic-bezier(.2,.8,.2,1)' }}><span className="cdg-tour-tap absolute left-1/2 top-1/2 h-7 w-7 rounded-full border-[3px] border-yellow-300 bg-yellow-100/50" /><span className="absolute left-1/2 top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-yellow-300 shadow-[0_0_0_3px_rgba(15,55,39,.65)]" /></div>}
    <div ref={cardRef} key={index} className={`absolute ${travelDirection === 'next' ? 'cdg-tour-card-next' : 'cdg-tour-card-previous'} rounded-2xl border border-emerald-100 bg-white p-4 shadow-2xl`} style={{ left: cardLeft, top: cardTop, width: cardWidth, maxHeight: viewport.height - 24, overflowY: 'auto' }}>
      <div className="flex items-center justify-between gap-2"><span className="text-xs font-extrabold text-emerald-700">{label} · Bước {index + 1}/{steps.length}</span><button onClick={onClose} className="h-8 w-8 rounded-full bg-slate-100 flex items-center justify-center" aria-label="Đóng tutorial"><X className="h-4 w-4" /></button></div>
      <h2 id="tour-step-title" className="mt-1 font-extrabold text-lg text-slate-900">{step.title}</h2>
      <p className="mt-2 text-sm leading-relaxed text-slate-600">{step.text}</p>
      {!target && <p className="mt-2 text-xs text-amber-700">Đang tìm vị trí trên màn hình…</p>}
      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-emerald-100"><div key={`${index}-${playing}`} className={playing && target ? 'h-full bg-emerald-600 cdg-tour-progress' : 'h-full bg-emerald-600'} style={{ width: '100%', animationPlayState: playing ? 'running' : 'paused' }} /></div>
      <div className="mt-3 flex items-center justify-between gap-2">
        <button onClick={() => { setPlaying(false); goToStep(index - 1); }} disabled={index === 0} className="p-2 rounded-lg bg-slate-100 disabled:opacity-30" aria-label="Bước trước"><ArrowLeft className="h-4 w-4" /></button>
        <button onClick={() => setPlaying(value => !value)} className="flex items-center gap-1.5 text-xs font-bold text-emerald-800">{playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}{playing ? 'Tạm dừng' : 'Phát tiếp'}</button>
        <button onClick={() => { if (index === steps.length - 1) (onFinish ?? onClose)(); else { setPlaying(false); goToStep(index + 1); } }} className="flex items-center gap-1 rounded-lg bg-emerald-800 px-3 py-2 text-xs font-bold text-white">{index === steps.length - 1 ? finishLabel : 'Tiếp'}<ArrowRight className="h-4 w-4" /></button>
      </div>
      <p className="mt-2 text-center text-[11px] text-slate-500">Vuốt trái / phải để lướt qua chức năng</p>
      {onShowTopics && <button onClick={onShowTopics} className="mt-2 w-full text-center text-xs text-slate-500 underline">Chọn chức năng muốn xem lại</button>}
    </div>
  </div>, document.querySelector('.cdg-phone-shell') || document.body);
};
