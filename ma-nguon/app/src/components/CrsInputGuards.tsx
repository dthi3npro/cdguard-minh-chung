import React, { useEffect, useState } from 'react';
import { crsInputGuards } from '../services/crsInputGuards';
import { careTicks, setCareTick } from '../services/careTicks';
import { fieldJournal } from '../services/fieldJournalService';
const day = (t: number) => { const d = new Date(t); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`; };
import { SolutionIconBadge } from './SolutionIconBadge';

/** Việc làm song song để CRS không tăng thêm (chặn Cd và clo đi vào vườn), có ô tick lưu theo cây. */
export function CrsInputGuards({ gardenId, treeId, stage, ph, now }: { gardenId: string; treeId?: string | null; stage?: string | null; ph?: number | null; now?: number }) {
  const guards = crsInputGuards({ stage, ph, now });
  const [rev, setRev] = useState(0);
  useEffect(() => fieldJournal.subscribe(() => setRev(n => n + 1)), []);
  const ticks = treeId ? careTicks(gardenId, treeId, 'crs-guard') : new Map();
  void rev;
  const [error, setError] = useState('');
  const toggle = (id: string, label: string, on: boolean) => {
    if (!treeId) return;
    try { setCareTick({ gardenId, treeId, source: 'crs-guard', id, label }, on); setError(''); } catch (e) { setError((e as Error).message); }
  };
  const done = (id: string) => ticks.get(id)?.createdAt as number | undefined;
  const count = guards.filter(g => done(g.id)).length;
  return <details className="cdg-disclosure bg-white" data-crs-input-guards>
    <summary className="flex items-center gap-2"><span className="flex -space-x-1">{guards.slice(0, 3).map(g => <React.Fragment key={g.id}><SolutionIconBadge icon={g.icon} size="sm" /></React.Fragment>)}</span><span className="flex-1">Làm kèm: giảm nguy cơ Cd ngoài CRS</span><span aria-live="polite" className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-bold ${count === guards.length ? 'bg-emerald-700 text-white' : 'bg-emerald-50 text-emerald-800'}`} data-guard-count>Đã làm {count}/{guards.length}</span></summary>
    <p className="mt-2 text-xs text-slate-600">CRS chỉ tính từ pH và đợt vôi đã bón. Các việc dưới đây chặn Cd và clo đi vào vườn, phần mà CRS không đo được; riêng phủ gốc giúp pH tăng nên CRS cũng giảm theo. Tick khi đã làm: app ghi vào nhật ký vườn của cây này. Không hứa giảm Cd trong trái.</p>
    {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    <ul className="mt-2 space-y-2">{guards.map(g => <li key={g.id} data-guard={g.id}>
      <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm leading-relaxed ${done(g.id) ? 'border-emerald-300 bg-emerald-50' : 'border-emerald-100'}`}>
        <SolutionIconBadge icon={g.icon} />
        <span className="min-w-0 flex-1"><b className="block text-base">{g.title}</b><span className="block">{g.doThis}</span><span className="block text-slate-600"><b>Vì sao:</b> {g.why}</span>
          {done(g.id) && <span className="block font-semibold text-emerald-800">Đã ghi nhật ký ngày {day(done(g.id)!)}</span>}
          <span className="mt-1 block text-xs text-slate-500">Độ chắc chắn: {g.evidence} · {g.sources.map((s, i) => <React.Fragment key={s.url}>{i > 0 && ' · '}<a className="underline" href={s.url} target="_blank" rel="noreferrer" title={s.scope} onClick={e => e.stopPropagation()}>{s.title.split(' · ')[0]}</a></React.Fragment>)}</span></span>
        <input type="checkbox" aria-label={`Đã làm: ${g.title}`} className="mt-1 size-6 shrink-0 accent-emerald-800" checked={!!done(g.id)} disabled={!treeId} onChange={e => toggle(g.id, g.title, e.target.checked)} />
      </label></li>)}</ul>
  </details>;
}
