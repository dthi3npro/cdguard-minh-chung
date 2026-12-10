import {MetricMascot} from './MetricMascot';
import React from 'react';
import { ArrowUpRight, Droplets, Thermometer, Activity, FlaskConical, CircleHelp } from 'lucide-react';
import { METRIC_VISUALS, metricAssessment, metricPosition, type MetricScale, type VisualMetric } from '../config/metricVisuals';

interface Props {
  label: string; value: number | null; unit: string; selected: boolean; onClick: () => void;
  metric?: VisualMetric; scale?: MetricScale | null; reference?: { min: number; max: number } | null;
  count?: number; qualityWarning?: boolean;
  onQualityDetails?: () => void;
  onDetails?: () => void;
  compact?: boolean;
}
/** Color identifies a metric; only a reviewed reference may color its assessment. */
export function MetricSummaryCard({ label, value, unit, selected, onClick, metric = 'ec', scale = null, reference = null, count, qualityWarning = false, onQualityDetails, onDetails, compact=false }: Props) {
  const present = value != null && Number.isFinite(value);
  const nutrient = metric === 'n' || metric === 'p' || metric === 'k';
  const color = METRIC_VISUALS[metric].color;
  const position = present ? metricPosition(value!, scale) : null;
  const format = (number: number) => number.toLocaleString('vi-VN', { maximumFractionDigits: metric === 'ec' ? 3 : metric === 'ph' ? 2 : 1 });
  const assessment = metricAssessment(metric, value, reference, qualityWarning);
  const classified = ['above', 'below', 'within', 'quality'].includes(assessment.kind);
  const inspect = assessment.kind === 'quality' && onQualityDetails ? onQualityDetails : onDetails || onClick;
  const canInspect = Boolean(onDetails || assessment.kind === 'quality' && onQualityDetails);
  const Icon = metric === 'moisture' ? Droplets : metric === 'temp' ? Thermometer : metric === 'ph' ? FlaskConical : Activity;
  const rangeText = !present || !scale ? '' : scale.min === scale.max ? format(scale.min) : `${format(scale.min)}–${format(scale.max)}${unit ? ` ${unit}` : ''}`;
  const start = -225, sweep = 270, radius = 47;
  const markerAngle = (start + (position ?? 0) * sweep) * Math.PI / 180;
  return <div style={{ borderColor: classified ? assessment.color : selected ? color : undefined, boxShadow: selected ? `0 0 0 1px ${classified ? assessment.color : color}` : undefined }} className={`w-full min-w-0 rounded-2xl border border-slate-200 bg-white text-center text-slate-900 ${compact?'p-1':'p-3'}`}>
    <button type="button" onClick={onClick} aria-pressed={selected} aria-label={`${label}: xem biểu đồ lịch sử`} className="block w-full rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700">
    <span className="flex min-h-9 items-center justify-between gap-1 text-xs font-bold sm:text-sm"><span className="inline-flex min-w-0 items-center gap-1.5"><span style={{ color, display:compact?'none':undefined }} aria-hidden="true">{nutrient ? <span className="grid h-6 w-6 place-items-center rounded-md bg-slate-50 font-black">{metric.toUpperCase()}</span> : <Icon size={17} />}</span>{label}</span><ArrowUpRight size={14} className="shrink-0 text-slate-400" aria-hidden="true" /></span>
    </button>
    {!compact&&<span className="mx-auto mt-2 block w-fit"><MetricMascot metric={metric} assessment={assessment.kind} size={54}/></span>}
    <button type="button" onClick={inspect} aria-haspopup={canInspect ? 'dialog' : undefined} aria-label={`${label}: ${present ? `${format(value!)} ${unit}` : 'chưa có số liệu'}. ${assessment.label}. ${canInspect ? 'Xem lý do và việc nên làm' : 'Xem biểu đồ'}`} className={`relative mx-auto block aspect-square w-full rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 ${compact?'my-0 max-w-[72px]':'my-2 max-w-[136px]'}`} >
      <svg viewBox="0 0 112 112" className="absolute inset-0 h-full w-full" aria-hidden="true"><circle cx="56" cy="56" r="40" fill={assessment.tint} /><circle cx="56" cy="56" r={radius} fill="none" stroke="#e2e8f0" strokeWidth="6" strokeDasharray="221.48 295.31" transform="rotate(135 56 56)" />
        {present && <circle cx="56" cy="56" r={radius} fill="none" stroke={assessment.color} strokeWidth="6" strokeLinecap="round" strokeDasharray={`${position == null ? 221.48 : position * 221.48} 295.31`} transform="rotate(135 56 56)" opacity={position == null ? 0.5 : 1} />}
        {present && position != null && <circle cx={56 + radius * Math.cos(markerAngle)} cy={56 + radius * Math.sin(markerAngle)} r="4.5" fill={assessment.color} stroke="white" strokeWidth="2" />}
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 px-3 pb-2"><strong style={{ color: assessment.color }} className={`${compact?'text-sm':present && format(value!).length > 7 ? 'text-base' : 'text-2xl'} font-extrabold leading-none`}>{present ? format(value!) : '—'}</strong>{present && unit && !compact && <small className="text-xs text-slate-600">{unit}</small>}<span style={{ color: assessment.color, display:compact?'none':undefined }} className="flex max-w-[102px] items-center justify-center gap-1 text-[11px] font-extrabold leading-tight"><span aria-hidden="true">{assessment.symbol}</span>{assessment.label}</span></span>
      {canInspect && <CircleHelp size={15} className="absolute bottom-0 left-1/2 -translate-x-1/2 text-slate-500" aria-hidden="true" />}
    </button>
    {!compact && rangeText && <span className="block text-[10px] tabular-nums text-slate-600">{scale?.kind === 'observed' ? 'Đã đo: ' : 'Thang: '}{rangeText}</span>}
    {present && nutrient && <span className="mt-1 block text-[10px] text-slate-500">Chưa rõ đơn vị</span>}
    {!compact && count != null && count > 0 && <span className="mt-1 block text-[10px] text-slate-500">{count} mẫu</span>}
  </div>;
}
