import React from 'react';
import { PHI_YEN_GARDEN_ID, phiYenReview } from '../data/phiYenReadings';
import { roomStorageService } from '../services/roomStorageService';

/** Raw inspection only: these rows never feed graphs, means or model calculations. */
export function PhiYenRawReadings({ gardenId, treeId }: { gardenId: string; treeId?: string }) {
  if (gardenId !== PHI_YEN_GARDEN_ID) return null;
  const rows = roomStorageService.getRawMeasurements(gardenId, treeId);
  const flagged = rows.filter(r => phiYenReview(r).excluded);
  if (!rows.length) return null;
  return <details className="my-3 rounded-2xl border border-amber-200 bg-white p-3" data-phi-yen-raw>
    <summary className="cursor-pointer font-bold text-emerald-950">Số liệu gốc · {rows.length} lần đo · {flagged.length} nghi ngờ</summary>
    <p className="my-2 text-sm">Điểm nghi ngờ giữ nguyên số gốc, không dùng tính trung bình, biểu đồ hoặc CRS. Dữ liệu mô phỏng sau mưa đã gỡ khỏi app; tệp nguồn được giữ lại.</p>
    <div className="max-h-96 space-y-2 overflow-y-auto" aria-label="Số liệu gốc Phi Yến">
      {rows.map(r => { const review = phiYenReview(r); return <article key={r.id} className={`rounded-xl border p-3 text-sm ${review.excluded ? 'border-amber-300 bg-amber-50' : 'border-slate-200'}`}>
        <h3 className="font-bold">{r.locationName}</h3>
        <p>pH {r.ph} · EC {r.ec} dS/m · Ẩm {r.moisture}% · Nhiệt {r.temperature} °C</p>
        <p className="text-xs text-slate-600">{r.dayStr} · {r.timeStr} · {r.id}</p>
        {review.reason && <p className="mt-1 font-semibold text-amber-900">Nghi ngờ: {review.reason}. Không tính CRS.</p>}
        {r.crs !== null && <p className="text-xs text-slate-600">Điểm lịch sử gốc: {r.crs} · {r.crsVersion || 'chưa rõ phiên bản'}; không phải kết quả tính mới.</p>}
      </article>; })}
    </div>
  </details>;
}
