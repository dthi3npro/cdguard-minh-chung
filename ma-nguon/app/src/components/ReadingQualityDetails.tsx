import React, { useEffect, useRef, useState } from 'react';
import { CircleHelp, Droplets, Radio, RotateCcw, X } from 'lucide-react';
import type { SpotMeasurement } from '../services/demoDataService';
import type { QualityFlag } from '../types';

export interface PhQualityItem { reading: SpotMeasurement; flags: QualityFlag[] }

export function ReadingQualityDetails({ rows, total, average, scope, onClose }: { rows: PhQualityItem[]; total: number; average: number | null; scope: string; onClose: () => void }) {
  const [visible, setVisible] = useState(10);
  const dialog = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeButton.current?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); onClose(); }
      if (event.key !== 'Tab') return;
      const buttons = Array.from(dialog.current?.querySelectorAll<HTMLButtonElement>('button:not([disabled])') || []) as HTMLButtonElement[];
      const first = buttons[0], last = buttons[buttons.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', handleKey);
    return () => { document.removeEventListener('keydown', handleKey); previous?.focus(); };
  }, [onClose]);
  const number = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
  return <div className="fixed inset-0 z-[90] flex items-end justify-center bg-slate-950/50 p-0 sm:items-center sm:p-3" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section ref={dialog} role="dialog" aria-modal="true" aria-labelledby="reading-quality-title" className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border border-purple-200 bg-white shadow-xl sm:rounded-3xl">
      <header className="flex shrink-0 items-center gap-3 border-b border-purple-100 p-4"><CircleHelp className="shrink-0 text-purple-800" size={24} /><h2 id="reading-quality-title" className="flex-1 text-xl font-extrabold text-purple-950">Vì sao cần kiểm tra?</h2><button ref={closeButton} type="button" aria-label="Đóng giải thích mẫu đo" onClick={onClose} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-slate-100"><X size={22} /></button></header>
      <div className="space-y-4 overflow-y-auto p-4">
        <div className="rounded-2xl bg-purple-50 p-4 text-purple-950"><strong className="block text-lg">{rows.length}/{total} mẫu có cờ pH</strong><p className="mt-2 text-base leading-relaxed">{average == null ? 'Chưa có pH trung bình.' : `pH ${number(average)} là số trung bình.`} Một số lần đo có pH sát biên đo hoặc còn cờ nghi ngờ đã lưu, nên cần đối chiếu lại.</p><p className="mt-2 text-sm text-purple-800">{scope} · theo bộ lọc đang chọn</p></div>
        <section aria-label="Cách kiểm tra lại"><h3 className="font-bold text-slate-900">Kiểm tra nhanh</h3><ol className="mt-2 space-y-2">{([[Droplets, 'Lau sạch 4 kim'], [Radio, 'Cắm đủ sâu, giữ máy yên'], [RotateCcw, 'Đo lại đúng cây và góc']] as const).map(([Icon, label], index) => <li key={index} className="flex items-center gap-3 rounded-xl bg-slate-50 p-3 text-sm font-semibold text-slate-800"><Icon size={20} className="shrink-0 text-purple-800" />{index + 1}. {label}</li>)}</ol></section>
        <section aria-label="Các lần đo cần kiểm tra"><h3 className="mb-2 font-bold text-slate-900">Mẫu nào đang có cờ?</h3>
          <div className="space-y-2">{rows.slice(0, visible).map(({ reading, flags }) => <article key={reading.id} className="rounded-xl border border-purple-100 p-3 text-sm text-slate-700"><div className="flex items-start justify-between gap-3"><strong className="min-w-0 break-words text-slate-900">{reading.locationName || 'Chưa ghi tên cây'}{reading.corner != null ? ` · Góc ${reading.corner}` : ''}</strong><strong className="shrink-0 text-lg text-purple-900">pH {Number.isFinite(reading.ph) ? number(reading.ph) : '—'}</strong></div><p className="mt-1 text-xs text-slate-500">{Number.isFinite(reading.timestamp) && reading.timestamp > 0 ? new Date(reading.timestamp).toLocaleString('vi-VN') : 'Chưa ghi thời gian đo'}</p><p className="mt-2">{flags.map(flag => flag === 'BOUNDARY_PH_HIGH' ? 'Có cờ pH cao' : 'Có cờ pH thấp').join(' · ')}</p></article>)}</div>
          {!rows.length && <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">Không còn mẫu có cờ pH trong bộ lọc này.</p>}
          {rows.length > visible && <button type="button" onClick={() => setVisible(count => count + 10)} className="mt-2 min-h-11 w-full rounded-xl border border-purple-200 font-semibold text-purple-900">Xem thêm · còn {rows.length - visible} mẫu</button>}
        </section>
        <p className="text-sm text-slate-600">Có cả cờ đã lưu từ lần đo. Cờ nhắc kiểm tra độ tin cậy; số đo gốc vẫn được giữ.</p>
      </div>
      <footer className="shrink-0 border-t border-slate-100 p-4"><button type="button" onClick={onClose} className="min-h-12 w-full rounded-xl bg-purple-800 font-bold text-white">Đã hiểu</button></footer>
    </section>
  </div>;
}
