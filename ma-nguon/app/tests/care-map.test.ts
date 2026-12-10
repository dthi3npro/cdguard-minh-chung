import test from 'node:test';
import assert from 'node:assert/strict';
import { treeSoilCare, treeCareStatus } from '../src/services/treeSoilCare';
import { gardenCareRows, careGroups } from '../src/components/GardenCareMap';
import type { DetailedMeasurement, TreeLocation } from '../src/services/roomStorageService';
import type { Garden } from '../src/types';

const NOW = Date.parse('2026-12-03T09:00:00+07:00');
const garden = { id: 'g', name: 'Vườn', crop: 'Sầu riêng' } as unknown as Garden;
let n = 0;
const rows = (tree: string, moisture: number, ec: number, ph = 6.2) => [1, 2, 3, 4].map(c => ({ id: 'r' + n++, gardenId: 'g', spotId: tree, locationName: tree, timestamp: NOW - 86400000, dayStr: '', timeStr: '', sessionName: 'Sáng',
  corner: c as DetailedMeasurement['corner'], ph, ec, moisture, temperature: 29, crs: null, syncedToCloud: false, simulated: false }) as DetailedMeasurement);
const trees = ['A', 'B', 'C', 'D'].map((id, i) => ({ id, gardenId: 'g', name: 'Cây ' + id, spotNumber: i + 1 }) as TreeLocation);

test('bản đồ chăm sóc tô theo ẩm và EC, không theo CRS; EC thấp không tô màu', () => {
  const records = [...rows('A', 92, 1), ...rows('B', 40, 1), ...rows('C', 70, 0.2, 4.6), ...rows('D', 70, 2)];
  const r = gardenCareRows(garden, trees, records, NOW);
  const by = Object.fromEntries(r.map(x => [x.tree.id, x.status]));
  assert.equal(by.A.label, 'Úng rễ'); assert.equal(by.A.severity, 2);
  assert.equal(by.B.label, 'Hơi khô'); assert.equal(by.B.severity, 1);
  assert.equal(by.C.label, 'Ổn', 'pH thấp (CRS cao) không làm đổi màu chăm sóc; EC thấp cũng không');
  assert.equal(by.D.label, 'EC cao');
  assert.equal(r[r.length - 1].tree.id, 'C');
  assert.deepEqual(careGroups(r).map(g => g.label).slice(-1), ['Ổn']);
});
test('pH trong checklist chăm sóc chỉ trỏ sang CRS, không có ô tick', () => {
  const ph = treeSoilCare(garden, 'C', rows('C', 70, 1, 4.6), { now: NOW }).find(i => i.metric === 'ph')!;
  assert.equal(ph.checkable, false);
  assert.match(ph.action, /CRS → Giải pháp/);
  assert.equal(treeCareStatus(treeSoilCare(garden, 'X', [], { now: NOW })).severity, null);
});

test('Hôm nay làm gì: hai nhánh CRS và Chăm sóc đếm cây riêng', async () => {
  const { todayNavigator } = await import('../src/components/TodayNavigator');
  const records = [...rows('A', 92, 1, 6.2), ...rows('B', 70, 1, 4.6), ...rows('C', 70, 1, 6.2), ...rows('D', 40, 1, 5.0)];
  const nav = todayNavigator(garden, trees, records, undefined, NOW);
  assert.equal(nav.crs.count, 2);
  assert.equal(nav.crs.top?.tree.id, 'B');
  assert.equal(nav.care.count, 2);
  assert.equal(nav.care.top?.tree.id, 'A');
  const one = todayNavigator(garden, trees, records, 'C', NOW);
  assert.equal(one.crs.count, 0); assert.equal(one.care.count, 0);
});

test('cùng mức nặng: úng rễ trước EC cao', () => {
  const r = gardenCareRows(garden, trees, [...rows('A', 70, 2), ...rows('D', 95, 1)], NOW);
  assert.equal(r[0].tree.id, 'D');
  assert.equal(careGroups(r)[0].label, 'Úng rễ');
});
