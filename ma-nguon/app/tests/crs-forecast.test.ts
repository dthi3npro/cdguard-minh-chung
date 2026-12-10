import test from 'node:test';
import assert from 'node:assert/strict';
import { forecastTreeCrs, phAtDay, treeSessions } from '../src/services/crsForecast';
import type { DetailedMeasurement } from '../src/services/roomStorageService';
import type { Garden } from '../src/types';

const DAY = 86400000, LIME = Date.parse('2026-10-01T00:00:00+07:00');
const g = (lime: boolean) => ({ id: 'g', name: 'V', crop: 'Sầu riêng', soilTexture: 'clay_loam',
  limingHistory: lime ? { status: 'applied', appliedOn: '2026-10-01', soilTilled: false } : { status: 'never' } }) as unknown as Garden;
const session = (at: number, ph: number, tag: string) => [1, 2, 3, 4].map(c => ({ id: `sensor-${tag}-${c}`, gardenId: 'g', spotId: 't', locationName: 'C', timestamp: at + c * 60000,
  dayStr: '', timeStr: '', sessionName: 'Sáng', corner: c as 1, ph: ph + (c - 2.5) * 0.02, ec: 0.4, moisture: 35, temperature: 29, crs: null,
  syncedToCloud: true, deviceId: 'esp32-01', simulated: false }) as DetailedMeasurement);

test('gom phiên 4 góc thành pH đại diện', () => {
  const s = treeSessions(g(false), 't', [...session(LIME - 2 * DAY, 4.8, 'a'), ...session(LIME + 20 * DAY, 5.6, 'b')], LIME + 30 * DAY);
  assert.equal(s.length, 2); assert.ok(Math.abs(s[0].ph - 4.8) < 0.02);
});
test('sau bón vôi: ước ΔpH từ số đo thật, dự báo CRS giảm, có ngày CRS < 50 và hẹn đo lại', () => {
  const now = LIME + 20 * DAY;
  const f = forecastTreeCrs(g(true), 't', [...session(LIME - 2 * DAY, 4.8, 'a'), ...session(LIME + 20 * DAY, 5.6, 'b')], now);
  assert.equal(f.mode, 'after_lime');
  assert.ok(f.deltaPh! > 0.6 && f.deltaPh! < 1, `dpH ${f.deltaPh}`);
  assert.ok(f.points[0].crs! > 50 && f.points.find(p => p.day === 35)!.crs! < 30);
  assert.ok(f.crossBelow50At! > LIME && f.crossBelow50At! < LIME + 14 * DAY);
  assert.equal(f.nextCheckAt, LIME + 35 * DAY);
  assert.ok(Math.abs(phAtDay(4.8, f.deltaPh!, 20) - 5.6) < 0.05);
});
test('mới bón chưa đo lại: hẹn ngày 14, chưa đoán CRS', () => {
  const f = forecastTreeCrs(g(true), 't', session(LIME - 2 * DAY, 4.8, 'a'), LIME + 3 * DAY);
  assert.equal(f.mode, 'waiting_after_lime'); assert.equal(f.points.length, 0); assert.equal(f.nextCheckAt, LIME + 14 * DAY);
});
test('không bón: CRS gần như đứng yên, hẹn đo 3 tháng', () => {
  const t0 = LIME;
  const f = forecastTreeCrs(g(false), 't', session(t0, 5.0, 'a'), t0 + DAY);
  assert.equal(f.mode, 'no_lime');
  assert.ok(Math.abs(f.points.find(p => p.day === 365)!.crs! - f.points[0].crs!) < 3);
  assert.equal(f.nextCheckAt, t0 + 4 * 60000 + 90 * DAY);
});
test('pH sau bón thấp hơn trước: không gán hiệu quả cho vôi, chiếu từ phiên gần nhất', () => {
  const f = forecastTreeCrs(g(true), 't', [...session(LIME - 2 * DAY, 6.95, 'a'), ...session(LIME + 20 * DAY, 6.0, 'b')], LIME + 30 * DAY);
  assert.equal(f.mode, 'lime_no_rise'); assert.equal(f.deltaPh, 0); assert.ok(Math.abs(f.basePh! - 6.0) < 0.02);
  assert.match(f.summary, /chưa cao hơn trước/);
});
test('đã bón nhưng không có số đo trước bón: nói rõ, không ước ΔpH', () => {
  const f = forecastTreeCrs(g(true), 't', session(LIME + 5 * DAY, 4.73, 'b'), LIME + 6 * DAY);
  assert.equal(f.mode, 'lime_no_baseline'); assert.equal(f.deltaPh, 0); assert.equal(f.nextCheckAt, LIME + 14 * DAY);
});
