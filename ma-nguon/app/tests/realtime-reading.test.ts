import assert from 'node:assert/strict';
import { parseRealtimeReading } from '../src/services/realtimeReading';

const ts = Date.now();
const expected = { deviceId: 'esp32-01', gardenId: 'garden-a', treeId: 'tree-1', sessionId: 'session-1', selectedAt: ts - 5000 };
const record = {
  device_id: expected.deviceId, garden_id: expected.gardenId, tree_id: expected.treeId,
  session_id: expected.sessionId, measurement_id: 'press-1', sample_count: 3,
  ts, values: { ph: 6.2, ec: 216, moisture: 42.3, temp: 26.4 },
};
const newerOtherTree = { ...record, tree_id: 'tree-2', measurement_id: 'press-2', ts: ts + 100 };
const matched = parseRealtimeReading({ '-new': newerOtherTree, '-old': record }, expected);
assert.equal(matched.key, '-old');
assert.equal(matched.treeId, 'tree-1');
assert.equal(matched.measurementId, 'press-1');
assert.equal(matched.sampleCount, 3);

for (const invalid of [
  { ...record, tree_id: 'tree-2' },
  { ...record, session_id: 'session-2' },
  { ...record, device_id: 'esp32-02' },
  { ...record, measurement_id: undefined },
  { ...record, measurement_id: 'bad.id' },
  { ...record, ts: expected.selectedAt },
  { ...record, values: { ...record.values, moisture: 177.9 } },
]) {
  assert.throws(() => parseRealtimeReading({ key: invalid }, expected));
}
console.log('PASS: chỉ nhận đúng máy, vườn, cây, phiên và lần đo mới; bỏ qua bản ghi cây khác đến trễ.');
