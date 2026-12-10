import test from 'node:test';
import assert from 'node:assert/strict';
import { treeSoilCare, treeCareStatus, afterTick } from '../src/services/treeSoilCare';
import { SOLUTION_FORBIDDEN } from '../src/services/solutionDecision';
import { thresholds as T } from '../src/config/cdguard_rules_engine';
import type { DetailedMeasurement } from '../src/services/roomStorageService';
import type { Garden } from '../src/types';

const NOW = Date.parse('2026-12-03T09:00:00+07:00'), DAY = 86400000;
const garden = { id: 'g', name: 'Vườn', crop: 'Sầu riêng' } as unknown as Garden;
let n = 0;
const row = (daysAgo: number, corner: number, ph: number, moisture: number, ec: number, temperature = 29, extra: Partial<DetailedMeasurement> = {}): DetailedMeasurement => ({
  id: 'r' + (n++), gardenId: 'g', spotId: 'T1', locationName: 'Cây 1', timestamp: NOW - daysAgo * DAY, dayStr: '', timeStr: '', sessionName: 'Sáng',
  corner: corner as DetailedMeasurement['corner'], ph, ec, moisture, temperature, crs: null, syncedToCloud: false, simulated: false, ...extra });
const session = (daysAgo: number, ph: number, m: number[], ec: number) => m.map((v, i) => row(daysAgo, i + 1, ph, v, ec));

test('mỗi chỉ số lệch có giải pháp cải tạo và nguồn có link, không có bước đo/lấy mẫu', () => {
  const items = treeSoilCare(garden, 'T1', [...session(20, 4.8, [70, 70, 70, 70], 0.5), ...session(1, 4.9, [88, 90, 86, 95], 1.8)], { now: NOW, stage: 'nuoi_trai' });
  const by = Object.fromEntries(items.map(i => [i.metric, i]));
  assert.equal(by.ph.status, 'low');
  assert.equal(by.moisture.status, 'very-high');
  assert.equal(by.moisture.corner, 4);
  assert.match(by.moisture.action, /góc 4/);
  assert.equal(by.ec.status, 'very-high');
  assert.match(by.ec.action, /KCl/);
  for (const i of items.filter(x => x.checkable)) {
    assert.ok(i.sources.length > 0 && i.sources.every(s => /^https?:\/\//.test(s.url)), i.metric);
    assert.ok(!SOLUTION_FORBIDDEN.test(i.title + i.action), i.metric);
  }
  assert.equal(by.temperature.checkable, false);
});
test('ngưỡng lấy từ ma trận app, theo giai đoạn', () => {
  const xiet = treeSoilCare(garden, 'T1', session(1, 6.2, [60, 60, 60, 60], 1), { now: NOW, stage: 'xiet_nuoc' }).find(i => i.metric === 'moisture')!;
  assert.equal(xiet.status, 'high');
  assert.match(xiet.target, new RegExp(`${T.floralVwc[0]}–${T.floralVwc[1]}`));
  const veg = treeSoilCare(garden, 'T1', session(1, 6.2, [60, 60, 60, 60], 1), { now: NOW, stage: 'sau_thu_hoach' }).find(i => i.metric === 'moisture')!;
  assert.equal(veg.status, 'ok');
});
test('đất khô kèm EC cao cần rà nước trước khi tưới', () => {
  const items = treeSoilCare(garden, 'T1', session(1, 4.9, [29, 30, 29, 28], 1.8), { now: NOW });
  assert.equal(treeCareStatus(items).item?.metric, 'ec');
  assert.match(items.find(i => i.metric === 'moisture')!.action, /^Kiểm tra nguồn nước ở mục EC cao trước khi tưới/);
});
test('cá nhân hóa: xu hướng, lặp lại và kết quả sau khi tick', () => {
  const rows = [...session(40, 5, [90, 90, 90, 90], 1), ...session(20, 5, [92, 92, 92, 92], 1), ...session(1, 5, [70, 70, 70, 70], 1)];
  const m = treeSoilCare(garden, 'T1', rows, { now: NOW }).find(i => i.metric === 'moisture')!;
  assert.equal(m.status, 'ok');
  assert.equal(m.trend?.prev, 92);
  const after = afterTick(m, NOW - 10 * DAY);
  assert.equal(after?.value, 70); assert.equal(after?.fixed, true);
  const wet = treeSoilCare(garden, 'T1', rows.slice(0, 8), { now: NOW }).find(i => i.metric === 'moisture')!;
  assert.deepEqual(wet.repeat, { out: 2, of: 2 });
});
test('nhập tay pH: chỉ có pH, ẩm và EC báo chưa có', () => {
  const manual = [1, 2, 3, 4].map(c => row(1, c, 5.2, undefined as unknown as number, undefined as unknown as number, undefined as unknown as number, { manualMethod: 'Máy đo pH (nhập tay)' }));
  const items = treeSoilCare(garden, 'T1', manual, { now: NOW });
  assert.equal(items.find(i => i.metric === 'ph')?.status, 'low');
  assert.equal(items.find(i => i.metric === 'moisture')?.status, 'missing');
  assert.equal(items.find(i => i.metric === 'ec')?.status, 'missing');
});
