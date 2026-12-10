import React from 'react';
import type { Garden } from '../types';
import { gardenSoilLabel } from '../config/soilParams';
import { limingSummary } from '../services/gardenLiming';
import { preparePhIndex, readingPhIndex } from '../services/phIndex';
export type PhIndexReading = NonNullable<Parameters<typeof readingPhIndex>[1]> & {crs?: number | null; crsVersion?: string};
/** Display only: the saved point and current calculation remain independent. */
export function PhIndexPanel({ garden, ph, reading, compact=false }: { garden: Pick<Garden, 'id'> & Partial<Pick<Garden, 'soilType' | 'soilTexture' | 'limingHistory'>>; ph?: number; reading?: PhIndexReading; compact?: boolean }) {
  const result = preparePhIndex(reading?.ph ?? ph, garden);
  const model = readingPhIndex(garden, reading).analysis;
  const currentScore = model?.crsDisplay != null
    ? `${model.crsDisplay.toLocaleString('vi-VN',{minimumFractionDigits:2,maximumFractionDigits:2})}/100 · ${model.band.label}`
    : null;
  const currentText = currentScore
    ? `CRS tính hiện tại: ${currentScore}`
    : model ? `Chưa tính được CRS: ${model.reasons.join(' ')}` : 'Chưa có số liệu đủ thông tin để tính CRS. Cần ngày đo và nguồn số đo rõ ràng.';
  const savedText = typeof reading?.crs==='number' && Number.isFinite(reading.crs)
    ? `Điểm đã lưu: ${reading.crs} · ${reading.crsVersion || 'chưa rõ phiên bản'}` : 'Chưa lưu điểm CRS';
  const labels = <span className="block space-y-1" data-crs-reading-labels>
    {compact && <span className="block text-xs font-bold">CRS (Dự đoán độ linh động Cadimi)</span>}
    <span className="block font-semibold">{currentText}</span>
    {model?.cPred != null && <span className="block font-semibold">Cd linh động dự đoán: {model.cPred.toLocaleString('vi-VN',{maximumFractionDigits:4})} {model.cdUnit} · không phải số đo Cd trực tiếp</span>}
    <span className="block text-xs text-slate-600">{savedText}</span>
    {model && <span className="block text-xs text-slate-600">Tính khi xem · {model.version}{model.status==='outside'?` · ${model.reasons.join(' ')}`:''}</span>}
  </span>;
  if(compact)return labels;
  return <details className="cdg-disclosure text-sm text-slate-800">
    <summary>CRS (Dự đoán độ linh động Cadimi){currentScore && ` · ${currentScore}`}</summary>
    <div className="space-y-2">
    {labels}
    <p>pH đã ghi: {result.ph ?? 'chưa có số liệu'} · {gardenSoilLabel(garden)}</p>
    <p>Lịch sử vôi: {limingSummary(result.limingHistory)}</p>
    <p className="text-slate-600">Kết quả dự đoán còn thử nghiệm, chưa được kiểm tra độc lập ngoài vườn. App tính khi bạn mở xem và giữ nguyên điểm cũ. EC (độ dẫn điện), độ ẩm, nhiệt độ và N/P/K chỉ để theo dõi.</p>
    </div>
  </details>;
}
