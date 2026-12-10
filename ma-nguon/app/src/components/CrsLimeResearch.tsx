import React, { useState } from 'react';
import { CD_MODEL, experimentalL } from '../utils/cdResearchModel';
import { phSensitivity } from '../utils/phSensitivity';

const format = (value: number | null) => value?.toLocaleString('vi-VN', { maximumFractionDigits: 3 }) ?? '—';

export function CrsLimeResearch({ ph }: { ph: number | null }) {
  const [doseText, setDoseText] = useState('');
  const dose = doseText.trim() ? Number(doseText.replace(',', '.')) : NaN;
  const L = experimentalL(dose);
  const validPh = ph !== null && ph >= CD_MODEL.phMin && ph <= CD_MODEL.phMax;
  const result = L !== null && validPh ? phSensitivity(ph, 0.1, L) : null;
  return <section className="space-y-3 rounded-xl border bg-white p-4">
    <h3 className="font-extrabold">Đối chiếu CRS (Dự đoán độ linh động Cadimi) theo pH và vôi</h3>
    <p className="text-sm">Dùng pH của lần đo đang chọn và lượng CaCO₃ của mẫu đất khô 20 g. Nền hiệu chỉnh là đất phèn hoạt động, sa cấu sét pha thịt.</p>
    <label className="block text-sm font-bold">
      CaCO₃ của mẫu thí nghiệm (g/20 g đất khô)
      <input className="mt-1 min-h-11 w-full rounded-xl border px-3" inputMode="decimal" value={doseText}
        onChange={event => setDoseText(event.target.value)} placeholder="0–0,96" />
    </label>
    <div aria-live="polite" className="space-y-1 text-sm">
      <p>pH đã đo: {format(ph)} · L theo trục thí nghiệm: {format(L)}</p>
      {doseText.trim() && L === null && <p>Nhập từ 0 đến 0,96 g CaCO₃/20 g đất.</p>}
      {!validPh && <p>Cần pH đã đo trong miền hiệu chỉnh 4,445–7,565.</p>}
      {result && <div className="rounded-xl bg-emerald-50 p-3">
        <p className="font-bold">CRS: {format(result.crsCenter)} điểm thô</p>
        <p>Cd linh động dự đoán: {format(result.cdCenter)} µg/kg</p>
        <p>Khoảng CRS khi giả định sai số pH ±0,10: {format(result.crsLower)}–{format(result.crsUpper)}</p>
        {result.extrapolated && <p>Một phần khoảng pH vượt miền hiệu chỉnh.</p>}
      </div>}
    </div>
    <p className="text-xs text-slate-600">Phân tích nghiên cứu. Kết quả xem riêng, chưa kiểm định ngoài vườn. Lượng vôi đã ghi trong hồ sơ vườn và kết quả đã lưu giữ nguyên.</p>
  </section>;
}
