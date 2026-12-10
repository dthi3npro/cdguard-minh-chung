import React, { useEffect, useRef, useState } from 'react';

const MEDIA = '/tutorials/photo-guide-20261020';
const steps = [
  ['Chuẩn bị', 'Chọn đúng cây. Lau sạch kim.'],
  ['Chọn điểm', 'Bốn điểm. Giữ máy thẳng.'],
  ['Cắm kim', 'Cắm ngập hết bốn kim.'],
  ['Bấm đo', 'Bấm một lần. Chờ máy rung.'],
  ['Lưu số đo', 'Kiểm tra rồi lưu từng điểm.'],
  ['Đổi góc', 'Lau kim. Chuyển góc kế tiếp.'],
];

export function MeasurementVideoGuideButton({ className, disabled = false, label }: { className?: string; disabled?: boolean; label?: string }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" disabled={disabled} onClick={() => setOpen(true)} className={className || 'min-h-12 w-full rounded-xl border border-emerald-700 bg-emerald-50 px-4 py-3 text-left font-bold text-emerald-950 disabled:opacity-40'}>
      {label || '▶ Xem cách đo · có lời đọc'}
    </button>
    {open && <MeasurementVideoGuide onClose={() => setOpen(false)} />}
  </>;
}

function MeasurementVideoGuide({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const confirmation = useRef<HTMLDivElement>(null);
  const [choice, setChoice] = useState(0); // -1 plays the complete guide.
  const [ended, setEnded] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const revision = choice < 0 || choice === 1 ? '?v=85cm-v2' : '';
  const source = (choice < 0 ? `${MEDIA}/full.mp4` : `${MEDIA}/step-${String(choice + 1).padStart(2, '0')}.mp4`) + revision;
  const poster = `${MEDIA}/step-${String(Math.max(0, choice) + 1).padStart(2, '0')}.jpg${revision}`;
  const title = choice < 0 ? 'Toàn bộ hướng dẫn · 1 phút 55 giây' : `Bước ${choice + 1}/6 · ${steps[choice][1]}`;
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    try { element.showModal(); } catch { element.setAttribute('open', ''); }
  }, []);
  useEffect(() => {
    if (ended) confirmation.current?.scrollIntoView({ block: 'nearest' });
  }, [ended]);
  const choose = (next: number) => {
    video.current?.pause();
    if (video.current) video.current.currentTime = 0;
    setChoice(next); setEnded(false); setError(''); setNotice('');
  };
  const replay = () => {
    const element = video.current;
    if (!element) return;
    setEnded(false); element.currentTime = 0;
    void element.play().catch(() => setNotice('Chạm nút phát trên video để nghe hướng dẫn.'));
  };
  const seek = (seconds: number) => {
    const element = video.current;
    if (!element || !Number.isFinite(element.duration)) return;
    element.currentTime = Math.max(0, Math.min(element.duration, element.currentTime + seconds));
  };
  const fullscreen = async () => {
    const element = video.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (!element) return;
    try {
      if (element.requestFullscreen) await element.requestFullscreen();
      else if (element.webkitEnterFullscreen) element.webkitEnterFullscreen();
      else setNotice('Bạn có thể dùng nút toàn màn hình trong thanh điều khiển video.');
    } catch { setNotice('Chưa mở được toàn màn hình. Bạn vẫn xem và nghe được ngay tại đây.'); }
  };
  const button = 'min-h-12 rounded-xl border border-slate-300 bg-white px-3 py-3 text-base font-semibold text-emerald-950';
  return <dialog ref={dialog} onCancel={onClose} onClose={onClose} aria-labelledby="measurement-video-title" className="fixed inset-0 border-0 bg-white p-0 text-slate-900 backdrop:bg-black/50" style={{ width: 'min(100vw, var(--cdg-phone-width, 390px))', maxWidth: 'min(100vw, var(--cdg-phone-width, 390px))', height: '100dvh', maxHeight: '100dvh', margin: '0 auto' }}>
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-4 py-2">
        <div><h2 id="measurement-video-title" className="font-bold text-emerald-950">Cách đo đất</h2><p className="text-sm text-slate-600">Video mới · có giọng đọc tiếng Việt</p></div>
        <button type="button" autoFocus onClick={onClose} aria-label="Đóng hướng dẫn đo" className={button}>Đóng</button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto pb-[max(16px,env(safe-area-inset-bottom))]">
        <video key={source} ref={video} src={source} controls playsInline preload="metadata" poster={poster} aria-label={title} onEnded={() => setEnded(true)} onError={() => setError('Chưa tải được video. Kiểm tra mạng rồi thử lại; không cần thực hiện phép đo để xem hướng dẫn.')} className="mx-auto block max-h-[66dvh] w-full bg-[#103f30] object-contain" />
        <section className="space-y-3 px-4 py-4">
          <h3 className="text-lg font-bold text-emerald-950">{title}</h3>
          {error && <div role="alert" className="space-y-2 rounded-xl bg-amber-50 p-3 text-amber-950"><p>{error}</p><button type="button" className={button} onClick={() => { setError(''); video.current?.load(); }}>Tải lại video</button></div>}
          {notice && <p role="status" className="text-sm text-slate-700">{notice}</p>}
          {ended && <div ref={confirmation} role="status" className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4">
            <h4 className="font-bold">Bạn đã hiểu {choice < 0 ? 'cách đo' : 'bước này'} chưa?</h4>
            <div className="flex flex-wrap gap-2"><button type="button" onClick={replay} className={button}>Xem lại</button>
              <button type="button" onClick={() => choice >= 0 && choice < steps.length - 1 ? choose(choice + 1) : onClose()} className="min-h-12 rounded-xl bg-emerald-900 px-4 py-3 font-bold text-white">{choice >= 0 && choice < steps.length - 1 ? 'Đã hiểu, tiếp tục →' : 'Đã hiểu, hoàn tất'}</button></div>
          </div>}
          <div className="grid grid-cols-3 gap-2"><button type="button" className={button} onClick={() => seek(-5)}>↶ 5 giây</button><button type="button" className={button} onClick={replay}>Xem lại</button><button type="button" className={button} onClick={() => seek(5)}>5 giây ↷</button></div>
          <button type="button" className={`${button} w-full`} onClick={() => void fullscreen()}>⛶ Xem video to toàn màn hình</button>
          <p className="font-semibold">Chọn nhanh chỗ chưa rõ</p>
          <div className="grid grid-cols-3 gap-2" aria-label="Chọn bước hướng dẫn">{steps.map(([label, heading], index) => <button key={heading} type="button" aria-pressed={choice === index} onClick={() => choose(index)} className={`${button} ${choice === index ? '!border-emerald-900 !bg-emerald-900 !text-white' : ''}`}><span className="block">{index + 1}</span><span className="block text-sm">{label}</span></button>)}</div>
          <button type="button" aria-pressed={choice < 0} onClick={() => choose(-1)} className={`${button} w-full`}>Xem toàn bộ từ đầu · 1:55</button>
          <p className="text-sm text-slate-600">Chạm nút phát để nghe. Mỗi bước dừng lại khi hết video, chỉ qua tiếp khi bạn chọn. Video cần mạng để tải.</p>
          <p className="text-xs text-slate-500">Ảnh minh họa AI theo hình thiết bị CDGuard; cảnh nhận và lưu số đo là minh họa thao tác app. CRS (Dự đoán độ linh động Cadimi) dùng để sàng lọc. Xác nhận nồng độ Cd cần xét nghiệm.</p>
        </section>
      </div>
    </div>
  </dialog>;
}
