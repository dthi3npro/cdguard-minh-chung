import test from 'node:test';
import assert from 'node:assert/strict';
import { actionScenario, type CrsForecast } from '../src/services/crsForecast';

const NOW = Date.parse('2026-12-03T09:00:00+07:00');
const f = (basePh: number, mode: CrsForecast['mode'] = 'no_lime'): CrsForecast => ({ version: 'x', mode, basePh, deltaPh: 0, startAt: NOW, L: 0, points: [], nextCheckAt: null, nextCheckReason: '', crossBelow50At: null, crossBelow25At: null, relimeAt: null, summary: '', assumptions: '' });
const gain = { low: 0.4, high: 0.9, basis: 'thí nghiệm ĐBSCL', personal: false };

test('nếu làm theo giải pháp: CRS giảm theo thời gian, có khoảng và mốc dưới 50/25', () => {
  const s = actionScenario(f(4.73), gain, NOW)!;
  assert.ok(s.baseCrs > 50);
  const m1 = s.points[0], y1 = s.points[3];
  assert.ok(m1.crsBest! < s.baseCrs && m1.crsWorst! < s.baseCrs && m1.crsBest! <= m1.crsWorst!);
  assert.ok(y1.crsWorst! >= m1.crsWorst!, 'tác dụng giảm dần theo năm');
  assert.ok(s.below50?.early && s.below50.early < NOW + 60 * 86400000);
  assert.ok(s.below25 && s.below25.early !== null);
});
test('không có kịch bản khi CRS đã thấp hoặc đang theo dõi đợt vôi vừa bón', () => {
  assert.equal(actionScenario(f(6), gain, NOW), null);
  assert.equal(actionScenario(f(4.7, 'after_lime'), gain, NOW), null);
});
