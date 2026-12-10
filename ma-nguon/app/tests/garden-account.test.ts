import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gardenStorageKeys, hasProjectGardens, isEntryAccount, selectGardenAccount } from '../src/services/gardenAccount';
import { localStorageService } from '../src/services/localStorageService';
import { DEFAULT_GARDEN } from '../src/services/demoDataService';
import { roomStorageService } from '../src/services/roomStorageService';
import { manualSoilRecord, storeTreeRecord } from '../src/services/treeMeasurementService';

test('demo123 starts empty, keeps separate gardens, and can retrieve them after switching accounts', () => {
  const backing = new Map<string, string>();
  const localStorage = {
    get length() { return backing.size; },
    key: (i: number) => [...backing.keys()][i] ?? null,
    getItem: (key: string) => backing.get(key) ?? null,
    setItem: (key: string, value: string) => backing.set(key, value),
    removeItem: (key: string) => backing.delete(key),
  };
  Object.assign(globalThis, { localStorage, window: new EventTarget() });
  const owner = { id: 'owner-firebase-uid', displayName: 'Chủ vườn', email: 'demo2103@cdguard.app', isDemo: false };
  const entry = { ...owner, id: 'entry-firebase-uid', email: 'demo123@cdguard.app' };
  assert.equal(hasProjectGardens(owner.email), true);
  assert.equal(hasProjectGardens(entry.email), false);
  assert.equal(isEntryAccount(' Demo123@cdguard.app '), true);

  selectGardenAccount(owner);
  localStorageService.saveGardens([DEFAULT_GARDEN]);
  roomStorageService.seedPhiYenMeasurements();
  assert.ok(roomStorageService.getStoredMeasurements().length > 0);

  selectGardenAccount(entry);
  assert.deepEqual(localStorageService.getGardens(), []);
  assert.deepEqual(roomStorageService.getTreeLocations(), []);
  assert.deepEqual(roomStorageService.getStoredMeasurements(), []);
  const garden = { ...DEFAULT_GARDEN, id: 'orchard-a', deviceId: '', name: 'Vườn A mới' };
  const otherGarden = { ...garden, id: 'orchard-b', name: 'Vườn B mới' };
  localStorageService.saveGardens([garden, otherGarden]);
  const tree = { id: 'tree-a1', gardenId: garden.id, spotNumber: 1, name: 'Cây 01', variety: '' };
  roomStorageService.addOrUpdateTreeLocation(tree);
  const form = new FormData();
  for (const [key, value] of Object.entries({ ph: '5,6', ec: '0,21', moisture: '50', temperature: '28', n: '0', k: '110' })) form.set(key,value);
  const row = storeTreeRecord(manualSoilRecord(garden, tree, 3, form));
  assert.deepEqual([row.gardenId, row.spotId, row.corner, row.ph, row.n, row.p, row.k], ['orchard-a', 'tree-a1', 3, 5.6, 0, null, 110]);
  assert.deepEqual(roomStorageService.getMeasurements(otherGarden.id), []);
  assert.throws(() => manualSoilRecord(otherGarden, tree, 3, form));
  form.set('ph','15');
  assert.throws(() => manualSoilRecord(garden, tree, 3, form), /pH/);

  selectGardenAccount(owner);
  assert.deepEqual(localStorageService.getGardens().map(garden=>garden.id), [DEFAULT_GARDEN.id]);
  assert.equal(roomStorageService.getStoredMeasurements().some(reading=>reading.id===row.id), false);
  assert.ok(gardenStorageKeys().every(key=>!key.includes('entry-firebase-uid')));
  selectGardenAccount(entry);
  assert.deepEqual(localStorageService.getGardens().map(garden=>garden.id), ['orchard-a','orchard-b']);
  assert.equal(roomStorageService.getMeasurements(garden.id)[0].id, row.id);
  selectGardenAccount(owner);
});
