import React from 'react';
import type { SiteContext } from '../types';
import { SITE_CONTEXT_LABELS } from '../utils/crsCalculator';

export function OptionalSiteContextField({ value, onChange, disabled = false }: {
  value?: SiteContext; onChange: (value: SiteContext | undefined) => void; disabled?: boolean;
}) {
  return <fieldset className="space-y-2">
    <legend className="text-sm font-bold text-slate-900">Bối cảnh tại vị trí đo <span className="font-normal">(không bắt buộc)</span></legend>
    <div className="grid grid-cols-2 gap-2">{(Object.entries(SITE_CONTEXT_LABELS) as [SiteContext, string][]).map(([key, label], index) =>
      <button key={key} type="button" disabled={disabled} aria-pressed={value === key}
        onClick={() => onChange(value === key ? undefined : key)}
        className={`min-h-12 rounded-xl border px-3 py-3 text-left font-bold disabled:opacity-40 ${value === key ? 'border-emerald-900 bg-emerald-900 text-white' : 'border-slate-300 bg-white text-slate-800'}`}>
        {String.fromCharCode(65 + index)}. {label}
      </button>)}</div>
    {value ? <button type="button" disabled={disabled} onClick={() => onChange(undefined)}
      className="min-h-11 rounded-lg px-2 text-sm font-semibold text-emerald-900 underline disabled:opacity-40">Bỏ chọn bối cảnh</button>
      : <p className="py-2 text-sm font-semibold text-emerald-900">Đang bỏ qua bối cảnh · vẫn đo được</p>}
    <details className="text-sm text-slate-600"><summary className="min-h-11 cursor-pointer py-2 font-semibold">Bỏ qua vẫn đo được · cách dùng</summary><p className="mt-1">Nếu chọn, bối cảnh áp dụng cho các góc tiếp theo. Tạm dừng đo rảnh tay để đổi hoặc bỏ chọn.</p></details>
  </fieldset>;
}
