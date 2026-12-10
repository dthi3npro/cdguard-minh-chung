import React, { useMemo, useState } from 'react';
import type { Garden } from '../types';
import type { DetailedMeasurement, TreeLocation } from '../services/roomStorageService';
import type { CareStage } from '../alerts/types';
import { effectiveTreeGarden } from '../services/treeCareContext';
import { scopedTreeMeasurements } from '../services/gardenLayout';
import { careColor } from '../config/gardenTreeVisuals';
import { gardenCareRows, careGroups } from './GardenCareMap';
import { ChecklistDetails } from './ChecklistDetails';
import { TreeSoilCareChecklist } from './TreeSoilCareChecklist';

/** Tab Giải pháp của mục Chăm sóc: việc chăm sóc đất theo từng cây (ẩm, EC), tách khỏi Giải pháp CRS. */
export function CareSolutionsTab({ garden, trees, records, tree, initialTreeId }: { garden: Garden; trees: TreeLocation[]; records: DetailedMeasurement[]; tree?: TreeLocation; initialTreeId?: string }) {
  const rows = useMemo(() => gardenCareRows(garden, trees, records), [garden, trees, records]);
  const [chosen, setChosen] = useState(initialTreeId ?? '');
  const target = tree ?? trees.find(t => t.id === chosen) ?? rows[0]?.tree;
  if (!target) return <p className="rounded-xl border p-3">Vườn chưa có cây.</p>;
  const g = effectiveTreeGarden(garden, target);
  return <section id="tree-step-guidance" className="space-y-3" aria-label="Việc chăm sóc theo cây">
    {!tree && <div className="flex rounded-xl border border-emerald-200 bg-white">
      <ChecklistDetails title="Tóm tắt chăm sóc toàn vườn" label={`Chọn nhanh · ${target.name}`}>
        <p>{careGroups(rows).map(x => `${x.trees.length} cây ${x.label.toLowerCase()}`).join(' · ')}.</p>
        <div className="cdg-section-tabs" role="group" aria-label="Chọn nhanh cây cần chăm sóc">{rows.slice(0, 6).map(r => {
          const c = careColor(r.status.severity);
          return <button type="button" key={r.tree.id} aria-pressed={target.id === r.tree.id} className="cdg-secondary-button"
            onClick={e => { e.currentTarget.closest('dialog')?.close(); setChosen(r.tree.id); }}><i aria-hidden="true" className="mr-1 inline-block size-2 rounded-full" style={{ background: c.color }}/>{r.tree.name} · {r.status.label}</button>;
        })}</div>
      </ChecklistDetails>
    </div>}
    <React.Fragment key={target.id}><TreeSoilCareChecklist garden={g} treeId={target.id} treeName={target.name} records={scopedTreeMeasurements(records, garden.id, target.id)} stage={g.careProfile?.stage as CareStage | undefined} /></React.Fragment>
  </section>;
}
