import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detectCrop, type CropId } from '../src/data/leafDiseaseCatalog';
import { parseRealtimeReading } from '../src/services/realtimeReading';
import { calculateCRS } from '../src/utils/crsCalculator';
import { fieldJournal } from '../src/services/fieldJournalService';

const crops: Array<[string, CropId | undefined]> = [
  ['Sầu riêng', 'durian'], ['sau rieng', 'durian'], ['durian', 'durian'],
  ['Lúa', 'rice'], ['lua', 'rice'], ['rice', 'rice'],
  ['Xoài', 'mango'], ['xoai', 'mango'], ['mango', 'mango'],
  ['cam', 'citrus'], ['quýt', 'citrus'], ['bưởi', 'citrus'], ['chanh', 'citrus'], ['citrus', 'citrus'],
  ['Chuối', 'banana'], ['banana', 'banana'], ['Dừa', 'coconut'], ['coconut', 'coconut'],
  ['dưa hấu', undefined], ['chanh dây', undefined],
];
for (const [name, expected] of crops) test(`crop label: ${name}`, () => assert.equal(detectCrop(name), expected));

const expected = { deviceId: 'esp32-01', gardenId: 'g1', treeId: 't1', sessionId: 's1', selectedAt: 1000 };
const record = { device_id: 'esp32-01', garden_id: 'g1', tree_id: 't1', session_id: 's1', measurement_id: 'm1', ts: 2000,
  values: { ph: 6.2, ec: 200, moisture: 45, temp: 28 } };
const readingCases: Array<[string, Record<string, unknown>, boolean]> = [
  ['valid reading', record, true],
  ['wrong device', { ...record, device_id: 'other' }, false],
  ['wrong garden', { ...record, garden_id: 'g2' }, false],
  ['wrong tree', { ...record, tree_id: 't2' }, false],
  ['wrong session', { ...record, session_id: 's2' }, false],
  ['missing measurement id', { ...record, measurement_id: undefined }, false],
  ['malformed measurement id', { ...record, measurement_id: 'bad id' }, false],
  ['reading before selection', { ...record, ts: 1000 }, false],
  ['negative pH', { ...record, values: { ...record.values, ph: -1 } }, false],
  ['pH over 14', { ...record, values: { ...record.values, ph: 15 } }, false],
  ['negative EC', { ...record, values: { ...record.values, ec: -1 } }, false],
  ['EC over sensor range', { ...record, values: { ...record.values, ec: 10001 } }, false],
  ['moisture over 100%', { ...record, values: { ...record.values, moisture: 101 } }, false],
  ['temperature over sensor range', { ...record, values: { ...record.values, temp: 101 } }, false],
];
for (const [name, item, valid] of readingCases) test(`measurement: ${name}`, () => {
  const input = { '-record': item };
  if (valid) assert.equal(parseRealtimeReading(input, expected).measurementId, 'm1');
  else assert.throws(() => parseRealtimeReading(input, expected));
});
test('measurement: newer reading from another tree is ignored', () => {
  const input = { '-new': { ...record, tree_id: 't2', ts: 3000 }, '-old': record };
  assert.equal(parseRealtimeReading(input, expected).ts, 2000);
});

const crsCases: Array<[string, [number, number, number, number], number]> = [
  ['low condition', [6.5, 1.2, 65, 28], 0],
  ['low pH', [5, 1.2, 65, 28], 13],
  ['high EC', [6.5, 3, 65, 28], 6],
  ['wet soil', [6.5, 1.2, 85, 28], 6],
  ['pH and EC interaction', [5, 3, 65, 28], 29],
  ['clamp at 100', [3.5, 5, 95, 35], 100],
  ['pH boundary', [5.5, 1.2, 65, 28], 0],
  ['EC boundary', [6.5, 2.5, 65, 28], 0],
  ['moisture boundary', [6.5, 1.2, 80, 28], 0],
  ['heat without excess moisture', [6.5, 1.2, 80, 40], 0],
];
for (const [name, values, score] of crsCases) test(`CRS: ${name}`, () => assert.equal(calculateCRS(...values), score));

const storage = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) },
  window: new EventTarget(),
});
test('journal: rejects empty task', () => assert.throws(() => fieldJournal.addTask({ gardenId: 'g1', title: '' })));
test('journal: saves task', () => {
  storage.clear(); fieldJournal.addTask({ gardenId: 'g1', title: 'Kiểm tra đất' });
  assert.equal(fieldJournal.listTasks('g1')[0].title, 'Kiểm tra đất');
});
test('journal: completes task', () => {
  storage.clear(); const item = fieldJournal.addTask({ gardenId: 'g1', title: 'Kiểm tra đất' });
  assert.equal(fieldJournal.completeTask(item.id).status, 'done');
});
test('journal: keeps gardens separate', () => {
  storage.clear(); fieldJournal.addNote({ gardenId: 'g1', text: 'Lá vàng' });
  assert.equal(fieldJournal.listNotes('g2').length, 0);
});
test('journal: rejects oversized photo', () => {
  storage.clear(); assert.throws(() => fieldJournal.addNote({ gardenId: 'g1', text: 'Ảnh lá', photo: `data:image/jpeg;base64,${'A'.repeat(1_200_000)}` }));
});
