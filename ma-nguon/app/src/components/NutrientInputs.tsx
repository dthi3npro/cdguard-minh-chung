import React from 'react';
import type { NutrientDraft } from '../services/nutrientEstimates';
export function NutrientInputs({ value, onChange, disabled = false }: { value: NutrientDraft; onChange: (value: NutrientDraft) => void; disabled?: boolean }) {
  return <fieldset disabled={disabled} className="space-y-2 rounded-xl border border-slate-200 p-3">
    <legend className="px-1 text-sm font-bold">N / P / K bổ sung (không bắt buộc)</legend>
    <div className="grid grid-cols-3 gap-2">{(['n', 'p', 'k'] as const).map(key => <label key={key} className="text-sm font-semibold">{key.toUpperCase()}<input aria-label={`${key.toUpperCase()} bổ sung`} type="number" min="0" step="any" value={value[key]} onChange={e => onChange({ ...value, [key]: e.target.value })} placeholder="Chưa có" className="mt-1 min-h-12 w-full min-w-0 rounded-lg border bg-white p-2 disabled:bg-slate-100" /></label>)}</div>
    <p className="text-xs text-slate-600">Để trống nếu không có số liệu. Giá trị bạn sửa được ghi là nhập tay; app giữ lại giá trị cảm biến ban đầu. N/P/K không tham gia CRS.</p>
  </fieldset>;
}
