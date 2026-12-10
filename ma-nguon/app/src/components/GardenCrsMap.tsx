import React, { useMemo } from 'react';
import type { Garden } from '../types';
import type { DetailedMeasurement, TreeLocation } from '../services/roomStorageService';
import { treeCrsFromCorners, treeLevelReading } from '../services/treeCornerAggregate';
import { choosePrioritySolution } from '../services/solutionDecision';
import type { CareStage } from '../alerts/types';
import { SolutionIconBadge } from './SolutionIconBadge';
import { effectiveTreeGarden } from '../services/treeCareContext';
import { crsResearchBand } from '../utils/cdResearchModel';
import { GardenGrid } from './GardenGrid';
import { GardenActionOutcomes } from './ActionOutcomes';

/** Bản đồ CRS: dùng đúng sơ đồ vườn (cùng lưới, cùng vị trí cây), màu theo CRS cấp cây. Ngay dưới là giải pháp của cây cần chú ý nhất. */
export function GardenCrsMap({ garden, trees, records, onSelect }: { garden: Garden; trees: TreeLocation[]; records: DetailedMeasurement[]; onSelect: (treeId: string) => void }) {
  const now = Date.now();
  const summaries = useMemo(() => trees.map(tree => ({ tree, s: treeCrsFromCorners(garden, tree.id, records, now) })), [garden, trees, records]);
  const treeCrs = useMemo(() => new Map(summaries.map(({ tree, s }) => [tree.id, s.index?.analysis?.crsRaw ?? null])), [summaries]);
  const ranked = summaries.filter(x => x.s.index?.analysis?.crsRaw != null).sort((a, b) => b.s.index!.analysis!.crsRaw! - a.s.index!.analysis!.crsRaw!);
  const top = ranked[0];
  const plan = useMemo(() => {
    if (!top) return null;
    const treeRecords = records.filter(r => r.spotId === top.tree.id);
    const g = effectiveTreeGarden(garden, top.tree);
    const worst = treeLevelReading(g, top.tree.id, treeRecords, now)?.reading;
    return choosePrioritySolution({ garden: g, tree: top.tree, reading: worst, history: treeRecords, notes: [], stage: (top.tree.careStage ?? g.careProfile?.stage ?? 'unknown') as CareStage, standingWater: false, now });
  }, [top?.tree.id, records, garden]);
  if (!trees.length) return null;
  const task = plan && plan.case !== 'no-ph' ? plan : null;
  const topCrs = top?.s.index?.analysis?.crsRaw ?? null, band = crsResearchBand(topCrs);
  return <section className="space-y-3" aria-label="Bản đồ CRS của vườn">
    {top && <article className="rounded-3xl border-2 p-4" style={{ borderColor: band.color }} aria-label="Giải pháp ưu tiên của vườn">
      <p className="text-xs font-bold text-slate-500">Việc nên làm trước trong vườn</p>
      <p className="mt-1 text-lg font-extrabold">{top.tree.name} · CRS {Math.round(Math.min(100, topCrs!))} <span style={{ color: band.color }}>({band.label.toLowerCase()})</span></p>
      {task ? <>
        <p className="mt-2 text-sm"><b>Kế hoạch mức {task.crsBand.label}:</b> {task.crsBand.plan}</p>
        <div className="mt-2 flex items-center gap-2"><SolutionIconBadge icon={task.icon} /><p className="font-bold">{task.title}</p></div>
        <ol className="mt-1 list-decimal space-y-1 pl-5 text-sm">{task.steps.slice(0, 3).map((step, i) => <li key={i}>{step.what}</li>)}</ol>
      </> : <p className="mt-2 text-sm">Chưa đủ số pH để chọn việc cho cây này.</p>}
      <button type="button" className="cdg-primary-button mt-3 w-full" onClick={() => onSelect(top.tree.id)}>Mở {top.tree.name} để làm theo →</button>
    </article>}
    <GardenGrid garden={garden} trees={trees} records={records} treeCrs={treeCrs} readOnly title="Bản đồ CRS" onSelect={onSelect} onAdd={() => {}} />
    <GardenActionOutcomes garden={garden} trees={trees} records={records} />
  </section>;
}
