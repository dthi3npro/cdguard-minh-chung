import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { applyNutrientDraft, readNutrientEstimates, readSensorNutrients } from '../src/services/nutrientEstimates';
import { buildMonitoringSeries } from '../src/services/gardenMonitoring';
import { monitoringCSV, monitoringDay, inMonitoringWindow, inMonitoringScope } from '../src/services/monitoringExport';
import { validateSurveyReading, persistSurveyReading } from '../src/services/surveyReading';
import { parseRecordToReading } from '../src/services/firebaseService';
import { parseRealtimeReading } from '../src/services/realtimeReading';
import { applyRealtimeToTree } from '../src/services/saveRealtimeTree';
import { roomStorageService } from '../src/services/roomStorageService';
import { recordForSelectedTree } from '../src/services/treeMeasurementService';
import { DEFAULT_GARDEN } from '../src/services/demoDataService';
import { enforcePendingCrs, PENDING_CRS_NOTICE } from '../src/services/pendingCrsGuard';
import { createGardenBackup, importGardenBackup, parseGardenBackup } from '../src/services/gardenBackup';

const storage = new Map<string, string>();
beforeEach(() => {
  storage.clear();
  Object.assign(globalThis, { localStorage: { getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value), removeItem: (key: string) => storage.delete(key) }, window: new EventTarget() });
});
const now = new Date('2026-10-19T12:00:00').getTime();
const garden = { ...DEFAULT_GARDEN, id: 'g1' };
const tree = { id: 't1', gardenId: 'g1', name: 'Cây 01', spotNumber: 1, variety: '', treeAge: 1, height: 1, canopyWidth: 1 };
const base = { timestamp: now, ph: 5.12345, ec: 0.123456, moisture: 61.345, temperature: 28.234, crs: null };
const packet = { device_id: garden.deviceId, ts: now, values: { ph: base.ph, ec: 123.456, moisture: base.moisture, temp: base.temperature, n: 0, p: null } };

test('unlabeled nutrients never silently become sensor readings when unchanged or edited', () => {
  const unchanged = applyNutrientDraft({ n: 0 }, { n: '0.0', p: '', k: '' });
  assert.equal(unchanged.n, 0); assert.equal(unchanged.nutrientSources, undefined);
  const edited = applyNutrientDraft({ n: 2 }, { n: '3', p: '', k: '' });
  assert.equal(edited.nutrientSources?.n, 'manual'); assert.equal(edited.sensorNutrients, undefined);
});
test('hardware sources and original sensor zero survive repeated edits and metadata parsing', () => {
  const sensor = readSensorNutrients({ n: 0, p: null });
  assert.equal(sensor.nutrientSources?.n, 'sensor');
  const first = applyNutrientDraft(sensor, { n: '8', p: '', k: '' });
  const second = applyNutrientDraft(first, { n: '9', p: '', k: '' });
  assert.deepEqual(second.sensorNutrients, { n: 0 });
  assert.deepEqual(readNutrientEstimates(second), second);
  assert.equal(applyNutrientDraft(second, { n: '', p: '', k: '' }).sensorNutrients?.n, 0);
});
test('invalid nutrient values, provenance and sensor originals are rejected', () => {
  for (const n of [-1, NaN, Infinity, '0']) assert.throws(() => readNutrientEstimates({ n }));
  assert.throws(() => readNutrientEstimates({ sensorNutrients: { n: -1 } }));
  assert.throws(() => readNutrientEstimates({ nutrientSources: { n: 'invented' } }));
});
test('each plotted metric has its own valid sample count, including nutrients with a missing core metric', () => {
  const series = buildMonitoringSeries([{ ...base, n: 0, p: null }, { ...base, ph: NaN, moisture: -1, n: 10, p: 4 }], true);
  assert.equal(series[0].ph, 5.123); assert.equal(series[0].moisture, 61.345);
  assert.equal(series[0].n, 5); assert.equal(series[0].p, 4); assert.equal(series[0].k, null);
  assert.equal(series[0].crs, null);
});
test('date filters use local full calendar dates, hour bounds, and reject invalid/reversed ranges', () => {
  assert.equal(inMonitoringWindow(now, { now, day: monitoringDay(now) }), true);
  assert.equal(inMonitoringWindow(new Date('2025-10-19T12:00:00').getTime(), { now, day: monitoringDay(now) }), false);
  assert.equal(inMonitoringWindow(now - 7 * 3600000, { now, hours: 6 }), false);
  assert.equal(inMonitoringWindow(now - 7 * 3600000, { now, hours: 12 }), true);
  assert.equal(inMonitoringWindow(now + 1, { now, hours: 24 }), false);
  assert.equal(inMonitoringWindow(new Date('2026-10-19T00:00:00').getTime(), { now, from: '2026-10-19', to: '2026-10-19' }), true);
  assert.equal(inMonitoringWindow(now, { now, from: '2026-10-20', to: '2026-10-19' }), false);
  assert.equal(inMonitoringWindow(now, { now, from: 'bad' }), false);
  assert.equal(inMonitoringWindow(now, { now, from: '2026-02-30' }), false);
});
test('CSV quotes commas/quotes and formulas, preserves sensor originals, never substitutes missing NPK with zero', () => {
  const csv = monitoringCSV([{ ...base, id: 'r1', gardenId: 'g1', spotId: 't1', locationName: '=Cây,"01"',
    n: 3, p: 0, nutrientSources: { n: 'manual' }, sensorNutrients: { n: 0 }, savedAt: now + 1 },
    { ...base, id: 'other', gardenId: 'g2', locationName: 'Other garden' }], 'g1');
  const lines = csv.slice(1).split('\r\n');
  const fields = (line: string) => [...line.matchAll(/"((?:[^"]|"")*)"(?:,|$)/g)].map(match => match[1].replace(/""/g, '"'));
  const headers = fields(lines[0]), row = fields(lines[1]);
  assert.equal(lines.length, 2); assert.equal(row.length, headers.length);
  assert.equal(row[3], '\'=Cây,"01"'); assert.equal(row[5], String(now)); assert.equal(row[7], String(now + 1));
  assert.equal(row[14], '0'); assert.equal(row[15], ''); assert.equal(row[19], '0'); assert.equal(row[23], '');
});
test('both hardware parsers preserve original precision, zero, optional nutrients and original time', () => {
  const legacy = parseRecordToReading(packet).data!;
  const strict = parseRealtimeReading({ key: packet });
  assert.equal(legacy.ph, base.ph); assert.equal(legacy.ec, packet.values.ec / 1000);
  assert.equal(legacy.temp, base.temperature); assert.equal(legacy.ts, now); assert.equal(legacy.n, 0);
  assert.equal(strict.ts, now); assert.equal(strict.n, 0); assert.equal(strict.k, undefined);
});
test('saving cannot reassign an explicitly bound packet to another garden/tree even without expected target', () => {
  roomStorageService.saveTreeLocations([tree]);
  const reading = parseRealtimeReading({ key: packet });
  assert.throws(() => applyRealtimeToTree(garden, tree, { ...reading, gardenId: 'wrong' }, now));
  assert.throws(() => applyRealtimeToTree(garden, tree, { ...reading, treeId: 'wrong' }, now));
  assert.throws(() => recordForSelectedTree(garden, tree, { success: true, online: true,
    data: { deviceId: garden.deviceId, ts: now, ph: 5, ec: 0.2, moisture: 50, temp: 28, treeName: 'Other tree' } }, 0, now, true));
  assert.equal(roomStorageService.getMeasurements().length, 0);
});
test('survey requires full garden/tree/corner/session binding and rejects missing time/invalid NPK', () => {
  const expected = { deviceId: garden.deviceId, gardenId: 'g1', sessionId: 's1', treeIndex: 1, spotIndex: 2 };
  const incoming = { deviceId: garden.deviceId, ts: now, ph: 5, ec: 0.2, moisture: 50, temp: 28, n: 0,
    raw: { garden_id: 'g1', session_id: 's1', tree_num: 1, spot_num: 2 } };
  assert.equal(validateSurveyReading(incoming, expected, now).n, 0);
  for (const field of ['garden_id', 'session_id', 'tree_num', 'spot_num']) {
    assert.throws(() => validateSurveyReading({ ...incoming, raw: { ...incoming.raw, [field]: undefined } }, expected, now));
  }
  assert.throws(() => validateSurveyReading({ ...incoming, ts: 0 }, expected, now));
  assert.throws(() => validateSurveyReading({ ...incoming, n: -1 }, expected, now));
});
test('backup/import preserves manual annotations, sensor originals, null CRS and original timestamps', () => {
  roomStorageService.saveTreeLocations([tree]);
  const reading = parseRealtimeReading({ key: packet });
  applyRealtimeToTree(garden, tree, reading, now, undefined, { n: '4', p: '', k: '' });
  const backup = createGardenBackup(garden);
  storage.clear(); importGardenBackup(parseGardenBackup(JSON.stringify(backup)));
  const restored = roomStorageService.getMeasurements('g1')[0];
  assert.equal(restored.timestamp, now); assert.equal(restored.n, 4); assert.equal(restored.sensorNutrients?.n, 0);
  assert.equal(restored.nutrientSources?.n, 'manual'); assert.equal(restored.k, null); assert.equal(restored.crs, null);
});
test('AI output guard blocks invented CRS scores/classifications without altering raw observations', () => {
  for (const text of ['CRS = 0/100, an toàn', 'CRS nguy cơ thấp', 'Tính điểm CRS từ pH 5.2']) assert.equal(enforcePendingCrs(text), PENDING_CRS_NOTICE);
  assert.equal(enforcePendingCrs('pH 5.2, EC 0.2. CRS: chưa có số liệu.'), 'pH 5.2, EC 0.2. CRS: chưa có số liệu.');
});

test('survey writes the exact existing tree with original time, no invented NPK or old CRS', () => {
  roomStorageService.saveTreeLocations([tree, { ...tree, id: 't10', spotNumber: 10 }, { ...tree, id: 'other', gardenId: 'g2' }]);
  const incoming = { deviceId: garden.deviceId, ts: now, ph: 5.12345, ec: 0.123456, moisture: 50, temp: 28,
    raw: { garden_id: 'g1', session_id: 's1', tree_num: 1, spot_num: 2 } };
  const saved = persistSurveyReading(incoming, garden, 's1', 1, 2, now);
  assert.equal(saved.gardenId, 'g1'); assert.equal(saved.spotId, 't1'); assert.equal(saved.corner, 2);
  assert.equal(saved.timestamp, now); assert.equal(saved.ph, 5.12345); assert.equal(saved.ec, 0.123456);
  assert.equal(saved.n, undefined); assert.equal(saved.crs, null); assert.equal(saved.syncedToCloud, false);
  assert.equal(persistSurveyReading(incoming, garden, 's1', 1, 2, now).id, saved.id);
  assert.equal(roomStorageService.getMeasurements('g1').length, 1);
  assert.equal(roomStorageService.getMeasurements('g1', 't10').length, 0);
  assert.equal(roomStorageService.getMeasurements('g2').length, 0);
  assert.throws(() => persistSurveyReading({ ...incoming, raw: { ...incoming.raw, tree_num: 3 } }, garden, 's1', 3, 2, now));
});

test('demo hourly samples never acquire legacy CRS scores or fabricated nutrient values', () => {
  const script = `import {roomStorageService} from './src/services/roomStorageService.ts';
    const storage=new Map();Object.assign(globalThis,{window:new EventTarget(),localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)}});
    roomStorageService.saveTreeLocations([${JSON.stringify(tree)}]);roomStorageService.seedRecentDemoTimeline('g1');console.log(JSON.stringify(roomStorageService.getMeasurements('g1')));`;
  const run=spawnSync(process.execPath,['--import','tsx','--input-type=module','-e',script],{encoding:'utf-8',env:{...process.env,VITE_APP_PROFILE:'demo',VITE_DEMO_MODE:'true'}});
  assert.equal(run.status,0,run.stderr);
  const rows=JSON.parse(run.stdout);
  assert.equal(rows.length, 4);
  for (const row of rows) { assert.equal(row.crs, null); assert.equal(row.n, undefined); assert.equal(row.p, undefined); assert.equal(row.k, undefined); }
});

test('tree/garden/time scope is identical for nutrients, charts and CSV, including unknown explicit IDs', () => {
  const trees = [tree, { ...tree, id: 't10', spotNumber: 10 }];
  const rows = [
    { ...base, id: 'good', gardenId: 'g1', spotId: 't1', locationName: 'Cây 01', n: 0 },
    { ...base, id: 'other-tree', gardenId: 'g1', spotId: 't10', locationName: 'Cây 01', n: 999 },
    { ...base, id: 'other-garden', gardenId: 'g2', spotId: 't1', locationName: 'Cây 01', n: 999 },
    { ...base, id: 'unknown-id', gardenId: 'g1', spotId: 'foreign', locationName: 'Cây 01', n: 999 },
    { ...base, id: 'old', gardenId: 'g1', spotId: 't1', locationName: 'Cây 01', timestamp: now - 25 * 3600000, n: 999 },
  ];
  const filtered = rows.filter(row => inMonitoringScope(row, 'g1', 't1', trees) && inMonitoringWindow(row.timestamp, { now, hours: 24 }));
  assert.deepEqual(filtered.map(row => row.id), ['good']);
  assert.equal(buildMonitoringSeries(filtered, true)[0].n, 0);
  assert.doesNotMatch(monitoringCSV(filtered, 'g1'), /999/);
  assert.equal(inMonitoringScope({ locationName: 'Cây 01' }, 'g1', 't1', trees), true);
  assert.equal(inMonitoringScope({ locationName: 'Cây 10' }, 'g1', 't1', trees), false);
});
