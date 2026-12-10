import test from 'node:test';
import assert from 'node:assert/strict';
import { preparePhIndex, readingPhIndex } from '../src/services/phIndex';
import { enforcePendingCrs, PENDING_CRS_NOTICE } from '../src/services/pendingCrsGuard';
import { calculateCdResearch, type CdResearchInput } from '../src/utils/cdResearchModel';
import { readTreeCRSContext } from '../src/services/treeCRSContext';
import { readGardenAssistantContext } from '../src/services/gardenAssistantContext';
import { DEFAULT_GARDEN } from '../src/services/demoDataService';
import { analyzeSoilObservations } from '../src/services/soilRuleAnalysis';
import { buildFptResearchGarden } from '../src/services/fptResearchGarden';
import { localCRSAnswer } from '../src/services/crsAssistantReply';
import { formatSoilInsight } from '../src/services/soilInsightService';

const garden = { soilTexture: 'silty_clay' as const, limingHistory: { status: 'unknown' as const } };
const measurement = { gardenId: 'fixture', treeId: 'tree-1', measurementId: 'reading-1', measuredAt: 1000, source: 'Số đo thiết bị đã lưu' };
const input: CdResearchInput = { ...measurement, mode: 'measured', phMeasured: 5.91, soilTexture: 'silty_clay', limeAmount: null, limeUnit: null, confirmedZero: false, sameExperimentalConditions: false };

test('sourced measured pH produces the current model snapshot without changing legacy inputs', () => {
  const old = preparePhIndex(5.91, garden);
  const before = JSON.stringify(old);
  const current = preparePhIndex(5.91, garden, measurement, 2000);
  assert.equal(current.version, 'cd-ph-power-v3-20261026');
  assert.equal(current.status, 'research');
  assert.ok(Math.abs(current.score! - 19.693907325902245) < 1e-9);
  assert.equal(current.analysis?.phUsed, 5.91);
  assert.equal(current.analysis?.input.measuredAt, 1000);
  assert.equal(current.analysis?.calculatedAt, 2000);
  assert.equal(JSON.stringify(old), before);
  assert.equal(old.status, 'awaiting_formula');
  assert.equal(old.score, null);
});

test('missing measured input stays missing; supplementary soil and lime do not alter the model', () => {
  for (const ph of [null, undefined, NaN, -1, 15]) {
    const result = preparePhIndex(ph, garden, measurement, 2000);
    assert.equal(result.score, null);
    assert.equal(result.analysis?.cPred, null);
    assert.equal(result.status, 'missing');
  }
  assert.equal(preparePhIndex(5.91, garden, { ...measurement, measuredAt: null }, 2000).score, null);
  assert.equal(preparePhIndex(5.91, garden, { ...measurement, source: '' }, 2000).score, null);
  const a = preparePhIndex(5.91, garden, measurement, 2000);
  const b = preparePhIndex(5.91, { soilTexture: 'sand', limingHistory: { status: 'applied', amount: 999, unit: 'kg' } }, measurement, 2000);
  assert.equal(a.score, b.score);
  assert.equal(a.analysis?.cPred, b.analysis?.cPred);
  assert.equal(preparePhIndex(9, garden, measurement, 2000).status, 'outside');
});

test('CRS guard accepts verified v2 values but still blocks invented or pending model claims', () => {
  const result = calculateCdResearch(input, 2000);
  const answer = 'CRS 19,69. Cd linh động dự đoán 0,8185. Tham khảo, nên hỏi cán bộ khuyến nông.';
  assert.equal(enforcePendingCrs(answer, result), answer);
  assert.equal(enforcePendingCrs('CRS 99,99', result), PENDING_CRS_NOTICE);
  assert.equal(enforcePendingCrs('CRS 19,69, an toàn cho quả', result), PENDING_CRS_NOTICE);
  assert.equal(enforcePendingCrs('CRS 49,24 theo công thức cũ', result), PENDING_CRS_NOTICE);
  assert.equal(enforcePendingCrs('Cd dự đoán 0,8185 µg/kg.', result), 'Cd dự đoán 0,8185 µg/kg.');
  assert.equal(enforcePendingCrs(answer), PENDING_CRS_NOTICE);
  assert.equal(enforcePendingCrs(answer, { ...result, version: 'ph-pending-1' }), PENDING_CRS_NOTICE);
  assert.equal(enforcePendingCrs(answer, { ...result, crsRaw: 19.69 }), PENDING_CRS_NOTICE);
  assert.equal(enforcePendingCrs(answer, calculateCdResearch({ ...input, phMeasured: null }, 2000)), PENDING_CRS_NOTICE);
});

test('guard preserves ordinary monitoring values and rejects swapped quantity/value claims', () => {
  const result = calculateCdResearch(input, 2000);
  const care = 'pH 5,91; EC 0,2; độ ẩm 40%; nhiệt độ 28.';
  const combined = `${care} CRS 19,69; Cd dự đoán 0,8185.`;
  assert.equal(enforcePendingCrs(care, result), care);
  assert.equal(enforcePendingCrs(combined, result), combined);
  for (const wrong of ['pH 19,69; CRS 19,69', 'CRS\n5,91', '0,8185 là CRS', 'Cd dự đoán 19,69', 'Cd 0,8185 (mg/kg)', 'Cd 0,9654 (µg/kg)', 'Cd 0,8185\nĐơn vị: mg/kg', 'CRS 19,69 µg/kg', 'Cd 0,8185 %']) {
    assert.equal(enforcePendingCrs(wrong, result), PENDING_CRS_NOTICE);
  }
});

test('derived research snapshots verify the original FPT row rather than trusting a source label', () => {
  const bundle = buildFptResearchGarden(2000), row = bundle.measurements[0];
  assert.equal(readingPhIndex(bundle.garden, row, 3000).analysis?.phUsed, row.ph);
  assert.equal(readingPhIndex(bundle.garden, { ...row, ph: row.ph + 0.1 }, 3000).score, null);
  assert.equal(readingPhIndex(bundle.garden, { ...row, researchSource: { ...row.researchSource!, fileSHA256: 'invented' } }, 3000).score, null);
});

test('local CRS answers do not calculate from an unverified or undated list of pH values', () => {
  const answer = localCRSAnswer('CRS thế nào?', [], 'Cây kiểm thử', 'unknown', { status: 'unknown' }, false, [{ measuredAt: 0, ph: 5.91 }]);
  assert.doesNotMatch(answer, /49[.,]24|0[.,]9654/);
  assert.match(answer, /chưa có|chưa đủ/i);
});

test('tree and garden CRS contexts include a calculated result without modifying archived records', () => {
  const values = new Map<string, string>();
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const profile = { ...DEFAULT_GARDEN, ...garden, id: 'fixture' };
  const tree = { id: 'tree-1', gardenId: profile.id, spotNumber: 1, name: 'Cây kiểm thử', variety: '', treeAge: 1, height: 1, canopyWidth: 1 };
  const record = { id: 'reading-1', gardenId: profile.id, spotId: tree.id, ph: 5.91, timestamp: 1000, ec: 0.2, moisture: 40, temperature: 28, crs: 17, crsVersion: 'rule-1', simulated: false };
  values.set('room_tree_locations', JSON.stringify([tree]));
  values.set('room_measurements', JSON.stringify([record]));
  const archived = values.get('room_measurements');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value) } });
  try {
    const treeContext = readTreeCRSContext(profile, tree.id);
    assert.equal(treeContext.newCRS?.version, 'cd-ph-power-v3-20261026');
    assert.equal(treeContext.newCRS?.input.measurementId, record.id);
    assert.equal(treeContext.readings[0].crs, 17);
    const gardenContext = readGardenAssistantContext(profile, 'crs');
    assert.ok('newCRS' in gardenContext);
    assert.equal(gardenContext.newCRS?.input.treeId, tree.id);
    assert.equal(values.get('room_measurements'), archived);
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete (globalThis as any).localStorage;
  }
});

test('scoped soil analysis provides v2 separately from stored scores and no longer says the formula is pending', () => {
  const record = { id: 'measured', treeId: 'tree-1', timestamp: 1000, ph: 5.91, ec: 0.2, moisture: 40, temperature: 28, simulated: false, crs: 17, crsVersion: 'rule-1' };
  const analysis = analyzeSoilObservations([record], { treeId: 'tree-1' }, 2000, { ...garden, id: 'fixture' });
  assert.equal(analysis.phIndex?.analysis?.version, 'cd-ph-power-v3-20261026');
  assert.ok(Math.abs(analysis.phIndex!.score! - 19.693907325902245) < 1e-9);
  assert.doesNotMatch(analysis.summary, /chờ công thức/);
  assert.match(formatSoilInsight(analysis), /19\.69/);
  assert.doesNotMatch(formatSoilInsight(analysis), /Chờ công thức/);
  assert.equal(record.crs, 17);
  assert.equal(record.crsVersion, 'rule-1');
});
