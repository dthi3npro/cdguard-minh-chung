import assert from 'node:assert/strict';
import { calculateCRS, calculateCRSBreakdown, getCRSInfo } from '../src/utils/crsCalculator';
import { crsLevelV2 } from '../src/data/schemaV2';
import { runCRSTests } from '../src/utils/crsCalculator.test';

for (const result of runCRSTests()) {
  assert.equal(result.actual, result.expected, result.test);
}

assert.equal(calculateCRS(4.9, 3.1, 85, 33), 58);
const breakdown = calculateCRSBreakdown(4.9, 3.1, 85, 33);
assert.equal(breakdown.score, 58);
assert.equal(breakdown.interactionPoints, 20);
assert.ok(Math.abs(breakdown.phPoints + breakdown.ecPoints + breakdown.moisturePoints
  + breakdown.interactionPoints - 58.2) < 0.001);

for (const [score, level, v2Level] of [
  [0, 'safe', 'xanh'], [19, 'safe', 'xanh'],
  [20, 'caution', 'vang'], [49, 'caution', 'vang'],
  [50, 'warning', 'cam'], [79, 'warning', 'cam'],
  [80, 'high_risk', 'do'], [100, 'high_risk', 'do'],
] as const) {
  assert.equal(getCRSInfo(score, 6.5, 1, 60, 28).level, level, `CRS ${score}`);
  assert.equal(crsLevelV2(score), v2Level, `Firebase CRS ${score}`);
}

console.log('PASS: công thức CRS và bốn ngưỡng giống nhau ở app và dữ liệu Firebase.');
