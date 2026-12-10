import React, { useEffect, useMemo, useState } from 'react';
import type { Garden } from '../types';
import type { DetailedMeasurement, TreeLocation } from '../services/roomStorageService';
import { fieldJournal, type FieldNote } from '../services/fieldJournalService';
import { actionOutcomes, outcomeGroups } from '../services/actionOutcomes';

const vi = (n: number, d = 2) => n.toLocaleString('vi-VN', { maximumFractionDigits: d });
const dd = (t: number) => { const d = new Date(t); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`; };
const sign = (n: number, d = 2) => `${n >= 0 ? '+' : ''}${vi(n, d)}`;
function useNotes(gardenId: string) {
  const [rev, setRev] = useState(0);
  useEffect(() => fieldJournal.subscribe(() => setRev(n => n + 1)), []);
  return useMemo<FieldNote[]>(() => { try { return fieldJournal.listNotes(gardenId); } catch { return []; } }, [gardenId, rev]);
}
const NOTE = 'So phiên đo của chính cây trước và sau ngày làm (vôi tính từ ngày 14). Đây là quan sát ngoài vườn, không có đối chứng; CRS tính theo pH.';

/** Trước/sau xử lý của một cây. */
export function TreeActionOutcomes({ garden, tree, records }: { garden: Garden; tree: TreeLocation; records: DetailedMeasurement[] }) {
  const notes = useNotes(garden.id);
  const list = useMemo(() => actionOutcomes(garden, [tree], records, notes), [garden, tree, records, notes]);
  if (!list.length) return null;
  return <section className="space-y-2 rounded-2xl border border-violet-200 bg-white p-3 text-sm" aria-label="Trước và sau xử lý" data-action-outcomes>
    <h3 className="font-extrabold">Trước và sau xử lý</h3>
    <ul className="space-y-2">{list.slice(0, 6).map(o => <li key={o.noteId} className="rounded-xl bg-violet-50/60 p-2">
      <b>{o.label}</b> <span className="text-slate-600">· {dd(o.at)}</span>
      {o.before && o.after ? <span className="block">pH {vi(o.before.ph)} → {vi(o.after.ph)} (<b>{sign(o.after.ph - o.before.ph)}</b>){o.before.crs !== null && o.after.crs !== null && <> · CRS {Math.round(o.before.crs)} → {Math.round(o.after.crs)} (<b>{sign(o.after.crs - o.before.crs, 0)}</b>)</>}</span>
        : !o.before ? <span className="block text-slate-600">Chưa có lần đo trước ngày làm để so.</span>
        : <span className="block text-slate-600">Trước: pH {vi(o.before.ph)}{o.before.crs !== null ? `, CRS ${Math.round(o.before.crs)}` : ''}. Chờ lần đo từ {dd(o.waitUntil!)} để so.</span>}
    </li>)}</ul>
    <p className="text-[11px] text-slate-500">{NOTE}</p>
  </section>;
}
/** Hiệu quả các việc đã làm trong cả vườn, gộp theo việc. */
export function GardenActionOutcomes({ garden, trees, records }: { garden: Garden; trees: TreeLocation[]; records: DetailedMeasurement[] }) {
  const notes = useNotes(garden.id);
  const groups = useMemo(() => outcomeGroups(actionOutcomes(garden, trees, records, notes)), [garden, trees, records, notes]);
  if (!groups.length) return null;
  return <section className="space-y-2 rounded-2xl border border-violet-200 bg-white p-3 text-sm" aria-label="Hiệu quả việc đã làm trong vườn" data-garden-outcomes>
    <h3 className="font-extrabold">Hiệu quả việc đã làm trong vườn</h3>
    <table className="w-full text-left text-xs"><thead><tr className="text-slate-500"><th className="py-1">Việc</th><th>Cây</th><th>pH TB</th><th>CRS TB</th></tr></thead>
      <tbody>{groups.map(g => <tr key={g.group} className="border-t"><td className="py-1 pr-2 font-semibold">{g.group}</td><td>{g.measured}/{g.trees}</td>
        <td>{g.meanDeltaPh === null ? 'chờ đo' : sign(g.meanDeltaPh)}</td><td>{g.meanDeltaCrs === null ? 'chờ đo' : sign(g.meanDeltaCrs, 0)}</td></tr>)}</tbody></table>
    <p className="text-[11px] text-slate-500">"Cây" = số cây đã có số đo sau / số cây đã làm. {NOTE}</p>
  </section>;
}
