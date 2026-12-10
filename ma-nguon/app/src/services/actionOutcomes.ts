import type { Garden } from '../types';
import type { DetailedMeasurement, TreeLocation } from './roomStorageService';
import type { FieldNote } from './fieldJournalService';
import { treeSessions, type TreeSession } from './crsForecast';
import { crsFromPH } from '../utils/cdResearchModel';
import { effectiveTreeGarden } from './treeCareContext';

/**
 * Trước / sau xử lý: so phiên đo của chính cây trước ngày làm và sau ngày làm.
 * Vôi cần khoảng 14 ngày để phản ứng nên "sau" của bón vôi là phiên đầu tiên từ ngày 14; việc khác là phiên đầu tiên sau ngày làm.
 * CRS ở đây tính theo pH (nhánh pH của mô hình) để so trước/sau cùng một thước đo; đây là quan sát, không phải thí nghiệm có đối chứng.
 */
export interface OutcomePoint { at: number; ph: number; crs: number | null }
export interface ActionOutcome { noteId: string; treeId: string; treeName: string; at: number; group: string; label: string; before: OutcomePoint | null; after: OutcomePoint | null; waitUntil: number | null }
const DAY = 86_400_000;
const point = (s: TreeSession): OutcomePoint => { const c = crsFromPH(s.ph); return { at: s.at, ph: s.ph, crs: c === null ? null : Math.max(0, Math.min(100, c)) }; };
const KIND: Record<string, string> = { lime: 'Bón vôi', drainage: 'Khơi thoát nước' };

function groupOf(n: FieldNote): { group: string; label: string; lime: boolean } | null {
  const text = n.text.replace(/^Đã làm:\s*/, '').split(' · ')[0].trim();
  if (n.solutionAction && KIND[n.solutionAction.kind]) return { group: KIND[n.solutionAction.kind], label: text, lime: n.solutionAction.kind === 'lime' };
  if (n.careAction) return { group: text, label: text, lime: false };
  return null;
}
export function actionOutcomes(garden: Garden, trees: TreeLocation[], records: DetailedMeasurement[], notes: FieldNote[], now = Date.now()): ActionOutcome[] {
  const names = new Map(trees.map(t => [t.id, t]));
  const sessions = new Map<string, TreeSession[]>();
  const seen = new Set<string>();
  const out: ActionOutcome[] = [];
  for (const n of [...notes].sort((a, b) => b.createdAt - a.createdAt)) {
    const tree = n.treeId ? names.get(n.treeId) : undefined; const g = groupOf(n);
    if (!tree || !g || n.gardenId !== garden.id) continue;
    const dup = `${tree.id}:${g.group}:${new Date(n.createdAt).toISOString().slice(0, 10)}`; if (seen.has(dup)) continue; seen.add(dup);
    if (!sessions.has(tree.id)) sessions.set(tree.id, treeSessions(effectiveTreeGarden(garden, tree), tree.id, records, now));
    const s = sessions.get(tree.id)!;
    const before = [...s].reverse().find(x => x.at <= n.createdAt + DAY);
    const from = n.createdAt + (g.lime ? 14 : 1) * DAY;
    const after = s.find(x => x.at >= from);
    out.push({ noteId: n.id, treeId: tree.id, treeName: tree.name, at: n.createdAt, group: g.group, label: g.label,
      before: before ? point(before) : null, after: after ? point(after) : null, waitUntil: after ? null : from });
  }
  return out;
}
export interface OutcomeGroup { group: string; trees: number; measured: number; meanDeltaPh: number | null; meanDeltaCrs: number | null }
export function outcomeGroups(list: ActionOutcome[]): OutcomeGroup[] {
  const map = new Map<string, ActionOutcome[]>();
  for (const o of list) map.set(o.group, [...(map.get(o.group) ?? []), o]);
  return [...map].map(([group, xs]) => {
    const done = xs.filter(x => x.before && x.after);
    const mean = (v: number[]) => v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
    return { group, trees: new Set(xs.map(x => x.treeId)).size, measured: done.length,
      meanDeltaPh: mean(done.map(x => x.after!.ph - x.before!.ph)),
      meanDeltaCrs: mean(done.filter(x => x.after!.crs !== null && x.before!.crs !== null).map(x => x.after!.crs! - x.before!.crs!)) };
  }).sort((a, b) => b.measured - a.measured || b.trees - a.trees);
}
