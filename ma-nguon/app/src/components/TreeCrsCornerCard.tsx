import React, { useEffect, useMemo, useState } from 'react';
import type { Garden } from '../types';
import type { DetailedMeasurement, TreeLocation } from '../services/roomStorageService';
import { treeCrsFromCorners, type CornerPoint } from '../services/treeCornerAggregate';
import { appliedLimeL, crsIntervalForTree, formatCrsInterval, plannedLimeL, treeFollowUps } from '../services/treeFollowUp';
import { fieldJournal } from '../services/fieldJournalService';
import { crsResearchBand } from '../utils/cdResearchModel';
import { TreeCrsForecast } from './TreeCrsForecast';
import { TreeActionOutcomes } from './ActionOutcomes';
import { RecheckResultCard } from './RecheckResultCard';
import { phUncertaintyFor } from '../services/treeCornerAggregate';

const num = (x: number | null | undefined, d = 2) => x == null ? '–' : x.toLocaleString('vi-VN', { maximumFractionDigits: d });
const CORNER_STYLE: Record<CornerPoint['status'], string> = {
  ok: 'border-emerald-300 bg-emerald-50 text-emerald-950',
  outlier: 'border-amber-400 bg-amber-50 text-amber-950',
  quality: 'border-purple-300 bg-purple-50 text-purple-950',
  missing: 'border-dashed border-slate-300 bg-white text-slate-400',
};
const CORNER_LABEL: Record<CornerPoint['status'], string> = { ok: 'Dùng', outlier: 'Lệch – bỏ', quality: 'Lỗi đo – bỏ', missing: 'Chưa đo' };

/** CRS cấp cây, đối chiếu số đo và nhắc đo lại. */
export function TreeCrsCornerCard({ garden, tree, records, onMeasure }: {
  garden: Garden; tree: TreeLocation; records: DetailedMeasurement[];
  onMeasure?: () => void;
}) {
  const [notesRev, setNotesRev] = useState(0);
  useEffect(() => fieldJournal.subscribe(() => setNotesRev(n => n + 1)), []);
  const now = Date.now();
  const summary = useMemo(() => treeCrsFromCorners(garden, tree.id, records, now), [garden, tree.id, records]);
  const interval = crsIntervalForTree(summary);
  const follow = useMemo(() => treeFollowUps(garden, tree.id, fieldJournal.listNotes(garden.id), records, now)[0], [garden, tree.id, records, notesRev]);
  const crs = summary.index?.analysis?.crsRaw ?? null;
  const band = crsResearchBand(crs);
  const worstCrs = summary.worstIndex?.analysis?.crsRaw ?? null;
  const worstBand = crsResearchBand(worstCrs);
  const [lime, setLime] = useState({ kg: '', r1: '', r2: '', depth: '10' });
  const plan = [lime.kg, lime.r1, lime.r2, lime.depth].every(v => v.trim() !== '')
    ? plannedLimeL({ amountPerTreeKg: +lime.kg.replace(',', '.'), ringInnerM: +lime.r1.replace(',', '.'), ringOuterM: +lime.r2.replace(',', '.'), mixDepthCm: +lime.depth.replace(',', '.') }) : null;
  const applied = appliedLimeL(garden, now);

  if (!summary.corners.some(c => c.status !== 'missing')) return <section className="cdg-tree-crs-card rounded-3xl border border-emerald-200 bg-white p-4" aria-label="CRS của cây">
    <p className="text-sm text-slate-500">{tree.name}</p>
    <h2 className="mt-1 text-xl font-extrabold">Chưa có số đo 4 góc</h2>
    <p className="mt-1 text-sm">Đo đủ 4 góc quanh tán (hoặc nhập pH tay) để app tính CRS của cây.</p>
    {onMeasure && <button type="button" className="cdg-primary-button mt-3 w-full" onClick={onMeasure}>Đo cây này</button>}
  </section>;

  return <section className="cdg-tree-crs-card space-y-3 rounded-3xl border border-emerald-200 bg-white p-4" aria-label="CRS của cây từ 4 góc">
    <header className="flex items-start gap-3">
      <div className="grid h-20 w-20 shrink-0 place-items-center rounded-2xl text-white" style={{ background: band.color }} aria-label={`CRS ${num(crs, 0)}`}>
        <span className="text-3xl font-black leading-none">{crs === null ? '–' : Math.round(Math.max(0, Math.min(100, crs)))}</span>
        <span className="-mt-3 text-[10px] font-bold opacity-90">/100</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xs text-slate-500">{tree.name} · CRS cấp cây</p>
        <p className="text-lg font-extrabold" style={{ color: band.color }}>{band.label}</p>
        {interval && <p className="text-sm" data-crs-interval>Dải CRS theo sai số đo: <b>{formatCrsInterval(interval)}</b> <span className="text-slate-500">(pH ±{num(interval.u, 1)})</span></p>}
        <p className="text-xs text-slate-500">pH đại diện {num(summary.representativePh)} · trung vị {summary.used}/4 góc{summary.index?.analysis?.L ? ` · có vôi (L = ${num(summary.index.analysis.L, 1)})` : ''}</p>
      </div>
    </header>
    {summary.index?.analysis?.phExtrapolated && <p className="rounded-xl bg-slate-100 p-2 text-xs">pH ngoài miền hiệu chỉnh 4,445–7,565: CRS chỉ để tham khảo xu hướng.</p>}

    <RecheckResultCard garden={garden} tree={tree} records={records} now={now} />
    {onMeasure && <button type="button" className="cdg-secondary-button w-full" onClick={onMeasure}>Đo lại cây này</button>}

    <div className="grid grid-cols-4 gap-2" role="list" aria-label="4 góc đo">
      {summary.corners.map(c => <div role="listitem" key={c.corner} className={`rounded-2xl border p-2 text-center ${CORNER_STYLE[c.status]}`} title={c.note}>
        <p className="text-[11px] font-bold">Góc {c.corner}</p>
        <p className="text-base font-black">{c.ph === null ? '–' : num(c.ph)}</p>
        <p className="text-[10px]">{CORNER_LABEL[c.status]}</p>
      </div>)}
    </div>
    {summary.corners.some(c => c.status === 'outlier' || c.status === 'quality') && <p className="text-xs text-slate-600">Góc bị bỏ: {summary.corners.filter(c => c.status === 'outlier' || c.status === 'quality').map(c => `góc ${c.corner} (${c.note})`).join('; ')}. Lau đầu dò và đo lại góc này.</p>}
    {summary.worstCorner !== null && worstCrs !== null && crs !== null && worstCrs - crs >= 10 && <p className="rounded-xl border border-orange-200 bg-orange-50 p-2 text-sm">Góc {summary.worstCorner} chua hơn (pH {num(summary.worstPh)}, CRS {Math.round(Math.min(100, worstCrs))} · {worstBand.label.toLowerCase()}). Ưu tiên chăm sóc góc này.</p>}

    {follow && follow.state !== 'compared' && <div className={`rounded-2xl border p-3 text-sm ${follow.state === 'overdue' ? 'border-red-200 bg-red-50' : follow.state === 'due' ? 'border-amber-200 bg-amber-50' : 'border-slate-200 bg-slate-50'}`} data-follow-up={follow.state}>
      <p className="font-bold">Nhắc đo lại</p>
      <p>{follow.message}</p>
    </div>}

    <details className="rounded-2xl border border-slate-200 p-3">
      <summary className="cursor-pointer font-bold">Dự báo và lịch sử xử lý</summary>
      <TreeCrsForecast garden={garden} tree={tree} records={records} u={phUncertaintyFor(summary.phSource)} />
      <TreeActionOutcomes garden={garden} tree={tree} records={records} />
    </details>

    <details className="rounded-2xl border border-slate-200 p-3">
      <summary className="cursor-pointer font-bold">Máy tính vôi (L dự kiến)</summary>
      <p className="mt-1 text-xs text-slate-600">Nhập kế hoạch của bạn để xem L. Đây không phải liều khuyến nghị; lượng vôi cần dựa trên nhu cầu vôi của đất.</p>
      <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
        {([['kg', 'Vôi mỗi gốc (kg)'], ['r1', 'Vành trong r1 (m)'], ['r2', 'Vành ngoài r2 (m)'], ['depth', 'Độ sâu xới (cm)']] as const).map(([k, label]) =>
          <label key={k} className="flex flex-col gap-1"><span className="text-xs">{label}</span>
            <input inputMode="decimal" className="rounded-xl border px-2 py-2" value={lime[k]} onChange={e => setLime(v => ({ ...v, [k]: e.target.value }))} /></label>)}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-xl bg-sky-50 p-2"><p className="text-xs">L dự kiến</p><p className="font-black">{plan?.ok ? num(plan.L, 1) : '–'}</p>{plan && !plan.ok && <p className="text-[11px]">{plan.reason}</p>}{plan?.ok && plan.overExperimentMax && <p className="text-[11px] text-orange-700">Vượt mức vôi cao nhất của thí nghiệm.</p>}</div>
        <div className="rounded-xl bg-emerald-50 p-2"><p className="text-xs">L đợt đã bón</p><p className="font-black">{applied.L === null ? '0' : num(applied.L, 1)}</p><p className="text-[11px]">{applied.label}</p></div>
      </div>
    </details>
    <p className="text-[11px] text-slate-500">CRS là chỉ số sàng lọc nguy cơ Cd linh động theo mô hình cd-ph-power-v3, không phải số đo Cd.</p>
  </section>;
}
