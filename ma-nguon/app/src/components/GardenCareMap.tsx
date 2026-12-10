import React, { useMemo } from 'react';
import type { Garden } from '../types';
import type { DetailedMeasurement, TreeLocation } from '../services/roomStorageService';
import type { CareStage } from '../alerts/types';
import { effectiveTreeGarden } from '../services/treeCareContext';
import { treeSoilCare, treeCareStatus, type TreeCareStatus } from '../services/treeSoilCare';
import { careColor } from '../config/gardenTreeVisuals';
import { GardenGrid } from './GardenGrid';
import { SolutionIconBadge } from './SolutionIconBadge';

export interface GardenCareRow { tree: TreeLocation; status: TreeCareStatus }
/** Cùng mức nặng thì xử lý theo thứ tự úng → mặn → khô → ẩm cao. */
const ORDER = ['Úng rễ', 'EC cao', 'Rất khô', 'Ẩm cao', 'Hơi khô', 'Ổn', 'Chưa có số ẩm/EC'];
const rank = (label: string) => { const i = ORDER.indexOf(label); return i < 0 ? ORDER.length : i; };
/** Xếp cây theo vấn đề chăm sóc: nặng trước, rồi theo tên. */
export function gardenCareRows(garden: Garden, trees: TreeLocation[], records: DetailedMeasurement[], now = Date.now()): GardenCareRow[] {
  return trees.map(tree => { const g = effectiveTreeGarden(garden, tree);
    return { tree, status: treeCareStatus(treeSoilCare(g, tree.id, records, { stage: g.careProfile?.stage as CareStage | undefined, now })) }; })
    .sort((a, b) => (b.status.severity ?? -1) - (a.status.severity ?? -1) || rank(a.status.label) - rank(b.status.label) || a.tree.name.localeCompare(b.tree.name, 'vi'));
}
/** Nhóm theo việc: "5 cây Hơi khô", "2 cây Úng rễ"… để làm theo đợt cho cả vườn. */
export function careGroups(rows: GardenCareRow[]) {
  const map = new Map<string, { label: string; severity: number | null; trees: TreeLocation[] }>();
  for (const r of rows) { const k = r.status.label; const g = map.get(k) ?? { label: k, severity: r.status.severity, trees: [] }; g.trees.push(r.tree); map.set(k, g); }
  return [...map.values()].sort((a, b) => (b.severity ?? -1) - (a.severity ?? -1) || rank(a.label) - rank(b.label));
}

/** Bản đồ chăm sóc: cùng sơ đồ vườn, màu theo sức khỏe đất (ẩm, EC), kèm việc cần làm trước và nhóm việc theo đợt. */
export function GardenCareMap({ garden, trees, records, onSelect }: { garden: Garden; trees: TreeLocation[]; records: DetailedMeasurement[]; onSelect: (treeId: string) => void }) {
  const rows = useMemo(() => gardenCareRows(garden, trees, records), [garden, trees, records]);
  if (!trees.length) return null;
  const top = rows.find(r => (r.status.severity ?? 0) > 0), groups = careGroups(rows);
  const tone = careColor(top?.status.severity ?? 0);
  return <section className="space-y-3" aria-label="Bản đồ chăm sóc của vườn" data-garden-care-map>
    {top?.status.item ? <article className="rounded-3xl border-2 p-4" style={{ borderColor: tone.color }} aria-label="Việc chăm sóc nên làm trước">
      <p className="text-xs font-bold text-slate-500">Việc chăm sóc nên làm trước</p>
      <div className="mt-1 flex items-start gap-3"><SolutionIconBadge icon={top.status.item.icon} size="lg" />
        <div className="min-w-0"><p className="text-lg font-extrabold">{top.tree.name} · <span style={{ color: tone.color }}>{top.status.label}</span>{top.status.detail ? ` (${top.status.detail})` : ''}</p>
          <p className="mt-1 text-sm"><b>Giải pháp:</b> {top.status.item.action}</p></div></div>
      <button type="button" className="cdg-primary-button mt-3 w-full" onClick={() => onSelect(top.tree.id)}>Mở {top.tree.name} để làm theo →</button>
    </article> : <p className="rounded-2xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">Chưa thấy cây nào úng, khô hay EC cao ở lần đo gần nhất.</p>}
    <div className="flex flex-wrap gap-2" aria-label="Nhóm việc theo đợt">{groups.map(g => { const c = careColor(g.severity as 0 | 1 | 2 | null);
      return <button type="button" key={g.label} className="rounded-full border px-3 py-1 text-sm font-semibold" style={{ borderColor: c.border, background: c.tint, color: c.color }} onClick={() => onSelect(g.trees[0].id)} data-care-group={g.label}>{g.trees.length} cây · {g.label}</button>; })}</div>
    <GardenGrid garden={garden} trees={trees} records={records} colorBy="care" readOnly title="Bản đồ chăm sóc" onSelect={onSelect} onAdd={() => {}} />
  </section>;
}
