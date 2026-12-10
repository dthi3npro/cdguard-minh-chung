import React, { useEffect, useMemo, useState } from 'react';
import type { Garden } from '../types';
import type { DetailedMeasurement, TreeLocation } from '../services/roomStorageService';
import { forecastTreeCrs, fmt, actionScenario, PH_CRS25, type PhGain, type ActionScenario } from '../services/crsForecast';
import { treeHistoryInsight } from '../services/treeHistoryInsight';
import { VERIFIED_PH_GAIN } from '../services/solutionDecision';
import { fieldJournal } from '../services/fieldJournalService';
import { crsResearchBand } from '../utils/cdResearchModel';

const vi = (n: number, d = 2) => n.toLocaleString('vi-VN', { maximumFractionDigits: d });
const after = (ms: number) => { const m = ms / (30 * 86_400_000); return m < 1 ? `${Math.max(1, Math.round(m * 30 / 7))} tuần` : m < 12 ? `${Math.round(m)} tháng` : `${vi(m / 12, 1)} năm`; };
const span = (x: { early: number | null; late: number | null } | null, start: number) => !x || x.early === null ? null
  : x.late === null ? `từ khoảng ${after(x.early - start)} sau khi làm; nếu pH chỉ tăng ít thì có thể chưa tới trong 2 năm`
  : after(x.early - start) === after(x.late - start) ? `khoảng ${after(x.early - start)} sau khi làm` : `khoảng ${after(x.early - start)} đến ${after(x.late - start)} sau khi làm`;
function ActionScenarioView({ s }: { s: ActionScenario }) {
  const r = (v: number | null) => v === null ? '–' : String(Math.round(v));
  const b50 = span(s.below50, s.startAt), b25 = span(s.below25, s.startAt);
  return <div className="space-y-2 rounded-xl border border-emerald-200 bg-white p-3" data-crs-action-scenario>
    <h4 className="font-bold">Nếu làm theo Giải pháp</h4>
    <p className="text-sm">CRS hiện khoảng <b>{r(s.baseCrs)}</b> (pH {vi(s.basePh)}). Ước pH tăng thêm <b>{vi(s.gain.low, 1)}–{vi(s.gain.high, 1)}</b>, theo {s.gain.basis}.</p>
    <div className="space-y-1" role="list">{s.points.map(p => <div role="listitem" key={p.day} className="flex items-center gap-2 text-xs">
      <span className="w-16 shrink-0 font-bold">{p.day < 365 ? `${Math.round(p.day / 30)} tháng` : '1 năm'}</span>
      <span className="relative h-4 flex-1 rounded-full bg-slate-100">
        {p.crsBest !== null && <span className="absolute inset-y-0 rounded-full bg-emerald-600/70" style={{ left: `${p.crsBest}%`, width: `${Math.max(2, (p.crsWorst ?? p.crsBest) - p.crsBest)}%` }} />}
      </span>
      <span className="w-20 shrink-0 text-right"><b>{r(p.crsBest)}–{r(p.crsWorst)}</b></span>
    </div>)}</div>
    {b50 && <p className="text-sm">Xuống dưới 50: <b>{b50}</b>.</p>}
    {b25 && <p className="text-sm">Xuống mức Thấp (dưới 25): <b>{b25}</b>.</p>}
    {!b25 && s.baseCrs >= 25 && <p className="text-sm">Một đợt chưa đưa CRS xuống dưới 25; cần làm tiếp các mùa sau.</p>}
    <p className="text-[11px] text-slate-500">Tính từ ngày bạn thực sự làm, chỉ qua pH (chưa tính lượng vôi cụ thể vào CRS). Lần đo sau khi làm sẽ thay khoảng này bằng số thật của cây.</p>
  </div>;
}
const label = (d: number) => d === 0 ? 'Mốc' : d < 60 ? `Ngày ${d}` : d < 365 ? `${Math.round(d / 30)} tháng` : `${d / 365} năm`;

/** Dự báo CRS theo thời gian + hẹn đo lại. Kịch bản có giả định, hiển thị kèm dải sai số pH. */
export function TreeCrsForecast({ garden, tree, records, u = 0.3 }: { garden: Garden; tree: TreeLocation; records: DetailedMeasurement[]; u?: number }) {
  const [rev, setRev] = useState(0);
  useEffect(() => fieldJournal.subscribe(() => setRev(n => n + 1)), []);
  const f = useMemo(() => forecastTreeCrs(garden, tree.id, records, Date.now(), u), [garden, tree.id, records, u]);
  const key = `crs-recheck:${tree.id}:${f.nextCheckAt ? fmt(f.nextCheckAt) : ''}`;
  const booked = useMemo(() => fieldJournal.listTasks(garden.id).find(t => t.recommendationKey === key && t.status === 'todo'), [garden.id, key, rev]);
  const book = () => {
    if (!f.nextCheckAt) return;
    fieldJournal.addTask({ gardenId: garden.id, treeId: tree.id, title: `Đo lại 4 góc ${tree.name}`, detail: f.nextCheckReason, dueAt: f.nextCheckAt, source: 'ai', recommendationKey: key });
  };
  if (f.mode === 'insufficient') return null;
  const now = Date.now();
  const gain = useMemo<PhGain>(() => {
    let notes: ReturnType<typeof fieldJournal.listNotes> = []; try { notes = fieldJournal.listNotes(garden.id); } catch { /* Không có nhật ký vẫn dự báo được. */ }
    const resp = treeHistoryInsight(garden, tree.id, records, notes, now).limeResponse;
    return resp && resp.delta >= 0.1 ? { low: Math.max(0.1, resp.delta * 0.8), high: resp.delta * 1.2, basis: `mức cây này đã lên sau đợt vôi trước (+${vi(resp.delta)} pH)`, personal: true }
      : { low: VERIFIED_PH_GAIN.low, high: VERIFIED_PH_GAIN.high, basis: VERIFIED_PH_GAIN.basis.replace(/^mức pH tăng 0,4–0,9 đã đo ở /, '') , personal: false };
  }, [garden, tree.id, records, rev]);
  const scenario = useMemo(() => actionScenario(f, gain, now), [f, gain]);
  return <section className="space-y-2 rounded-2xl border border-sky-200 bg-sky-50/60 p-3" aria-label="Dự báo CRS và hẹn đo lại" data-crs-forecast={f.mode}>
    <h3 className="font-extrabold">Dự báo CRS và hẹn đo lại</h3>
    <p className="text-sm">{f.summary}</p>
    {f.points.length > 0 && scenario && <h4 className="text-sm font-bold">Nếu giữ nguyên, không làm gì</h4>}
    {f.points.length > 0 && <div className="space-y-1" role="list">
      {f.points.map(p => { const b = crsResearchBand(p.crs); return <div role="listitem" key={p.day} className="flex items-center gap-2 text-xs">
        <span className="w-16 shrink-0 font-bold">{label(p.day)}</span>
        <span className="relative h-4 flex-1 rounded-full bg-white">
          {p.crsLow !== null && <span className="absolute inset-y-0 rounded-full opacity-30" style={{ left: `${p.crsLow}%`, width: `${Math.max(1, (p.crsHigh ?? 100) - p.crsLow)}%`, background: b.color }} />}
          {p.crs !== null && <span className="absolute inset-y-0 rounded-full" style={{ width: `${Math.max(2, p.crs)}%`, background: b.color }} />}
        </span>
        <span className="w-20 shrink-0 text-right"><b>{p.crs === null ? '–' : Math.round(p.crs)}</b> <span className="text-slate-500">pH {p.ph.toFixed(2).replace('.', ',')}</span></span>
      </div>; })}
    </div>}
    {(f.crossBelow50At || f.crossBelow25At) && <p className="text-sm">
      {f.crossBelow50At && <>CRS dự kiến xuống dưới 50 khoảng <b>{fmt(f.crossBelow50At)}</b>. </>}
      {f.crossBelow25At && <>Xuống mức thấp (&lt; 25) khoảng <b>{fmt(f.crossBelow25At)}</b>.</>}
    </p>}
    {f.relimeAt && <p className="text-sm">pH dự kiến xuống dưới 5,53 (CRS lên lại mức Vừa) khoảng <b>{fmt(f.relimeAt)}</b>: xem lại nhu cầu vôi trước mốc này.</p>}
    {scenario && <ActionScenarioView s={scenario} />}
    {scenario && f.mode === 'lime_no_rise' && <p className="text-sm text-amber-900">Đợt vôi trước chưa thấy pH cây này tăng, nên khoảng trên lấy theo thí nghiệm ĐBSCL. Kiểm tra vùng rải và cách đo trước khi bón đợt mới.</p>}
    {scenario && <p className="text-sm">Muốn CRS dưới 25 cần pH khoảng <b>{vi(PH_CRS25)}</b>. Lượng vôi và phân cho cây này xem ở mục Giải pháp.</p>}
    {f.nextCheckAt && <div className="rounded-xl bg-white p-2 text-sm">
      <p>Hẹn đo lại: <b>{fmt(f.nextCheckAt)}</b> · {f.nextCheckReason}</p>
      {booked ? <p className="mt-1 text-xs font-bold text-emerald-800">Đã thêm vào việc cần làm.</p>
        : <button type="button" className="cdg-secondary-button mt-2 w-full" onClick={book}>Thêm lịch đo lại vào việc cần làm</button>}
    </div>}
    <p className="text-[11px] text-slate-500">{f.assumptions}</p>
  </section>;
}
