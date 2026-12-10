import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DEFAULT_GARDEN } from '../src/services/demoDataService';
import { localStorageService } from '../src/services/localStorageService';
import { preparePhIndex, PH_INDEX_VERSION } from '../src/services/phIndex';
import { PH_INDEX_CONFIG } from '../src/config/soilParams';
import { normalizeLimingHistory } from '../src/services/gardenLiming';
import { applyNutrientDraft, emptyNutrientDraft } from '../src/services/nutrientEstimates';
import { recordForSelectedTree, storeTreeRecord } from '../src/services/treeMeasurementService';
import { roomStorageService } from '../src/services/roomStorageService';
import { latestTreeReading } from '../src/services/treeContext';
import { createGardenBackup, parseGardenBackup, importGardenBackup } from '../src/services/gardenBackup';
import { createTreeSnapshotUrl, readTreeSnapshot } from '../src/services/treeSnapshot';
import { PhIndexPanel } from '../src/components/PhIndexPanel';
import { GardenLimingField } from '../src/components/GardenLimingField';
import { LegacyRealtimeReadingModal } from '../src/components/LegacyRealtimeReadingModal';
import { OptionalSiteContextField } from '../src/components/OptionalSiteContextField';
import { buildSoilRuleAnalysis } from '../src/services/soilRuleAnalysis';
import { buildGeminiContext } from '../src/services/geminiContext';
import { researchCsv } from '../src/services/researchData';

const storage = new Map<string, string>();
const garden = { ...DEFAULT_GARDEN, id: 'inputs-garden', soilTexture: 'clay' as const,
  limingHistory: { status: 'applied' as const, product: 'Vôi đã dùng', appliedOn: '2026-10-10', amount: 12, unit: 'kg' as const, notes: 'Chia hai lần quanh tán' } };
const tree = { id: 'tree-1', gardenId: garden.id, spotNumber: 1, name: 'Cây 1', variety: '', treeAge: 1, height: 1, canopyWidth: 1 };
beforeEach(() => {
  storage.clear(); const win = new EventTarget();
  Object.assign(win, { location: { href: 'http://127.0.0.1:5178/', origin: 'http://127.0.0.1:5178' } });
  Object.assign(globalThis, { localStorage: { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v), removeItem: (k: string) => storage.delete(k) }, window: win });
  roomStorageService.saveTreeLocations([tree]);
});
function newRecord() {
  const now = Date.now();
  return recordForSelectedTree(garden, tree, { success: true, online: true,
    data: { deviceId: garden.deviceId, ts: now, ph: 5.2, ec: 0.4, moisture: 62, temp: 28, n: 1, p: null, k: 0 } }, now - 1000, now, false, { corner: 1 });
}
test('missing sourced formula never produces score, zero, level or inferred pH', () => {
  assert.equal(PH_INDEX_CONFIG.formula, null); assert.equal(PH_INDEX_CONFIG.source, null);
  for (const ph of [0, 5.2, 14, NaN, undefined, -1, 15]) {
    const result = preparePhIndex(ph, garden);
    assert.equal(result.score, null); assert.equal(result.source, null); assert.equal(result.status, 'awaiting_formula');
    assert.equal(result.soilTexture, 'clay'); assert.equal(result.limingHistory.amount, 12);
  }
  assert.equal(preparePhIndex(0, garden).ph, 0);
  const html = renderToStaticMarkup(<PhIndexPanel garden={garden} ph={5.2} />);
  assert.match(html, /chưa có số liệu/i); assert.doesNotMatch(html, /0\/100|An toàn/);
});
test('garden liming history persists without inferring texture from old soilType', () => {
  localStorageService.saveGardens([garden]);
  assert.deepEqual(localStorageService.getGardens()[0].limingHistory, garden.limingHistory);
  localStorageService.saveGardens([{ ...DEFAULT_GARDEN, soilType: 'Đất cát pha', soilTexture: undefined, limingHistory: undefined }]);
  const old = localStorageService.getGardens()[0];
  assert.equal(old.soilTexture, 'unknown'); assert.deepEqual(old.limingHistory, { status: 'unknown' });
  assert.deepEqual(normalizeLimingHistory({ status: 'never', amount: 100 }), { status: 'never' });
  assert.equal(normalizeLimingHistory({ status: 'applied', amount: -1 }).amount, null);
  assert.match(renderToStaticMarkup(<GardenLimingField value={garden.limingHistory} onChange={() => {}} />), /Vôi đã dùng/);
});
test('NPK edits preserve original sensor values, provenance, zero and optional missing values', () => {
  const input = { n: 1, p: null, k: 0, ph: 5.2, nutrientSources: { n: 'sensor' as const, k: 'sensor' as const } };
  const edited = applyNutrientDraft(input, { n: '4', p: '', k: '0' });
  assert.deepEqual(edited.sensorNutrients, { n: 1 });
  assert.equal(edited.nutrientSources?.n, 'manual'); assert.equal(edited.nutrientSources?.k, 'sensor');
  assert.equal(edited.p, null); assert.equal(edited.ph, input.ph); assert.equal(input.n, 1);
  assert.deepEqual(applyNutrientDraft({}, emptyNutrientDraft()), { n: null, p: null, k: null });
  for (const bad of ['-1', 'NaN', 'Infinity', 'abc']) assert.throws(() => applyNutrientDraft({}, { n: bad, p: '', k: '' }));
});
test('new reading accepts corner without mandatory context; no CRS is generated by other metrics', () => {
  const record = newRecord(); assert.equal(record.siteContext, undefined); assert.equal(record.corner, 1);
  assert.equal(record.crs, null); assert.equal(record.indexVersion, PH_INDEX_VERSION); assert.equal(record.ph, 5.2);
  const html = renderToStaticMarkup(<LegacyRealtimeReadingModal garden={garden} onClose={() => {}} initialTreeId={tree.id} />);
  const context = renderToStaticMarkup(<OptionalSiteContextField onChange={() => {}} />);
  assert.match(context, /không bắt buộc/);
  assert.match(context, /Bỏ qua vẫn đo được/);
  assert.match(context, /A\. Sát mương/);
  assert.match(html, /Góc lấy mẫu quanh tán/);
  assert.match(html, /Chọn cây|Cây cần đo/);
});
test('pending measurements and input snapshots survive tree lookup, backup and QR without replacing old scores', () => {
  const record = storeTreeRecord(applyNutrientDraft(newRecord(), { n: '4', p: '', k: '0' }));
  assert.equal(latestTreeReading(garden.id, tree.id)?.crs, null);
  const old = { ...record, id: 'old-record', crs: 17, crsVersion: 'rule-1', indexVersion: undefined, phIndex: undefined, timestamp: record.timestamp - 5000 };
  roomStorageService.saveMeasurements([record, old]);
  const backup = parseGardenBackup(JSON.stringify(createGardenBackup(garden)));
  assert.deepEqual(backup.garden.limingHistory, garden.limingHistory);
  assert.equal((backup.measurements.find(r => r.id === record.id)?.nutrientSources as { n?: string })?.n, 'manual');
  assert.equal(backup.measurements.find(r => r.id === 'old-record')?.crs, 17);
  storage.clear(); importGardenBackup(backup);
  assert.equal(roomStorageService.getMeasurements(garden.id).find(r => r.id === record.id)?.crs, null);
  const snapshot = readTreeSnapshot(new URL(createTreeSnapshotUrl(garden, tree, record)));
  assert.equal(snapshot?.reading?.crs, null); assert.equal(snapshot?.reading?.indexVersion, PH_INDEX_VERSION);
});
test('analysis and AI context use pH metadata without recomputing old points or presenting pending as safe', () => {
  const record = storeTreeRecord(newRecord()); const soil = buildSoilRuleAnalysis(garden, { treeId: tree.id });
  assert.equal(soil.current?.crs, null); assert.equal(soil.phIndex?.limingHistory.amount, 12);
  const context = JSON.parse(buildGeminiContext('Phân tích đất', [], garden, soil));
  assert.equal(context.deterministicSoilAnalysis.current.crs, null);
  assert.equal(context.garden.soilTexture, 'clay'); assert.equal(context.garden.limingHistory.amount, 12);
  assert.match(context.verifiedMeasurementExplanation, /cd-ph-power-v3-20261026/);
  assert.doesNotMatch(context.verifiedMeasurementExplanation, /Chờ công thức/);
  assert.doesNotMatch(context.verifiedMeasurementExplanation, /Điểm thành phần|Không cộng điểm pH|0\/100/);
  const csv = researchCsv([record], []);
  assert.ok(csv.includes('ph-pending-1')); assert.ok(!csv.includes('"rule-2"'));
});
