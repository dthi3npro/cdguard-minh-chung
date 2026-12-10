import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prepareReportMeasurements } from '../src/services/reportMeasurements';
import type { AnalysisMeasurements } from '../src/services/analysisMeasurements';

const now = 1_800_000_000_000;
const sample = { id: 'm1', treeId: 't1', timestamp: now - 1000, ph: 6.2, ec: 0.8, moisture: 50, temperature: 28,
  simulated: false, origin: 'Thiết bị này' as const };
const snapshot = (observations: AnalysisMeasurements['observations']): AnalysisMeasurements =>
  ({ observations, cloudCount: 0, cloudStatus: 'unavailable' });

test('report prefers Firebase when the same tree and time also exist locally', () => {
  const rows = prepareReportMeasurements(snapshot([sample, { ...sample, id: 'cloud', origin: 'Firebase' }]), now);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].origin, 'Firebase');
});
test('report excludes simulated readings', () => {
  assert.equal(prepareReportMeasurements(snapshot([{ ...sample, simulated: true }]), now).length, 0);
});
test('report excludes invalid sensor values', () => {
  assert.equal(prepareReportMeasurements(snapshot([{ ...sample, ph: 15 }]), now).length, 0);
});
test('report excludes readings too far in the future', () => {
  assert.equal(prepareReportMeasurements(snapshot([{ ...sample, timestamp: now + 6 * 60_000 }]), now).length, 0);
});
test('report excludes records without a tree', () => {
  assert.equal(prepareReportMeasurements(snapshot([{ ...sample, treeId: '' }]), now).length, 0);
});
test('report keeps unknown origin explicit', () => {
  assert.equal(prepareReportMeasurements(snapshot([{ ...sample, origin: undefined }]), now)[0].origin, 'Chưa rõ nguồn');
});
test('report keeps separate trees measured at the same time', () => {
  assert.equal(prepareReportMeasurements(snapshot([sample, { ...sample, id: 'm2', treeId: 't2' }]), now).length, 2);
});
test('report does not invent a timestamp', () => {
  assert.equal(prepareReportMeasurements(snapshot([sample]), now)[0].timestamp, sample.timestamp);
});
