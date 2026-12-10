import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildMonitoringSeries, fertilizerMarkers, monitoringAdvice, summarizeMonitoringNutrient } from '../src/services/gardenMonitoring';
const at = (date: string) => new Date(date).getTime();
const r = (date: string, ph: number) => ({ timestamp: at(date), ph, ec: 0.2, moisture: 65, temperature: 28, crs: 25, crsVersion: 'rule-2' });
test('monitoring groups only supplied samples by date/hour and keeps years distinct', () => {
  const data = buildMonitoringSeries([r('2025-10-19T08:00:00', 5), r('2026-10-19T08:00:00', 6), r('2026-10-19T09:00:00', 4)], false);
  assert.equal(data.length, 2); assert.equal(data[1].ph, 5); assert.equal(data[1].count, 2);
  assert.equal(buildMonitoringSeries([r('2026-10-19T08:00:00', 6), r('2026-10-19T09:00:00', 4)], true).length, 2);
  assert.deepEqual(buildMonitoringSeries([], false), []);
  assert.equal(buildMonitoringSeries([{ ...r('2026-10-19T08:00:00', 6), crsVersion: 'old' }], false)[0].crs, null);
});
test('fertilizer markers respect garden, tree and dates and group same-day applications', () => {
  const base = { id: '1', gardenId: 'g1', dateStr: '2026-10-19', type: 'fertilizer' as const, productName: 'KCl', dosage: '2 kg', purpose: '' };
  const logs = [base, { ...base, id: '2', spotId: 't2' }, { ...base, id: '3', gardenId: 'g2' }, { ...base, id: '4', dateStr: '2026-10-18' }];
  const markers = fertilizerMarkers(logs, 'g1', 't1', at('2026-10-19T08:00:00'), at('2026-10-19T12:00:00'));
  assert.equal(markers.length, 1); assert.equal(markers[0].entries.length, 1);
  assert.equal(markers[0].timestamp, at('2026-10-19T00:00:00'));
  assert.equal(fertilizerMarkers(logs, 'g1', 'all', at('2026-10-19T08:00:00'), at('2026-10-19T12:00:00'))[0].entries.length, 2);
  assert.deepEqual(fertilizerMarkers(logs, 'g1', 'all', NaN, NaN), []);
});
test('care notes remain hidden when thresholds, sources or content are missing', () => {
  assert.deepEqual(monitoringAdvice({ ec: 99, moisture: 0 }), []);
  assert.deepEqual(monitoringAdvice({ ec: 99, moisture: 0 }, [{ id: 'test', metric: 'ec', direction: 'above', threshold: 1, text: 'Only a test fixture', source: null, enabled: true }]), []);
});

test('NPK averages use their own valid sample counts, preserve zero and identify input sources', () => {
  const rows = [{ n: 0, p: null, k: 4, nutrientSources: { n: 'sensor' as const } },
    { n: 10, p: 2, k: null, nutrientSources: { n: 'manual' as const } }, { n: null, p: 4 }, {}];
  assert.deepEqual(summarizeMonitoringNutrient(rows, 'n'), { average: 5, count: 2, manualCount: 1, sensorCount: 1, unlabeledCount: 0 });
  assert.equal(summarizeMonitoringNutrient(rows, 'p').average, 3);
  assert.equal(summarizeMonitoringNutrient(rows, 'k').count, 1);
  assert.equal(summarizeMonitoringNutrient([{ n: 0 }], 'n').average, 0);
  assert.deepEqual(summarizeMonitoringNutrient([{ n: null }, {}, { n: -1 }, { n: NaN }, { n: Infinity }], 'n'),
    { average: null, count: 0, manualCount: 0, sensorCount: 0, unlabeledCount: 0 });
});

test('NPK timeline preserves missing buckets instead of drawing them as zero or changing CRS', () => {
  const rows = [{ ...r('2026-10-19T08:05:00', 5), n: 0, p: 2, k: null },
    { ...r('2026-10-19T08:10:00', 5), n: 10, p: null, k: 4 }, r('2026-10-19T09:10:00', 5)];
  const hourly = buildMonitoringSeries(rows, true);
  assert.equal(hourly[0].n, 5); assert.equal(hourly[0].p, 2); assert.equal(hourly[0].k, 4);
  assert.equal(hourly[0].nutrientStats.p.count, 1);
  assert.equal(hourly[1].n, null); assert.equal(hourly[1].p, null); assert.equal(hourly[1].k, null);
  assert.equal(buildMonitoringSeries(rows, false)[0].n, 5);
  assert.equal(hourly[0].crs, 25);
  assert.equal(buildMonitoringSeries(rows.map(row => ({ ...row, n: 999, p: 999, k: 999 })), true)[0].crs, hourly[0].crs);
});
