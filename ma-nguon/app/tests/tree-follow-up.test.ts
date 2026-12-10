import test from 'node:test';
import assert from 'node:assert/strict';
import { plannedLimeL, treeFollowUps, crsIntervalForTree, formatCrsInterval } from '../src/services/treeFollowUp';
import type { DetailedMeasurement } from '../src/services/roomStorageService';
import type { Garden } from '../src/types';
import { crsFromPH } from '../src/utils/cdResearchModel';
import type { TreeCrsSummary } from '../src/services/treeCornerAggregate';

const garden = { id: 'g', name: 'Vườn', crop: 'Sầu riêng', soilTexture: 'clay_loam', limingHistory: { status: 'never' } } as unknown as Garden;
const DAY = 86400000, T0 = Date.UTC(2026, 10, 1, 2);
const r = (id: string, ph: number, t: number, corner = 2): DetailedMeasurement => ({ id: `sensor-${id}`, gardenId: 'g', spotId: 't1', locationName: 'C1', timestamp: t, dayStr: '', timeStr: '',
  sessionName: 'Sáng', corner: corner as 2, ph, ec: 0.4, moisture: 35, temperature: 29, crs: null, syncedToCloud: true, deviceId: 'esp32-01', simulated: false });

test('máy tính vôi: L dự kiến dùng cùng quy ước g/cm³ × 20 × 125', () => {
  const p = plannedLimeL({ amountPerTreeKg: 1.5, ringInnerM: 0.6, ringOuterM: 1.8, mixDepthCm: 10 });
  assert.ok(p.ok);
  const area = Math.PI * (1.8 ** 2 - 0.6 ** 2), g = 1.5 / area / 0.1 * 0.001;
  assert.ok(Math.abs(p.L - g * 20 * 125) < 1e-9);
  assert.equal(plannedLimeL({ amountPerTreeKg: 1, ringInnerM: 1, ringOuterM: 0.5, mixDepthCm: 10 }).ok, false);
});
test('vòng đo lại: chờ → đến hạn → quá hạn → so CRS', () => {
  const before = r('b', 4.7, T0);
  const note = { id: 'n1', gardenId: 'g', treeId: 't1', text: 'Đã bón vôi', createdAt: T0 + 3600000, solutionAction: { readingId: before.id, kind: 'lime' as const } };
  assert.equal(treeFollowUps(garden, 't1', [note], [before], T0 + 2 * DAY)[0].state, 'waiting');
  assert.equal(treeFollowUps(garden, 't1', [note], [before], T0 + 9 * DAY)[0].state, 'due');
  assert.equal(treeFollowUps(garden, 't1', [note], [before], T0 + 20 * DAY)[0].state, 'overdue');
  const better = r('a', 6.0, T0 + 10 * DAY);
  const f = treeFollowUps(garden, 't1', [note], [before, better, r('x', 4.0, T0 + 10 * DAY, 3)], T0 + 11 * DAY)[0];
  assert.equal(f.state, 'compared'); assert.equal(f.after?.id, better.id); assert.equal(f.verdict, 'improved');
  const same = treeFollowUps(garden, 't1', [note], [before, r('s', 4.72, T0 + 10 * DAY)], T0 + 11 * DAY)[0];
  assert.equal(same.verdict, 'within_noise');
});
test('CRS dạng khoảng theo sai số pH đầu dò ±0,3', () => {
  const crs = crsFromPH(6.2)!;
  const s = { representativePh: 6.2, phSource: 'device', index: { analysis: { crsRaw: crs, L: null } } } as unknown as TreeCrsSummary;
  const i = crsIntervalForTree(s)!;
  assert.equal(i.u, 0.3); assert.ok(i.low < crs && i.high! > crs);
  assert.match(formatCrsInterval(i), /^\d+–\d+$/);
});
