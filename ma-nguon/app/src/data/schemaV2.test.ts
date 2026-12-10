import assert from 'node:assert/strict';
import test from 'node:test';
import { crsLevelV2 } from './schemaV2';

test('phân loại CRS v2 đúng bốn ngưỡng', () => {
  assert.equal(crsLevelV2(0), 'xanh');
  assert.equal(crsLevelV2(19), 'xanh');
  assert.equal(crsLevelV2(20), 'vang');
  assert.equal(crsLevelV2(50), 'cam');
  assert.equal(crsLevelV2(80), 'do');
  assert.equal(crsLevelV2(100), 'do');
});
