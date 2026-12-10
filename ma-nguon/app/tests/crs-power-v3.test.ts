import test from 'node:test';
import assert from 'node:assert/strict';
import { gardenTreeStatus, GARDEN_TREE_COLORS } from '../src/config/gardenTreeVisuals';
import { CD_MODEL, crsFromPH, cdFromCRS, LEGACY_CD_MODEL_VERSIONS, isCdResearchVersion } from '../src/utils/cdResearchModel';
import type { DetailedMeasurement } from '../src/services/roomStorageService';

const base = { id: 'fpt-CD07', gardenId: 'cdguard-fpt-experiment', spotId: 't', locationName: 'CD07', timestamp: null, ph: 5.86, ec: null, moisture: null, temperature: null } as unknown as DetailedMeasurement;

test('slide KHKT examples: pH 6,85 and 7,53 give the power-model CRS, not the old linear one', () => {
  assert.ok(Math.abs(crsFromPH(6.85)! - 12.8) < 0.05);
  assert.ok(Math.abs(crsFromPH(7.53)! - 10.2) < 0.05);
  assert.ok(Math.abs(crsFromPH(4.445)! - 100) < 1e-6);
  assert.equal(crsFromPH(4.04972), null);
  assert.equal(crsFromPH(3.5), null);
  assert.equal(crsFromPH(Number.NaN), null);
  assert.ok(Math.abs(cdFromCRS(100) - 4.15625) < 1e-12);
});

test('stored legacy research records keep their saved number; the map colour uses the current model for display only', () => {
  const legacy = { ...base, crs: 50.13, crsVersion: LEGACY_CD_MODEL_VERSIONS[0] } as DetailedMeasurement;
  const before = JSON.stringify(legacy);
  const status = gardenTreeStatus(legacy);
  assert.equal(status.color, GARDEN_TREE_COLORS.green.color); // pH 5,86 → CRS ≈ 20,3 → thấp
  assert.match(status.label, /Chỉ số thấp/);
  assert.equal(JSON.stringify(legacy), before);
  const current = { ...base, crs: crsFromPH(5.86), crsVersion: CD_MODEL.version } as DetailedMeasurement;
  assert.equal(gardenTreeStatus(current).color, GARDEN_TREE_COLORS.green.color);
  const acidLegacy = { ...base, ph: 4.0, crs: 83.4, crsVersion: LEGACY_CD_MODEL_VERSIONS[0] } as DetailedMeasurement;
  assert.equal(gardenTreeStatus(acidLegacy).label, 'pH ngoài miền mô hình');
  assert.equal(isCdResearchVersion('rule-1'), false);
});
