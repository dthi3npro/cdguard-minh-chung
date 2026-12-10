import {MetricMascot} from './MetricMascot';
import React from 'react';
import type { NutrientEstimates } from '../services/nutrientEstimates';
import { ALERT_CONFIG } from '../alerts/config';
import { METRIC_VISUALS } from '../config/metricVisuals';
import { NutrientGuide } from './NutrientGuide';
export function NutrientEstimatesPanel({ reading }: { reading: NutrientEstimates }) {
  return <div className="w-full space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
    <div className="flex justify-between gap-2"><p className="font-bold">N / P / K</p><span className="text-xs text-slate-500">Tham khảo</span></div>
    <div className="grid grid-cols-3 gap-2">{(['n', 'p', 'k'] as const).map(key => {
      const valid = typeof reading[key] === 'number' && Number.isFinite(reading[key]) && reading[key]! >= 0;
      return <div key={key} className="rounded-lg border border-slate-200 bg-white p-2 text-center"><span className="mx-auto block w-fit"><MetricMascot metric={key} size={44}/></span><b style={{ color: METRIC_VISUALS[key].color }}>{key.toUpperCase()}</b><strong className="mt-1 block break-all text-lg text-slate-900">{valid ? reading[key]!.toLocaleString('vi-VN', { maximumFractionDigits: 3 }) : '—'}</strong>{!valid && <small className="text-slate-500">Chưa có số liệu</small>}</div>;
    })}</div>
    <NutrientGuide />
    <details><summary className="min-h-11 cursor-pointer py-2 font-semibold">Nguồn &amp; giới hạn số liệu</summary>
      {(['n', 'p', 'k'] as const).map(key => <div key={key} className="mt-2"><p>{key.toUpperCase()}: {reading.nutrientSources?.[key] === 'manual' ? 'nhập tay' : reading.nutrientSources?.[key] === 'sensor' ? 'cảm biến' : 'chưa ghi nguồn'}</p>{reading.nutrientSources?.[key] === 'manual' && reading.sensorNutrients?.[key] != null && <p className="text-xs">Cảm biến ban đầu: {reading.sensorNutrients[key]}</p>}</div>)}
      <p className="mt-2 text-xs">{ALERT_CONFIG.labels.npk}</p><p className="mt-1 text-xs">Chưa rõ đơn vị từ gói đo; không dùng tính CRS hoặc liều phân.</p>
    </details>
  </div>;
}
