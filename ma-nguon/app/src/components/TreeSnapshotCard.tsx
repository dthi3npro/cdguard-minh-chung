import React from 'react';
import { useDisplayMode } from '../services/displayMode';
import type { TreeSnapshot } from '../services/treeSnapshot';
import { evaluateReadingQuality, readingQualityWarning, SITE_CONTEXT_LABELS } from '../utils/crsCalculator';
const date = (ts: number) => new Date(ts).toLocaleString('vi-VN');
export function TreeSnapshotCard({ snapshot, onClose }: { snapshot: TreeSnapshot; onClose?: () => void }) {
  const displayMode = useDisplayMode();
  const reading = snapshot.reading;
  const suspect = reading && evaluateReadingQuality(reading).isSuspectReading;
  return <main className="mx-auto min-h-[100dvh] max-w-xl space-y-4 bg-slate-50 p-4 text-base text-slate-900">
    <header className="rounded-2xl border border-slate-200 bg-white p-4"><p className="text-sm font-bold text-emerald-800">CDGuard · Thẻ thông tin nhanh</p><h1 className="mt-2 text-2xl font-bold">{snapshot.name}</h1><p className="mt-1">{snapshot.gardenName}</p><p className="mt-2 text-sm text-slate-600">{snapshot.variety || 'Chưa ghi giống'} · Hàng {snapshot.row ?? '—'} / Vị trí {snapshot.col ?? '—'}</p></header>
    <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"><b>Chỉ đọc · dữ liệu được chia sẻ trong mã QR.</b> Đây là bản chụp lúc tạo thẻ, chưa được hệ thống xác nhận và có thể đã cũ. Không tự thêm vào hồ sơ hay thay số đo trên điện thoại này.</p>
    {reading ? <section className={`space-y-3 rounded-2xl border p-4 ${suspect ? 'border-purple-300 bg-purple-50' : 'border-slate-200 bg-white'}`}><h2 className="font-bold">Số đo được chia sẻ</h2><p className="text-sm">Đo lúc {date(reading.measuredAt)}</p><div className="grid grid-cols-2 gap-3">{[['pH', reading.ph], ['EC (dS/m)', reading.ec], ['Độ ẩm (%)', reading.moisture], ['Nhiệt độ (°C)', reading.temp]].map(([name, value]) => <div key={name} className="rounded-xl border border-slate-200 bg-white p-3"><p className="text-sm text-slate-600">{name}</p><b className="text-xl">{value}</b></div>)}</div><p>CRS (Dự đoán độ linh động Cadimi): <b>{reading.crs == null ? 'theo pH chưa có số liệu' : `cũ ${reading.crs}/100`}</b>{displayMode === 'research' && <> · {reading.crsVersion || 'Chưa ghi phiên bản'}</>}</p><p className="text-sm">{reading.corner ? `Góc ${reading.corner}` : 'Chưa ghi góc'} · {reading.siteContext ? SITE_CONTEXT_LABELS[reading.siteContext] : 'Chưa ghi bối cảnh'}</p>{suspect && <p className="font-semibold text-purple-950">{readingQualityWarning(reading)}</p>}{reading.qualityFlags?.includes('QUANTIZED_EC_59_118') && <p className="text-sm text-amber-900">EC gần 59/118 µS/cm: có cờ theo dõi bước nhảy đầu đo.</p>}<p className="text-sm text-slate-600">CRS thấp không chứng minh đất hoặc nông sản an toàn về cadimi. Thẻ này không chứa kết quả xét nghiệm Cd.</p></section> : <p className="rounded-xl border bg-white p-4">Thẻ chưa kèm số đo đất.</p>}
    <p className="text-xs text-slate-500">Tạo thẻ: {date(snapshot.createdAt)}. Muốn có dữ liệu mới hơn, nhờ chủ vườn tạo lại QR.</p>
    {onClose ? <button className="min-h-12 w-full rounded-xl bg-emerald-800 px-4 py-3 font-bold text-white" onClick={onClose}>Đóng thẻ</button> : <a href="/" className="block min-h-12 rounded-xl bg-emerald-800 px-4 py-3 text-center font-bold text-white">Mở CDGuard</a>}
  </main>;
}
