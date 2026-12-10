import React, { useEffect, useRef, useState } from 'react';
import { LockKeyhole, Maximize, Minus, Plus, UnlockKeyhole } from 'lucide-react';

type View = { scale: number; x: number; y: number };
type Point = { x: number; y: number; startX: number; startY: number };

export const GardenPlotViewport: React.FC<{ children: React.ReactNode; contentWidth: number }> = ({ children, contentWidth }) => {
  const viewport = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const current = useRef<View>({ scale: 1, x: 0, y: 0 });
  const [view, setView] = useState(current.current);
  const points = useRef(new Map<number, Point>());
  const moved = useRef(false);
  const blockClickUntil = useRef(0);
  const fitted = useRef(true);
  const lockRef = useRef(false);
  const [locked, setLocked] = useState(false);
  const renderFrame = useRef(0);

  const dimensions = () => ({
    width: viewport.current?.clientWidth || 1,
    height: viewport.current?.clientHeight || 1,
    contentWidth: content.current?.scrollWidth || contentWidth,
    contentHeight: content.current?.scrollHeight || 1,
  });

  const update = (next: View) => {
    const size = dimensions();
    const fit = Math.min(size.width / size.contentWidth, size.height / size.contentHeight, 1);
    const scale = Math.max(Math.min(0.2, fit), Math.min(2.5, next.scale));
    const width = size.contentWidth * scale;
    const height = size.contentHeight * scale;
    const bounded = {
      scale,
      x: width <= size.width ? (size.width - width) / 2 : Math.max(size.width - width, Math.min(0, next.x)),
      y: height <= size.height ? (size.height - height) / 2 : Math.max(size.height - height, Math.min(0, next.y)),
    };
    current.current = bounded;
    if (!renderFrame.current) renderFrame.current = requestAnimationFrame(() => {
      renderFrame.current = 0;
      setView(current.current);
    });
  };

  const fitToFrame = () => {
    const size = dimensions();
    fitted.current = true;
    update({ scale: Math.min(size.width / size.contentWidth, size.height / size.contentHeight, 1), x: 0, y: 0 });
  };

  const zoom = (factor: number, x?: number, y?: number) => {
    if (lockRef.current) return;
    const size = dimensions();
    const before = current.current;
    const fit = Math.min(size.width / size.contentWidth, size.height / size.contentHeight, 1);
    const scale = Math.max(Math.min(0.2, fit), Math.min(2.5, before.scale * factor));
    const anchorX = x ?? size.width / 2;
    const anchorY = y ?? size.height / 2;
    fitted.current = false;
    update({ scale, x: anchorX - (anchorX - before.x) * scale / before.scale,
      y: anchorY - (anchorY - before.y) * scale / before.scale });
  };

  useEffect(() => {
    const node = viewport.current;
    const canvas = content.current;
    if (!node || !canvas) return;
    const resize = () => {
      if (!node.clientWidth || !node.clientHeight) return;
      if (fitted.current) fitToFrame(); else update(current.current);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(node);
    observer.observe(canvas);
    resize();
    const wheel = (event: WheelEvent) => {
      if (lockRef.current) return;
      event.preventDefault();
      const rect = node.getBoundingClientRect();
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? node.clientHeight : 1);
      zoom(Math.exp(-Math.max(-300, Math.min(300, delta)) * 0.002), event.clientX - rect.left, event.clientY - rect.top);
    };
    node.addEventListener('wheel', wheel, { passive: false });
    return () => { observer.disconnect(); node.removeEventListener('wheel', wheel); cancelAnimationFrame(renderFrame.current); renderFrame.current = 0; };
  }, []);

  const capture = (node: HTMLDivElement) => {
    points.current.forEach((_, id) => { if (!node.hasPointerCapture(id)) node.setPointerCapture(id); });
  };

  const pointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (lockRef.current || event.button !== 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    points.current.set(event.pointerId, { x, y, startX: x, startY: y });
    if (points.current.size > 1) {
      moved.current = true;
      capture(event.currentTarget);
    }
  };

  const pointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (lockRef.current) return;
    const previous = points.current.get(event.pointerId);
    if (!previous) return;
    const beforePoints = [...points.current.values()].slice(0, 2);
    const rect = event.currentTarget.getBoundingClientRect();
    const next = { ...previous, x: event.clientX - rect.left, y: event.clientY - rect.top };
    points.current.set(event.pointerId, next);
    const afterPoints = [...points.current.values()].slice(0, 2);
    const before = current.current;
    if (afterPoints.length === 2) {
      const [a, b] = beforePoints;
      const [c, d] = afterPoints;
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (distance < 1) return;
      const centerX = (a.x + b.x) / 2;
      const centerY = (a.y + b.y) / 2;
      zoom(Math.hypot(c.x - d.x, c.y - d.y) / distance, centerX, centerY);
      update({ ...current.current, x: current.current.x + (c.x + d.x) / 2 - centerX,
        y: current.current.y + (c.y + d.y) / 2 - centerY });
    } else {
      const totalX = next.x - next.startX;
      const totalY = next.y - next.startY;
      if (!moved.current && Math.hypot(totalX, totalY) < 6) return;
      const dx = moved.current ? next.x - previous.x : totalX;
      const dy = moved.current ? next.y - previous.y : totalY;
      fitted.current = false;
      update({ ...before, x: before.x + dx, y: before.y + dy });
    }
    moved.current = true;
    event.preventDefault();
    capture(event.currentTarget);
  };

  const pointerEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    points.current.delete(event.pointerId);
    if (moved.current) blockClickUntil.current = Date.now() + 350;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    if (!points.current.size) moved.current = false;
  };

  const toggleLock = () => {
    lockRef.current = !lockRef.current;
    points.current.forEach((_, id) => {
      if (viewport.current?.hasPointerCapture(id)) viewport.current.releasePointerCapture(id);
    });
    points.current.clear();
    moved.current = false;
    setLocked(lockRef.current);
  };

  return <div className="space-y-2 w-full">
    <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-2 space-y-2">
      <p role="status" className="text-xs font-semibold text-slate-600">{locked ? 'Đã khóa · vẫn chạm cây để mở hồ sơ' : 'Chụm để phóng/thu · Kéo để xem vườn'}</p>
      <div className="flex flex-wrap items-center justify-between gap-1">
        <div className="flex items-center gap-1">
          <button type="button" aria-label="Thu nhỏ sơ đồ" disabled={locked || view.scale <= Math.min(0.2, dimensions().width / dimensions().contentWidth, dimensions().height / dimensions().contentHeight)} onClick={() => zoom(1 / 1.25)} className="min-h-11 min-w-11 p-2 rounded-lg bg-white border border-emerald-200 text-emerald-800 disabled:opacity-40"><Minus className="mx-auto w-4 h-4" /></button>
          <span aria-live="polite" className="min-w-[42px] text-center text-xs font-bold text-slate-800">{Math.round(view.scale * 100)}%</span>
          <button type="button" aria-label="Phóng to sơ đồ" disabled={locked || view.scale >= 2.5} onClick={() => zoom(1.25)} className="min-h-11 min-w-11 p-2 rounded-lg bg-white border border-emerald-200 text-emerald-800 disabled:opacity-40"><Plus className="mx-auto w-4 h-4" /></button>
        </div>
        <button type="button" onClick={fitToFrame} className="flex min-h-11 items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2 py-2 text-xs font-bold text-emerald-800"><Maximize className="w-3.5 h-3.5" />Vừa khung</button>
        <button type="button" onClick={toggleLock} aria-pressed={locked} aria-label={locked?'Mở khóa khung sơ đồ':'Khóa khung sơ đồ'} className={`flex min-h-11 items-center gap-1 rounded-lg border px-2 py-2 text-xs font-bold ${locked?'border-emerald-900 bg-emerald-900 text-white':'border-emerald-300 bg-white text-emerald-800'}`}>{locked?<LockKeyhole className="w-3.5 h-3.5"/>:<UnlockKeyhole className="w-3.5 h-3.5"/>}{locked?'Mở khóa':'Khóa'}</button>
      </div>
    </div>
    <div ref={viewport} data-frame-locked={locked} aria-label={locked?'Sơ đồ vườn đã khóa khung':'Sơ đồ vườn có thể phóng to và kéo'} onPointerDown={pointerDown} onPointerMove={pointerMove}
      onPointerUp={pointerEnd} onPointerCancel={pointerEnd}
      onLostPointerCapture={event => { if (event.target === event.currentTarget) pointerEnd(event); }}
      onClickCapture={event => { if (Date.now() < blockClickUntil.current) { event.preventDefault(); event.stopPropagation(); } }}
      className={`relative h-[min(58vh,460px)] min-h-[280px] w-full overflow-hidden rounded-xl border bg-white select-none ${locked?'border-emerald-600 cursor-default':'border-emerald-200 cursor-grab active:cursor-grabbing'}`}
      style={{ touchAction: locked?'pan-y pinch-zoom':'none', overscrollBehavior: locked?'auto':'contain' }}>
      <div ref={content} style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`, transformOrigin: 'top left', width: contentWidth, willChange: 'transform' }} className="absolute top-0 left-0 space-y-3 p-1.5">
        {children}
      </div>
    </div>
  </div>;
};
