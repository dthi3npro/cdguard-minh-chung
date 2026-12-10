import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { PHI_YEN_READINGS, PHI_YEN_GARDEN_ID, getPhiYenAverage } from '../src/data/phiYenReadings';
import { roomStorageService, type DetailedMeasurement } from '../src/services/roomStorageService';
import { readingPhIndex, isRecordedFieldMeasurement } from '../src/services/phIndex';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PhiYenRawReadings } from '../src/components/PhiYenRawReadings';
import { gardenOverviewRecords, gardenOverviewValues } from '../src/services/gardenOverview';
import { scopedTreeMeasurements } from '../src/services/gardenLayout';
import { DEFAULT_GARDEN } from '../src/services/demoDataService';
import { createGardenBackup, parseGardenBackup, importGardenBackup } from '../src/services/gardenBackup';
import { CD_ANALYSES_KEY, readCdAnalyses } from '../src/services/cdResearchHistory';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  Object.assign(globalThis, { window: new EventTarget(), localStorage: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
    key: (index: number) => [...store.keys()][index] ?? null,
    get length() { return store.size; },
  } });
});
const legacy = () => PHI_YEN_READINGS.map(r => ({
  ...r, gardenId: PHI_YEN_GARDEN_ID, spotId: `${PHI_YEN_GARDEN_ID}-tree-${Number(r.treeId.slice(1))}`,
  locationName: r.treeId, dayStr: 'nguồn', timeStr: 'nguồn', sessionName: 'Trưa' as const,
  crs: 42, crsVersion: 'rule-2', syncedToCloud: false,
}));

test('Phi Yến: source stays 120; fresh install uses 50 eligible records and retains 60 field originals', () => {
  roomStorageService.seedPhiYenMeasurements();
  assert.equal(PHI_YEN_READINGS.length, 120);
  assert.equal(roomStorageService.getMeasurements(PHI_YEN_GARDEN_ID).length, 50);
  assert.equal(roomStorageService.getRawMeasurements(PHI_YEN_GARDEN_ID).length, 60);
  const raw = roomStorageService.getRawMeasurements(PHI_YEN_GARDEN_ID);
  for (const source of PHI_YEN_READINGS.filter(r => r.phase === 'truoc-mua')) {
    const saved = raw.find(r => r.id === source.id)!;
    for (const key of ['ph', 'ec', 'moisture', 'temperature', 'timestamp'] as const) assert.equal(saved[key], source[key]);
  }
  const eligible = PHI_YEN_READINGS.filter(r => r.phase === 'truoc-mua' && r.ph !== 9 && !(r.treeId === 'C14' && [2, 3].includes(r.spot)));
  assert.equal(eligible.length, 50);
  assert.equal(getPhiYenAverage().ph, eligible.reduce((n, r) => n + r.ph, 0) / 50);
  assert.equal(getPhiYenAverage().crs, null);
});

test('legacy rows are filtered without rewriting any raw numbers or saved scores, including on append', () => {
  const rows = legacy();
  roomStorageService.saveMeasurements(rows);
  const key = [...store.keys()].find(k => store.get(k) === JSON.stringify(rows))!;
  const before = store.get(key);
  assert.equal(roomStorageService.getMeasurements(PHI_YEN_GARDEN_ID).length, 50);
  assert.equal(store.get(key), before);
  roomStorageService.addMeasurement({ ...rows[0], id: 'other-reading', gardenId: 'other', syncedToCloud: true });
  const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id);
  assert.deepEqual(JSON.parse(store.get(key)!).filter((r: DetailedMeasurement) => r.id !== 'other-reading').sort(byId), [...rows].sort(byId));
});

test('all ten reviewed readings and all sixty simulated readings cannot produce current CRS', () => {
  const excluded = legacy().filter(r => r.phase === 'sau-mua' || r.ph === 9 || (r.treeId === 'C14' && [2, 3].includes(r.spot)));
  assert.equal(excluded.length, 70);
  for (const r of excluded) assert.equal(readingPhIndex({ id: PHI_YEN_GARDEN_ID }, { ...r, simulated: false, recordedInField: true }).score, null, r.id);
  assert.equal(isRecordedFieldMeasurement(PHI_YEN_GARDEN_ID, 'phi-yen-sau-mua-1'), false);
});

test('raw screen explains eight unstable pH points and two unknown-cause moisture points', () => {
  roomStorageService.saveMeasurements(legacy());
  const html = renderToStaticMarkup(React.createElement(PhiYenRawReadings, { gardenId: PHI_YEN_GARDEN_ID }));
  assert.match(html, /60 lần đo · 10 nghi ngờ/);
  assert.equal((html.match(/đầu dò chưa ổn định – bấm đo ngay sau khi cắm/g) || []).length, 8);
  assert.equal((html.match(/ẩm 100%, chưa rõ nguyên nhân/g) || []).length, 2);
  assert.doesNotMatch(html, /phi-yen-sau-mua-/);
  assert.match(html, /Điểm lịch sử gốc: 42/);
});

test('overview/tree analytics also exclude review points when handed raw records directly', () => {
  const rows = legacy();
  const ids = [...new Set(rows.map(r => r.spotId))];
  assert.equal(gardenOverviewRecords(rows, PHI_YEN_GARDEN_ID, ids).length, 50);
  assert.equal(gardenOverviewValues(rows).counts.ph, 50);
  assert.equal(scopedTreeMeasurements(rows, PHI_YEN_GARDEN_ID, `${PHI_YEN_GARDEN_ID}-tree-14`).length, 1);
});

test('backup/import retains legacy raw readings and stored CRS; read policy still applies after import', () => {
  const rows = legacy();
  roomStorageService.saveMeasurements(rows);
  const backup = parseGardenBackup(JSON.stringify(createGardenBackup(DEFAULT_GARDEN)));
  assert.deepEqual(backup.measurements, rows);
  store.clear();
  importGardenBackup(backup);
  const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id);
  assert.deepEqual(roomStorageService.getStoredMeasurements(PHI_YEN_GARDEN_ID).sort(byId), rows.map(r => ({ ...r, importedFromBackup: true })).sort(byId));
  assert.equal(roomStorageService.getMeasurements(PHI_YEN_GARDEN_ID).length, 50);
});

test('previously saved analysis of a suspect point stays stored but is excluded from CRS history', () => {
  const result = readingPhIndex({ id: PHI_YEN_GARDEN_ID }, { ...legacy()[0], recordedInField: true }).analysis!;
  const raw = JSON.stringify([{ ...result, id: 'old-analysis', gardenId: PHI_YEN_GARDEN_ID,
    treeId: 'tree', ownerScope: 'guest', input: { ...result.input, measurementId: 'phi-yen-truoc-mua-18' } }]);
  store.set(CD_ANALYSES_KEY, raw);
  assert.equal(readCdAnalyses(PHI_YEN_GARDEN_ID).length, 0);
  assert.equal(store.get(CD_ANALYSES_KEY), raw);
});
