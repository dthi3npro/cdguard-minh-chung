import React from 'react';
import type { Garden } from '../types';
import type { DetailedMeasurement, TreeLocation } from '../services/roomStorageService';
import { buildActionableCrsRemediation, SOLUTION_CARE_LABELS } from '../services/evidenceSolutions';
import { fieldJournal, type FieldNote } from '../services/fieldJournalService';

const n = (x: number | null) => x === null ? '—' : x.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
const date = (at: number) => new Date(at).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' });
/** Kết quả đo lại (chuyển từ màn Giải pháp sang Kết quả CRS): cùng cây, cùng góc, cùng cách đo. */
export function RecheckResultCard({ garden, tree, records, now = Date.now() }: { garden: Garden; tree: TreeLocation; records: DetailedMeasurement[]; now?: number }) {
  const latest = [...records].filter(r => r.spotId === tree.id).sort((a, b) => b.timestamp - a.timestamp)[0];
  if (!latest) return null;
  let notes: FieldNote[] = [];
  try { notes = fieldJournal.listNotes(garden.id); } catch { /* optional */ }
  const g = buildActionableCrsRemediation(garden, tree, latest, records, now, notes, true);
  const recheck = g?.recheck, logged = g?.loggedCare?.solutionAction?.kind;
  if (!g?.verified && !recheck && !logged) return null;
  return <section className="min-w-0 space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-sm" aria-label="Kết quả đo lại">
    <h4 className="font-extrabold">Kết quả đo lại{latest.corner ? ` · Góc ${latest.corner}` : ''}</h4>
    {recheck ? <>
      <p className="text-xs text-slate-700">{date(recheck.beforeAt)} → {date(recheck.afterAt)} · {recheck.days ? `${recheck.days} ngày` : 'dưới 1 ngày'}</p>
      <p>pH <b>{n(recheck.beforePh)} → {n(recheck.afterPh)}</b><br/>CRS <b>{n(recheck.beforeCrs)} → {n(recheck.afterCrs)}</b></p>
      {recheck.deltaCrs !== null ? <p className="font-bold">{recheck.deltaCrs === 0 ? 'CRS giữ nguyên.' : `${recheck.deltaCrs < 0 ? 'Giảm' : 'Tăng'} ${n(Math.abs(recheck.deltaCrs))} điểm CRS.`}</p>
        : <p className="text-xs">{recheck.beforeCrs !== null && recheck.afterCrs !== null && !recheck.sameL ? 'Hai lần dùng thông số vôi khác nhau. Hãy đối chiếu pH.' : 'Chưa đủ số liệu để so chênh lệch CRS.'}</p>}
      <p className="text-xs text-slate-700">Cùng góc và cách đo. CRS là điểm dự đoán từ số đo đất.</p>
    </> : <p>Để so sau một tháng, dùng cùng góc, độ sâu và cách đo như lần đầu.</p>}
    {logged && <p className="text-xs text-slate-600">Đã ghi: {SOLUTION_CARE_LABELS[logged]}.</p>}
  </section>;
}
