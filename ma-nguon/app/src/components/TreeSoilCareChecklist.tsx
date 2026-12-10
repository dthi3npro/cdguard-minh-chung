import React, { useEffect, useMemo, useState } from 'react';
import type { Garden } from '../types';
import type { DetailedMeasurement } from '../services/roomStorageService';
import type { CareStage } from '../alerts/types';
import { afterTick, formatSoilValue, treeCareStatus, treeSoilCare, type SoilCareItem, type SoilStatus } from '../services/treeSoilCare';
import { SolutionIconBadge } from './SolutionIconBadge';
import { careTicks, setCareTick } from '../services/careTicks';
import { fieldJournal } from '../services/fieldJournalService';

const dd = (t: number) => { const d = new Date(t); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`; };
const TONE: Record<SoilStatus, string> = { ok: 'bg-emerald-100 text-emerald-900', low: 'bg-amber-100 text-amber-900', high: 'bg-amber-100 text-amber-900',
  'very-low': 'bg-rose-100 text-rose-900', 'very-high': 'bg-rose-100 text-rose-900', info: 'bg-slate-100 text-slate-700', missing: 'bg-slate-100 text-slate-600' };
const WORD: Record<SoilStatus, string> = { ok: 'Đạt', low: 'Thấp', high: 'Cao', 'very-low': 'Rất thấp', 'very-high': 'Rất cao', info: 'Theo dõi', missing: 'Chưa có' };

/** Checklist chăm sóc đất tối ưu theo lịch sử đo của từng cây (pH, ẩm, EC, nhiệt độ). */
export function TreeSoilCareChecklist({ garden, treeId, treeName, records, stage, now }: { garden: Garden; treeId: string; treeName?: string; records: DetailedMeasurement[]; stage?: CareStage; now?: number }) {
  const items = useMemo(() => treeSoilCare(garden, treeId, records, { stage, now }), [garden, treeId, records, stage, now]);
  const [rev, setRev] = useState(0), [error, setError] = useState('');
  useEffect(() => fieldJournal.subscribe(() => setRev(n => n + 1)), []);
  void rev;
  const ticks = careTicks(garden.id, treeId, 'soil-care');
  const completed = (item: SoilCareItem) => {
    const tick = ticks.get(item.metric);
    return !!tick && tick.careAction?.status === item.status && tick.createdAt >= (item.sessions.at(-1)?.at ?? 0);
  };
  const toggle = (item: SoilCareItem, on: boolean) => {
    try {
      setCareTick({ gardenId: garden.id, treeId, source: 'soil-care', id: item.metric, label: item.title, status: item.status,
        afterReadingAt: item.sessions.at(-1)?.at }, on);
      setError('');
    } catch (e) { setError((e as Error).message); }
  };
  const checkable = items.filter(i => i.checkable), good = checkable.filter(i => i.status === 'ok').length;
  const doneCount = checkable.filter(completed).length;
  const priority = treeCareStatus(items).item;
  const actions = checkable.filter(item => item.status !== 'ok' || ticks.has(item.metric));
  const ordered = priority && actions.includes(priority) ? [priority, ...actions.filter(item => item !== priority)] : actions;
  return <section className="space-y-2 rounded-2xl border border-emerald-200 bg-white p-2.5" aria-label="Checklist chăm sóc đất" data-tree-soil-care>
    <header className="flex items-center justify-between gap-2 px-1">
      <h3 className="font-extrabold">Chăm sóc đất{treeName ? ` · ${treeName}` : ''}</h3>
      <span className="shrink-0 text-xs font-bold text-emerald-800" data-soil-care-count>Đạt {good}/{checkable.length} · Đã làm {doneCount}</span>
    </header>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {!ordered.length&&<p className="px-1 text-sm text-slate-600">{checkable.length?'Giữ cách chăm hiện tại.':'Chưa có số ẩm hoặc EC của cây này.'}</p>}
    <ul className="space-y-2">{ordered.map(item => {
      const tick = ticks.get(item.metric), on = completed(item), after = tick ? afterTick(item, tick.createdAt) : null;
      return <li key={item.metric} data-soil-metric={item.metric} className={`space-y-2 rounded-xl border p-3 text-sm leading-relaxed [overflow-wrap:anywhere] ${on ? 'border-emerald-300 bg-emerald-50' : 'border-emerald-100'}`}>
        <div className="flex items-center gap-2">
          <span aria-hidden="true"><SolutionIconBadge icon={item.icon} size="sm"/></span>
          <div className="min-w-0 flex-1">
            <h4 className="font-extrabold">{item.title}</h4>
            <p className="text-xs text-slate-700">{item.label}{item.value !== null && ` · ${formatSoilValue(item, item.value)}`}</p>
          </div>
          <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${TONE[item.status]}`} data-soil-status={item.status}>{WORD[item.status]}</span>
          {item.status !== 'ok' && <label className="-mr-2 grid min-h-11 min-w-11 shrink-0 cursor-pointer place-items-center">
            <input type="checkbox" aria-label={`Đã làm: ${item.title}`} className="size-5 accent-emerald-800" checked={on} onChange={e => toggle(item, e.target.checked)} />
          </label>}
        </div>
          <p data-soil-action>{item.action}</p>
          {item.repeat && item.repeat.out >= 2 && <p className="font-semibold text-amber-800" data-soil-repeat>Lệch dải ở {item.repeat.out}/{item.repeat.of} lần gần nhất.</p>}
          {tick && after && <p className={after.fixed ? 'text-emerald-800' : 'text-amber-800'} data-soil-after>Sau khi làm ({dd(tick.createdAt)}), lần đo {dd(after.at)}: {formatSoilValue(item, after.value)} · {after.fixed ? 'đã về dải tốt' : 'còn lệch, có việc cần làm tiếp'}</p>}
          {tick && on && !after && <p className="font-semibold text-emerald-800">Đã ghi nhật ký ngày {dd(tick.createdAt)}</p>}
          {item.sources.length > 0 && <p className="text-xs text-slate-600" data-soil-sources>Nguồn: {item.sources.map((source, i) => <React.Fragment key={source.url + i}>{i > 0 && ' · '}{source.url ? <a className="underline" href={source.url} target="_blank" rel="noreferrer" title={source.scope}>{source.title}</a> : source.title}</React.Fragment>)}{item.rule && <> · ngưỡng theo ma trận chăm sóc của app ({item.rule})</>}</p>}
      </li>;
    })}</ul>
  </section>;
}
