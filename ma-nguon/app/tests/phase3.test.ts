import assert from 'node:assert/strict';
import { test, beforeEach } from 'node:test';
import { pairedStats, saveCalibration, getCalibrations, saveLabLink, getLabLinks, validLabLink, validCalibration, researchCsv, calibrationCsv, RESEARCH_COLUMNS, LAB_LINK_KEY, CALIBRATION_KEY } from '../src/services/researchData';
import { createGardenBackup, parseGardenBackup, importGardenBackup } from '../src/services/gardenBackup';
import { playMeasurementBeep, permissionDenied, cameraError, JOURNAL_QUICK_PHRASES } from '../src/services/hardwareFeedback';
import { describeEc, describePh, displayText } from '../src/services/displayMode';
import { DEFAULT_GARDEN } from '../src/services/demoDataService';
import { runCRSTests } from '../src/utils/crsCalculator.test';
import { calculateCRS, evaluateReadingQuality } from '../src/utils/crsCalculator';
import type { DetailedMeasurement } from '../src/services/roomStorageService';
import { evaluateSoilLevel } from '../src/views/RemediationTab';

const storage = new Map<string, string>();
const garden = { ...DEFAULT_GARDEN, id: 'research-garden' };
const ts = Date.UTC(2026, 9, 10, 2);
const record: DetailedMeasurement = { id: 'research-reading', gardenId: garden.id, spotId: 'tree-1', deviceId: 'esp32-01', locationName: 'Cây 1',
  timestamp: ts, savedAt: ts + 1200, firebaseSavedAt: ts + 2000, dayStr: '10/10/2026', timeStr: '09:00', sessionName: 'Sáng', ph: 5.1, ec: 0.118,
  moisture: 65, temperature: 29, crs: 10, crsVersion: 'rule-2', corner: 1, siteContext: 'A_NEAR_DITCH', syncedToCloud: true, simulated: false };
const calibration = () => ({ gardenId: garden.id, deviceId: 'esp32-01', pointCode: 'P1', referenceInstrument: 'Ref-01', measuredAt: ts,
  pairs: Array.from({ length: 3 }, () => ({ sensorPh: 5.3, referencePh: 5, sensorEc: 0.2, referenceEc: 0.19 })), notes: 'Sau hiệu chuẩn' });
beforeEach(() => {
  storage.clear();
  Object.assign(globalThis, { localStorage: { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v), removeItem: (k: string) => storage.delete(k) }, window: new EventTarget() });
});
test('original CRS regression cases remain unchanged', () => { for (const result of runCRSTests()) assert.equal(result.actual, result.expected, result.test); });
test('paired bias, MAE and sample SD do not cancel opposite errors', () => {
  const s = pairedStats([{ sensor: 5.4, reference: 5 }, { sensor: 4.6, reference: 5 }, { sensor: 5, reference: 5 }])!;
  assert.ok(Math.abs(s.bias) < 1e-12); assert.ok(Math.abs(s.mae - 0.8 / 3) < 1e-12); assert.ok(Math.abs(s.sd! - 0.4) < 1e-12);
  assert.equal(s.allWithinPhTolerance, false); assert.equal(s.n, 3);
});
test('H1 inclusive tolerance and insufficient/error cases', () => {
  assert.equal(pairedStats([{ sensor: 5.3, reference: 5 }, { sensor: 4.7, reference: 5 }])?.allWithinPhTolerance, true);
  assert.equal(pairedStats([{ sensor: 5.30001, reference: 5 }])?.allWithinPhTolerance, false);
  assert.equal(pairedStats([{ sensor: 5, reference: 5 }])?.sd, null);
  assert.equal(pairedStats([]), null); assert.equal(pairedStats([{ sensor: NaN, reference: 5 }]), null);
  assert.equal(pairedStats([{ sensor: Number.MAX_VALUE, reference: -Number.MAX_VALUE }]), null);
});
test('calibration saves exactly three valid pairs scoped to garden', () => {
  const row = saveCalibration(calibration()); assert.equal(validCalibration(row), true); assert.equal(getCalibrations(garden.id).length, 1);
  assert.equal(getCalibrations('another').length, 0);
  assert.throws(() => saveCalibration({ ...calibration(), pairs: calibration().pairs.slice(0, 2) }));
  assert.throws(() => saveCalibration({ ...calibration(), pairs: [{ sensorPh: 15, referencePh: 5, sensorEc: 0, referenceEc: 0 }, ...calibration().pairs.slice(1)] }));
  assert.throws(() => saveCalibration({ ...calibration(), measuredAt: NaN }));
});
test('lab link preserves measurement values and three timestamps; zero is not missing', () => {
  const original = JSON.stringify(record);
  const first = saveLabLink(record, { bagCode: 'PY-C03-G1', totalCdMgKg: 1.25, availableCdUgKg: 180, referencePh: 5.2, referenceEcDsM: 0.12, method: 'ICP-MS' });
  const next = saveLabLink(record, { bagCode: 'PY-C03-G1', totalCdMgKg: 0, availableCdUgKg: 0, treatment: 'ĐC', experimentDay: 0, potCode: 'DC-01' });
  assert.equal(first.id, next.id); assert.equal(first.createdAt, next.createdAt); assert.equal(getLabLinks(garden.id).length, 1);
  assert.equal(next.totalCdMgKg, 0); assert.equal(next.experimentDay, 0); assert.equal(next.measuredAt, ts);
  assert.equal(JSON.stringify(record), original);
  assert.throws(() => saveLabLink({ ...record, spotId: 'wrong-tree' }, { bagCode: 'new' }));
  assert.throws(() => saveLabLink({ ...record, timestamp: ts + 1 }, { bagCode: 'new' }));
  assert.throws(() => saveLabLink({ ...record, simulated: true }, { bagCode: 'fake' }));
});
test('lab validation rejects negative, invalid dates, incomplete pot design, and malformed fields', () => {
  const base = saveLabLink(record, { bagCode: 'B1' });
  for (const change of [{ totalCdMgKg: -1 }, { availableCdUgKg: NaN }, { treatment: 'V1' }, { experimentDay: 7 }, { method: 'unknown' },
    { labReportedOn: '2026-02-30' }, { labReportedOn: '2026-13-01' }, { referencePh: 15 }, { referenceEcDsM: -1 }, { bagCode: '' }]) assert.equal(validLabLink({ ...base, ...change }), false, JSON.stringify(change));
  assert.equal(validLabLink({ ...base, treatment: 'M2', potCode: 'M2-03', experimentDay: 14, labReportedOn: '2026-10-15', method: 'AAS_GRAPHITE' }), true);
});
test('paired CSV includes units, original data, source timestamps and safe spreadsheet cells', () => {
  const lab = saveLabLink(record, { bagCode: '=BAD()', totalCdMgKg: 1.25, availableCdUgKg: 180, referencePh: 5.2, referenceEcDsM: 0.12 });
  const csv = researchCsv([record], [lab]);
  assert.ok(csv.startsWith('\uFEFF')); assert.equal(csv.split('\r\n')[0].split(',').length, RESEARCH_COLUMNS.length);
  for (const c of ['available_cd_cacl2_0_01m_ug_kg', 'total_cd_mg_kg', 'quality_flags', 'baseline_ph_lt_5_5', 'internal_crs_ge_50']) assert.ok(csv.includes(c));
  assert.ok(csv.includes("'=BAD()")); assert.ok(csv.includes('"180"')); assert.ok(csv.includes('QUANTIZED_EC_59_118'));
  for (const time of [ts, ts + 1200, ts + 2000]) assert.ok(csv.includes(new Date(time).toISOString()));
  const wrong = researchCsv([record], [{ ...lab, treeId: 'other' }]); assert.ok(!wrong.includes("'=BAD()"));
  const missing = researchCsv([{ ...record, savedAt: undefined, firebaseSavedAt: undefined }], []);
  assert.ok(!missing.includes('Invalid')); assert.ok(!missing.includes('undefined'));
});
test('H1 CSV includes EC statistics and preserves negative numeric errors for Excel statistics', () => {
  const row = saveCalibration({ ...calibration(), pointCode: ' =BAD()', pairs: calibration().pairs.map(p => ({ ...p, sensorPh: 4.9 })) });
  const csv = calibrationCsv([row]);
  assert.ok(csv.includes('bias_ec_ds_m')); assert.ok(csv.includes('sd_ec_ds_m'));
  assert.ok(csv.includes("' =BAD()")); assert.ok(!csv.includes("'-0.099")); assert.ok(csv.includes('"-0.099'));
});
test('new research records survive backup/import and legacy backup stays compatible', () => {
  storage.set('room_measurements', JSON.stringify([record]));
  saveCalibration(calibration()); saveLabLink(record, { bagCode: 'B1', treatment: 'V1', potCode: 'V1-01', experimentDay: 7, availableCdUgKg: 180 });
  const backup = createGardenBackup(garden); assert.equal(backup.calibrationLogs.length, 1); assert.equal(backup.labLinks.length, 1);
  storage.clear(); importGardenBackup(backup);
  assert.equal(getCalibrations(garden.id).length, 1); assert.equal(getLabLinks(garden.id)[0].availableCdUgKg, 180);
  const restored = JSON.parse(storage.get('room_measurements')!)[0]; assert.equal(restored.timestamp, ts); assert.equal(restored.savedAt, ts + 1200); assert.equal(restored.firebaseSavedAt, ts + 2000); assert.equal(restored.syncedToCloud, false);
  const result = importGardenBackup(backup); assert.equal(result.added, 0);
  const legacy = JSON.parse(JSON.stringify(backup)); delete legacy.calibrationLogs; delete legacy.labLinks;
  assert.equal(parseGardenBackup(JSON.stringify(legacy)).labLinks.length, 0);
  assert.throws(() => parseGardenBackup(JSON.stringify({ ...backup, calibrationLogs: [{ ...backup.calibrationLogs[0], pairs: [] }] })));
  assert.throws(() => parseGardenBackup(JSON.stringify({ ...backup, labLinks: [{ ...backup.labLinks[0], gardenId: 'wrong' }] })));
});
test('two devices labeling one reading merge safely without replacing existing label', () => {
  const local = saveLabLink(record, { bagCode: 'keep-local' });
  const backup = createGardenBackup(garden); backup.labLinks = [{ ...local, id: 'from-other-device', bagCode: 'incoming' }];
  importGardenBackup(backup); const labs = getLabLinks(garden.id); assert.equal(labs.length, 1); assert.equal(labs[0].bagCode, 'keep-local');
});
test('failed storage never reports calibration or lab success', () => {
  globalThis.localStorage.setItem = () => { throw new Error('quota'); };
  assert.throws(() => saveCalibration(calibration()), /quota/); assert.throws(() => saveLabLink(record, { bagCode: 'B1' }), /quota/);
  assert.equal(storage.has(CALIBRATION_KEY), false); assert.equal(storage.has(LAB_LINK_KEY), false);
});
test('offline oscillator feedback: one 880Hz or two 300Hz tones, bounded duration', () => {
  const frequencies: number[] = [], starts: number[] = [], stops: number[] = [];
  const context = { state: 'running', currentTime: 10, destination: {}, createOscillator: () => ({ connect() {}, disconnect() {}, frequency: { setValueAtTime: (v: number) => frequencies.push(v) }, start: (at: number) => starts.push(at), stop: (at: number) => stops.push(at) }),
    createGain: () => ({ connect() {}, disconnect() {}, gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} } }) } as unknown as AudioContext;
  assert.equal(playMeasurementBeep(context), true); assert.deepEqual(frequencies, [880]);
  frequencies.length = 0; starts.length = 0; stops.length = 0;
  assert.equal(playMeasurementBeep(context, true), true); assert.deepEqual(frequencies, [300, 300]); assert.ok(starts[1] > stops[0]); assert.ok(stops[1] - starts[0] < 0.5);
  assert.equal(playMeasurementBeep(null), false); assert.equal(playMeasurementBeep({ state: 'suspended' } as AudioContext), false);
  assert.equal(playMeasurementBeep({ ...context, createOscillator: () => { throw new Error('unsupported'); } } as AudioContext), false);
});
test('camera/microphone permission fallback works without supported Permissions API', async () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  try {
    Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true }); assert.equal(await permissionDenied('camera'), false);
    Object.defineProperty(globalThis, 'navigator', { value: { permissions: { query: async () => ({ state: 'denied' }) } }, configurable: true }); assert.equal(await permissionDenied('microphone'), true);
    Object.defineProperty(globalThis, 'navigator', { value: { permissions: { query: async () => { throw new Error('unsupported'); } } }, configurable: true }); assert.equal(await permissionDenied('camera'), false);
  } finally { if (original) Object.defineProperty(globalThis, 'navigator', original); }
  assert.ok(cameraError(new DOMException('denied', 'NotAllowedError')).includes('Quyền'));
  assert.equal(JOURNAL_QUICK_PHRASES.length, 4);
});
test('farmer copy hides internals without asserting Cd safety or soil salinity', () => {
  assert.ok(!/rule-2|esp32-01|Firebase/.test(displayText('rule-2 esp32-01 Firebase', 'farmer')));
  assert.equal(displayText('rule-2', 'research'), 'rule-2'); assert.ok(describePh(5.1).includes('Đất chua'));
  assert.ok(describePh(9).includes('đo lại')); assert.ok(!describeEc(0.14).includes('Không mặn'));
  assert.equal(calculateCRS(9, 0.118, 65, 29), 0); assert.equal(evaluateReadingQuality({ ph: 9, ec: 0.118, moisture: 65 }).isSuspectReading, true);
  assert.notEqual(evaluateSoilLevel(9, 0.118, 65).level, 'safe');
  assert.ok(evaluateSoilLevel(9, 0.118, 65).badgeBg.includes('purple'));
});
