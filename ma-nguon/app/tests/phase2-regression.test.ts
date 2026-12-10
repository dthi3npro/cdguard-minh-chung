import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { createGardenBackup, parseGardenBackup, importGardenBackup, recoverGardenImport } from '../src/services/gardenBackup';
import { createTreeSnapshotUrl, readTreeSnapshot } from '../src/services/treeSnapshot';
import { checkCareRules, parseCareEntry } from '../src/services/careRules';
import { evaluateReadingQuality } from '../src/utils/crsCalculator';
import { DEFAULT_GARDEN } from '../src/services/demoDataService';
import type { DetailedMeasurement, TreeLocation } from '../src/services/roomStorageService';
const values = new Map<string, string>(); let failKey: string | null;
const garden = { ...DEFAULT_GARDEN, id: 'phase2-memory-only' };
const now = Date.now();
const tree: TreeLocation = { id: 'tree-1', gardenId: garden.id, name: 'Cây 01 – Sầu riêng', variety: 'Ri6', spotNumber: 1, treeAge: 10, height: 5.2, canopyWidth: 4.6, row: 1, col: 2 };
const record: DetailedMeasurement = { id: 'sensor-memory', gardenId: garden.id, spotId: tree.id, locationName: tree.name, timestamp: now - 10000, savedAt: now - 5000,
  ph: 5.2, ec: 0.118, moisture: 42, temperature: 29, crs: 8, crsVersion: 'rule-2', dayStr: '15/10', timeStr: '08:00', sessionName: 'Sáng', simulated: false,
  syncedToCloud: true, corner: 2, siteContext: 'A_NEAR_DITCH', qualityFlags: ['QUANTIZED_EC_59_118'] };
beforeEach(() => {
  values.clear(); failKey = null;
  const target = new EventTarget();
  Object.assign(globalThis, { localStorage: { getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => { if (k === failKey) { failKey = null; throw Error('quota'); } values.set(k, v); }, removeItem: (k: string) => values.delete(k) },
    window: Object.assign(target, { location: { href: 'https://localhost/', origin: 'https://localhost' } }) });
});
function backup() { values.set('room_measurements', JSON.stringify([record])); values.set('room_tree_locations', JSON.stringify([tree])); return createGardenBackup(garden); }
for (const [ph, ec, moisture, suspect] of [[9, 0.118, 42, true], [3, 0.1, 42, true], [5.2, 0, 42, true], [5.2, 0.1, 4, true], [5.2, 0.059, 42, false], [5.2, 0.118, 42, false], [6, 0.2, 50, false]] as const)
  test(`phase1 quality pH=${ph} EC=${ec} moisture=${moisture}`, () => assert.equal(evaluateReadingQuality({ ph, ec, moisture }).isSuspectReading, suspect));
test('phase2 backup keeps dimensions and selected corner/context, rejects corrupt metadata', () => {
  const b = backup(); assert.equal(b.trees[0].height, 5.2); assert.equal(b.measurements[0].corner, 2); assert.equal(b.measurements[0].timestamp, record.timestamp);
  assert.equal(parseGardenBackup(JSON.stringify({ ...b, version: 2 })).version, 2);
  assert.throws(() => parseGardenBackup(JSON.stringify({ ...b, version: 3 })));
  assert.throws(() => parseGardenBackup('{"__proto__":{}}'));
  assert.throws(() => parseGardenBackup(JSON.stringify({ ...b, measurements: [{ ...record, corner: 5 }] })));
  assert.throws(() => parseGardenBackup(JSON.stringify({ ...b, measurements: [{ ...record, gardenId: 'foreign' }] })));
});
test('phase2 import preserves conflicting notes and does not resend restored sensor data', () => {
  const b = backup(); const note = { id: 'note-1', gardenId: garden.id, treeId: tree.id, text: 'Đã lưu trước', createdAt: now };
  values.set('cdguard-field-journal-v1', JSON.stringify({ version: 1, tasks: [], cases: [], notes: [note] }));
  b.notes = [{ ...note, text: 'Nội dung khác' }]; const result = importGardenBackup(b); assert.ok(result.conflicts > 0);
  assert.equal(JSON.parse(values.get('cdguard-field-journal-v1')!).notes[0].text, note.text);
  values.delete('room_measurements'); importGardenBackup(b);
  const restored = JSON.parse(values.get('room_measurements')!)[0]; assert.equal(restored.importedFromBackup, true); assert.equal(restored.syncedToCloud, false); assert.equal(restored.savedAt, record.savedAt);
  assert.equal(importGardenBackup(b).added, 0);
});
test('phase2 interrupted import rolls back every collection including research stores', () => {
  const b = backup(); const old = new Map(values); b.trees.push({ ...tree, id: 'new-tree' });
  failKey = 'cdguard-research-lab-links-v1'; assert.throws(() => importGardenBackup(b)); assert.deepEqual(values, old);
  assert.equal(values.get('cdguard-import-recovery-v1'), undefined); recoverGardenImport();
});
test('phase2 QR snapshot is portable, readonly and keeps original quality/time', () => {
  const before = new Map(values); const url = new URL(createTreeSnapshotUrl(garden, tree, record));
  assert.equal(url.origin, 'https://cdguard-vuon.thenpc47.chatgpt.site'); const snapshot = readTreeSnapshot(url)!;
  assert.equal(snapshot.name, tree.name); assert.equal(snapshot.reading?.measuredAt, record.timestamp); assert.equal(snapshot.reading?.corner, 2); assert.deepEqual(values, before);
  const flagged = readTreeSnapshot(new URL(createTreeSnapshotUrl(garden, tree, { ...record, ph: 9, crs: 0 })))!;
  assert.equal(flagged.reading?.crs, 0); assert.ok(flagged.reading?.qualityFlags?.includes('BOUNDARY_PH_HIGH'));
  url.searchParams.set('garden', 'changed'); assert.throws(() => readTreeSnapshot(url));
  assert.throws(() => readTreeSnapshot(new URL('https://example.invalid/?snapshot=broken')));
});
test('phase2 R01 distinguishes simultaneous/separate applications and ordinary Vietnamese words', () => {
  assert.equal(checkCareRules('Bón vôi cùng urê', record).find(w => w.rule === 'R01')?.severity, 'warning');
  assert.equal(checkCareRules('Không bón vôi đồng thời với đạm', record).find(w => w.rule === 'R01')?.severity, 'note');
  assert.equal(checkCareRules('Bón vôi sau mưa', record).some(w => w.rule === 'R01'), false);
  assert.equal(checkCareRules('Bón urê liều cao', record).some(w => w.rule === 'R01'), false);
  assert.ok(checkCareRules('CaO và SA', record).some(w => w.rule === 'R01'));
});
test('phase2 R02 is disabled pending sourced configuration; R03–R05 do not confuse DAP with chloride', () => {
  assert.equal(checkCareRules('KCl kali đỏ', record).some(w => w.rule === 'R02'), false);
  const p = checkCareRules('DAP liều cao', record); assert.equal(p.find(w => w.rule === 'R03')?.severity, 'warning'); assert.equal(p.some(w => w.rule === 'R02'), false);
  const organic = checkCareRules('Phân hữu cơ hoai mục và Humic/Fulvic', record); assert.ok(organic.some(w => w.rule === 'R04')); assert.ok(organic.some(w => w.rule === 'R05'));
});
test('phase2 local care extraction never invents an unobserved result', () => {
  const p = parseCareEntry('Vấn đề: lá vàng. Biện pháp: khơi rãnh.'); assert.equal(p.outcome, ''); assert.ok(p.treatment.includes('khơi rãnh'));
  assert.ok(parseCareEntry('Vấn đề: lá vàng. Biện pháp: khơi rãnh. Kết quả: đất bớt ướt.').outcome.includes('đất bớt ướt'));
});
