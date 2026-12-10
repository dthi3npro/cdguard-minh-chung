import test from 'node:test';
import assert from 'node:assert/strict';
import { actionOutcomes, outcomeGroups } from '../src/services/actionOutcomes';
import type { DetailedMeasurement, TreeLocation } from '../src/services/roomStorageService';
import type { FieldNote } from '../src/services/fieldJournalService';
import type { Garden } from '../src/types';

const DAY = 86400000, T0 = Date.parse('2026-10-01T09:00:00+07:00'), NOW = T0 + 60 * DAY;
const garden = { id: 'g', name: 'Vườn', crop: 'Sầu riêng' } as unknown as Garden;
const trees = [{ id: 'A', gardenId: 'g', name: 'Cây A', spotNumber: 1 }, { id: 'B', gardenId: 'g', name: 'Cây B', spotNumber: 2 }] as TreeLocation[];
let n = 0;
const ses = (tree: string, at: number, ph: number) => [1, 2, 3, 4].map(c => ({ id: 'r' + n++, gardenId: 'g', spotId: tree, locationName: tree, timestamp: at, dayStr: '', timeStr: '', sessionName: 'Sáng',
  corner: c as DetailedMeasurement['corner'], ph, ec: 0.3, moisture: 60, temperature: 29, crs: null, syncedToCloud: false, simulated: false }) as DetailedMeasurement);
const note = (tree: string, at: number, extra: Partial<FieldNote>): FieldNote => ({ id: 'n' + n++, gardenId: 'g', treeId: tree, text: 'Đã làm: Rải 3 kg vôi', createdAt: at, ...extra });

test('trước/sau bón vôi: so phiên trước ngày làm với phiên từ ngày 14; chờ nếu chưa có', () => {
  const records = [...ses('A', T0 - DAY, 4.7), ...ses('A', T0 + 5 * DAY, 4.8), ...ses('A', T0 + 20 * DAY, 5.2), ...ses('B', T0 - DAY, 4.9)];
  const notes = [note('A', T0, { solutionAction: { readingId: 'x', kind: 'lime' }, careAction: { source: 'solution-step', id: 'lime-plan:1:1' } }),
    note('B', T0 + 50 * DAY, { solutionAction: { readingId: 'y', kind: 'lime' } })];
  const out = actionOutcomes(garden, trees, records, notes, NOW);
  const a = out.find(o => o.treeId === 'A')!, b = out.find(o => o.treeId === 'B')!;
  assert.equal(a.group, 'Bón vôi');
  assert.equal(a.before?.ph, 4.7); assert.equal(a.after?.ph, 5.2, 'bỏ phiên ngày 5 vì vôi chưa phản ứng xong');
  assert.ok(a.after!.crs! < a.before!.crs!);
  assert.equal(b.after, null); assert.equal(b.waitUntil, T0 + 64 * DAY);
  const g = outcomeGroups(out)[0];
  assert.equal(g.group, 'Bón vôi'); assert.equal(g.trees, 2); assert.equal(g.measured, 1);
  assert.ok(Math.abs(g.meanDeltaPh! - 0.5) < 1e-9);
});
