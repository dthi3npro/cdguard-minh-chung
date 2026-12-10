import React, { useEffect, useState } from 'react';
import type { Garden } from '../types';
import { LIME_NCV, LIME_TYPES, SOIL_BULK_DENSITY, normalizeSoilTexture, soilTextureLabel, type LimeType } from '../config/soilParams';
import { calculateLime } from '../utils/limeCalculator';
export function LimeCalculatorPanel({ garden }: { garden: Garden }) {
  const [inner, setInner] = useState(''); const [outer, setOuter] = useState(''); const [depth, setDepth] = useState('');
  const [limeType, setLimeType] = useState<LimeType>('caco3');
  useEffect(() => { setInner(''); setOuter(''); setDepth(''); }, [garden.id]);
  const texture = normalizeSoilTexture(garden.soilTexture); const density = SOIL_BULK_DENSITY[texture]; const ncv = LIME_NCV[limeType];
  const number = (text: string) => text.trim() ? Number(text) : null;
  const result = calculateLime({ innerRadiusM: number(inner), outerRadiusM: number(outer), depthCm: number(depth) }, density, ncv);
  return <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 text-slate-900">
    <h3 className="text-lg font-bold">Máy tính vôi tham khảo</h3>
    <p className="text-sm text-slate-600">Nhập vùng hình vành khăn quanh tán cây. Sa cấu của {garden.name}: <strong>{soilTextureLabel(texture)}</strong>. Sửa sa cấu trong hồ sơ vườn.</p>
    <div className="grid gap-3 sm:grid-cols-3">{[
      ['Bán kính trong r₁ (m)', inner, setInner], ['Bán kính ngoài r₂ (m)', outer, setOuter], ['Độ sâu h (cm)', depth, setDepth],
    ].map(([label, value, setter]) => <label key={label as string} className="text-sm font-semibold">{label as string}<input type="number" min="0" step="any" value={value as string} onChange={e => (setter as (value: string) => void)(e.target.value)} className="mt-1 min-h-12 w-full rounded-xl border p-3" /></label>)}</div>
    <label className="block text-sm font-semibold">Loại vôi<select value={limeType} onChange={e => setLimeType(e.target.value as LimeType)} className="mt-1 min-h-12 w-full rounded-xl border bg-white p-3">{LIME_TYPES.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
    <details className="cdg-disclosure text-sm"><summary>Cách tính &amp; căn cứ</summary><div><p>V = π(r₂² − r₁²) × h; m = V × ρ × NCV.</p><p className="mt-1">h đổi từ cm sang m; ρ tính bằng kg/m³. NCV cần có đơn vị kg vôi/kg đất phù hợp công thức, không nhập trực tiếp % trung hòa của sản phẩm.</p>
      <p className="mt-2">ρ: {density.value === null || !density.source ? 'chưa có số liệu' : `${density.value} ${density.unit}`} · NCV: {ncv.value === null || !ncv.source ? 'chưa có số liệu' : `${ncv.value} ${ncv.unit}`}</p></div></details>
    <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950">{result.status === 'ready'
      ? <><p>Thể tích: {result.volumeM3.toLocaleString('vi-VN')} m³</p><p className="font-bold">Lượng vôi tham khảo: {result.massKg.toLocaleString('vi-VN')} kg</p><ul>{result.sources.map((source, i) => <li key={i} className="break-words">Nguồn: {source}</li>)}</ul></>
      : result.status === 'invalid' ? result.message : <><p className="font-bold">Chưa có số liệu — chưa tính lượng vôi.</p><p className="mt-1 text-sm">Còn thiếu: {result.missing.join(', ')}.</p></>}</div>
    <p className="text-sm font-semibold">Kết quả tham khảo, nên hỏi cán bộ khuyến nông.</p>
  </section>;
}
