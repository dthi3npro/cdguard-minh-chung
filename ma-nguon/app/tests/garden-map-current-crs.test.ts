import test from 'node:test';
import assert from 'node:assert/strict';
import { gardenTreeStatus, GARDEN_TREE_COLORS } from '../src/config/gardenTreeVisuals';
import { PH_INDEX_VERSION } from '../src/services/phIndex';
import type { DetailedMeasurement } from '../src/services/roomStorageService';

const saved = { id: 'sensor-ui-fixture', gardenId: 'ui-fixture', spotId: 'tree-1',
  timestamp: 1793034000000, locationName: 'Cây kiểm thử', ph: 5.86,
  ec: 0.2, moisture: 45, temperature: 28, crs: null, crsVersion: PH_INDEX_VERSION,
  simulated: false, deviceId: 'ui-device' } as DetailedMeasurement;

test('map colours a saved sensor pH using the current model when the stored legacy snapshot has no CRS', () => {
  const before = JSON.stringify(saved);
  // pH 5.86 gives CRS about 20.3 in the approved model: illustrative low band.
  const status = gardenTreeStatus({ ...saved, crsVersion: undefined });
  assert.ok(status.crsValue !== null);
  assert.equal(status.color, GARDEN_TREE_COLORS.green.color);
  assert.match(status.label, /CRS 20,3 · Chỉ số thấp/);
  assert.equal(JSON.stringify(saved), before);
});

test('current display uses the approved four illustrative bands without writing scores', () => {
  for (const [ph, band] of [[4.55, 'red'], [4.7, 'orange'], [5.1, 'yellow'], [5.86, 'green']] as const) {
    const record = { ...saved, ph };
    assert.equal(gardenTreeStatus(record).color, GARDEN_TREE_COLORS[band].color);
    assert.equal(record.crs, null);
  }
});

test('undefined and above-scale model values are not presented as a normal illustrative band', () => {
  assert.equal(gardenTreeStatus({ ...saved, ph: 4 }).label, 'pH ngoài miền mô hình');
  assert.equal(gardenTreeStatus({ ...saved, ph: 4.1 }).label, 'Ngoài thang mô hình');
});

test('missing provenance and simulated readings do not gain a derived current CRS colour', () => {
  for (const record of [{ ...saved, simulated: true }, { ...saved, id: 'unknown-source', simulated: undefined, deviceId: undefined }]) {
    assert.equal(gardenTreeStatus(record).color, GARDEN_TREE_COLORS.gray.color);
    assert.equal(record.crs, null);
  }
});

test('suspect sensor quality keeps the existing inspection warning instead of a normal model colour', () => {
  const status = gardenTreeStatus({ ...saved, ph: 8.9 });
  assert.equal(status.color, GARDEN_TREE_COLORS.orange.color);
  assert.equal(status.label, 'Kiểm tra mẫu');
});
