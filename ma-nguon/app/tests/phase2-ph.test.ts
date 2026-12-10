import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateCdResearch, SENSOR_PH_RANGE, MODEL_PH_DOMAIN, CHART_PH_DOMAIN, type CdResearchInput } from '../src/utils/cdResearchModel';
import { metricScale, validMetricValue } from '../src/config/metricVisuals';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TreeMetricCharts } from '../src/components/TreeMetricCharts';
import type { DetailedMeasurement } from '../src/services/roomStorageService';
import { durianPhCare, carePhReply } from '../src/services/durianPhCare';
import { DurianPhSummary } from '../src/components/DurianPhSummary';

const input: CdResearchInput = { mode: 'measured', phMeasured: 5.91, measuredAt: 1000, source: 'Fixture', gardenId: 'fixture', treeId: 'tree-1', measurementId: 'reading-1', soilTexture: 'unknown', limeAmount: null, limeUnit: null, confirmedZero: false, sameExperimentalConditions: false };

test('pH 2 and 10 are valid sensor readings; 10 extrapolates, 2 is outside the function domain', () => {
  for (const ph of [2, 10]) {
    const result = calculateCdResearch({ ...input, phMeasured: ph }, 2000);
    assert.equal(result.phUsed, ph);
    assert.equal(result.status, 'outside');
    assert.equal(result.phExtrapolated, true);
    assert.match(result.reasons.join(' '), /pH ngoài miền hiệu chuẩn mô hình 4,445–7,565/);
    assert.doesNotMatch(result.reasons.join(' '), /thang thiết bị 3–9|ngoài dải cảm biến/);
  }
  const high = calculateCdResearch({ ...input, phMeasured: 10 }, 2000);
  assert.ok(Math.abs(high.crsRaw! - 100 * ((10 - 4.04972) / 0.39528) ** -1.04905) < 1e-9);
  assert.ok(Number.isFinite(high.cPred));
  const low = calculateCdResearch({ ...input, phMeasured: 2 }, 2000);
  assert.equal(low.crsRaw, null);
  assert.equal(low.cPred, null);
  assert.match(low.reasons.join(' '), /pH ≤ 4,05/);
});

test('a valid sensor pH outside the chart extent is disclosed instead of silently hidden', () => {
  const record = { id: 'r', gardenId: 'g', spotId: 't', locationName: 'Cây 1', timestamp: 1000, ph: 10, ec: 0.2, moisture: 40, temperature: 28, crs: null } as DetailedMeasurement;
  const html = renderToStaticMarkup(React.createElement(TreeMetricCharts, { records: [record], selected: 'ph' }));
  assert.match(html, /ngoài thang hiển thị 3–9/);
  assert.match(html, /số gốc.*CSV/);
  assert.equal(record.ph, 10);
});

test('care summaries accept physical readings outside the visual domain without disguising the original pH', () => {
  for (const ph of [2, 10]) {
    assert.equal(durianPhCare(ph)?.ph, ph);
    assert.ok(carePhReply('pH này thế nào?', 'Cây 1', ph));
    const html = renderToStaticMarkup(React.createElement(DurianPhSummary, { ph }));
    assert.match(html, /ngoài thang hiển thị 3–9/);
    assert.ok(html.includes(`pH đã đo ${ph}`));
  }
});

test('physical bounds, calibration domain and visual extent remain independent', () => {
  assert.deepEqual(SENSOR_PH_RANGE, [0, 14]);
  assert.deepEqual(MODEL_PH_DOMAIN, [4.445, 7.565]);
  assert.deepEqual(CHART_PH_DOMAIN, [3, 9]);
  assert.deepEqual(metricScale('ph', [2, 10]), { min: 3, max: 9, kind: 'ph' });
  for (const ph of [0, 14]) {
    const result = calculateCdResearch({ ...input, phMeasured: ph }, 2000);
    assert.equal(result.phUsed, ph);
    assert.equal(result.status, 'outside');
    assert.equal(validMetricValue('ph', ph), true);
  }
  for (const ph of [null, undefined, NaN, -0.1, 14.1]) {
    const result = calculateCdResearch({ ...input, phMeasured: ph as number | null }, 2000);
    assert.equal(result.phUsed, null);
    assert.equal(result.crsRaw, null);
    assert.equal(result.cPred, null);
    assert.equal(result.status, 'missing');
    if (typeof ph === 'number' && Number.isFinite(ph)) assert.match(result.reasons.join(' '), /ngoài dải cảm biến 0–14/);
  }
  for (const ph of MODEL_PH_DOMAIN) assert.equal(calculateCdResearch({ ...input, phMeasured: ph }, 2000).phExtrapolated, false);
});
