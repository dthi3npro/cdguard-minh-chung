import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_GARDEN } from '../src/services/demoDataService';
import { createGardenBackup, parseGardenBackup, importGardenBackup } from '../src/services/gardenBackup';
import { calculateCdResearch, type CdResearchInput } from '../src/utils/cdResearchModel';
import { saveCdAnalysis, CD_ANALYSES_KEY } from '../src/services/cdResearchHistory';
import { moduleChatScope, saveModuleChat, archiveModuleChat, readModuleChat, readModuleChatSessions } from '../src/services/moduleChatHistory';

const store = new Map<string, string>();
const garden = { ...DEFAULT_GARDEN, id: 'backup-v2-garden' };
const input: CdResearchInput = { mode: 'measured', phMeasured: 5.91, measuredAt: 1000, source: 'Fixture', gardenId: garden.id, treeId: 'tree-1', measurementId: 'reading-1', soilTexture: 'unknown', limeAmount: null, limeUnit: null, confirmedZero: false, sameExperimentalConditions: false };
beforeEach(() => {
  store.clear();
  Object.assign(globalThis, { window: new EventTarget(), localStorage: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
    key: (index: number) => [...store.keys()][index] ?? null,
    get length() { return store.size; },
  } });
  store.set('cdguard_user_profile', JSON.stringify({ id: 'account-a', displayName: 'Chủ vườn kiểm thử', isDemo: false }));
});

test('backup round-trip restores both assistants, garden/tree chats, archives and raw Cd analyses', () => {
  const mine = saveCdAnalysis(calculateCdResearch(input, 2000), 'account-a');
  const keys = [moduleChatScope('crs', garden.id), moduleChatScope('care', garden.id), moduleChatScope('crs', garden.id, 'tree-1'), moduleChatScope('care', garden.id, 'tree-1')];
  const original = new Map<string, string>();
  for (const [index, key] of keys.entries()) {
    const messages = [{ id: `message-${index}`, sender: 'user' as const, text: `Hội thoại ${index}`, timestamp: 1000 }];
    assert.equal(saveModuleChat(key, messages), true);
    assert.equal(archiveModuleChat(key, messages), true);
    original.set(key, store.get(key)!);
    original.set(`${key}:sessions`, store.get(`${key}:sessions`)!);
  }
  saveModuleChat(moduleChatScope('crs', 'other-garden'), [{ id: 'foreign-garden', sender: 'user', text: 'Không xuất', timestamp: 1000 }]);
  store.set('cdguard_module_chat_v1:account-b:crs:backup-v2-garden:@garden', JSON.stringify([{ id: 'foreign-account', sender: 'user', text: 'Không xuất', timestamp: 1000 }]));
  const backup = parseGardenBackup(JSON.stringify(createGardenBackup(garden)));
  assert.equal(backup.moduleChats?.length, 8);
  assert.doesNotMatch(JSON.stringify(backup.moduleChats), /foreign-garden|foreign-account/);
  store.clear();
  importGardenBackup(backup);
  assert.deepEqual(JSON.parse(store.get(CD_ANALYSES_KEY)!), [mine]);
  for (const [key, raw] of original) assert.deepEqual(JSON.parse(store.get(key)!), JSON.parse(raw));
  for (const key of keys) {
    assert.equal(readModuleChat(key).length, 1);
    assert.equal(readModuleChatSessions(key).length, 1);
  }
  assert.equal([...store.keys()].some(key => key.includes('account-b')), false);
});

test('backup includes this garden research analyses of the active account without altering raw results', () => {
  const mine = saveCdAnalysis(calculateCdResearch(input, 2000), 'account-a');
  saveCdAnalysis(calculateCdResearch({ ...input, gardenId: 'other-garden' }, 2000), 'account-a');
  saveCdAnalysis(calculateCdResearch(input, 2000), 'account-b');
  const raw = store.get(CD_ANALYSES_KEY);
  const backup = createGardenBackup(garden);
  assert.equal(backup.version, 2);
  assert.deepEqual(backup.researchAnalyses, [mine]);
  assert.equal(store.get(CD_ANALYSES_KEY), raw);
});

test('V1 without optional extensions imports without touching existing analyses or chats', () => {
  const legacy = JSON.parse(JSON.stringify(createGardenBackup(garden)));
  legacy.version = 1;
  delete legacy.researchAnalyses;
  delete legacy.moduleChats;
  const analysis = saveCdAnalysis(calculateCdResearch(input, 2000), 'account-a');
  const key = moduleChatScope('care', garden.id);
  const messages = [{ id: 'keep-chat', sender: 'user' as const, text: 'Giữ lại', timestamp: 1000 }];
  saveModuleChat(key, messages);
  importGardenBackup(parseGardenBackup(JSON.stringify(legacy)));
  assert.deepEqual(JSON.parse(store.get(CD_ANALYSES_KEY)!), [analysis]);
  assert.deepEqual(readModuleChat(key), messages);
});

test('import merges by account/module identity, keeps local edits and never recalculates historical analyses', () => {
  const analysis = saveCdAnalysis(calculateCdResearch(input, 2000), 'account-a');
  const key = moduleChatScope('crs', garden.id);
  saveModuleChat(key, [{ id: 'm1', sender: 'user', text: 'Bản xuất', timestamp: 1000 }]);
  const backup = createGardenBackup(garden);
  const local = { ...analysis, version: 'archived-v1', crsRaw: 37, unknownLegacyField: null };
  const otherOwner = { ...analysis, ownerScope: 'account-b', crsRaw: 12 };
  store.set(CD_ANALYSES_KEY, JSON.stringify([local, otherOwner]));
  saveModuleChat(key, [{ id: 'm1', sender: 'user', text: 'Đã sửa tại máy', timestamp: 1000 }, { id: 'm2', sender: 'assistant', text: 'Mới hơn', timestamp: 2000 }]);
  const result = importGardenBackup(backup);
  assert.ok(result.conflicts >= 2);
  assert.deepEqual(JSON.parse(store.get(CD_ANALYSES_KEY)!), [local, otherOwner]);
  assert.equal(readModuleChat(key).length, 2);
  assert.equal(readModuleChat(key)[0].text, 'Đã sửa tại máy');
  assert.equal(importGardenBackup(backup).added, 0);
});

test('malformed chat payloads and cross-garden or arbitrary storage keys are rejected before writes', () => {
  const key = moduleChatScope('crs', garden.id);
  saveModuleChat(key, [{ id: 'm1', sender: 'user', text: 'Gốc', timestamp: 1000 }]);
  const backup = createGardenBackup(garden);
  for (const storageKey of ['cdguard_user_profile', moduleChatScope('crs', 'another-garden')]) {
    const bad = structuredClone(backup);
    bad.moduleChats![0].storageKey = storageKey;
    bad.moduleChats![0].id = storageKey;
    assert.throws(() => parseGardenBackup(JSON.stringify(bad)));
  }
  const malformed = structuredClone(backup);
  (malformed.moduleChats![0].value as any[])[0].sender = ['user'];
  assert.throws(() => parseGardenBackup(JSON.stringify(malformed)));
  const duplicate = structuredClone(backup);
  const messages = duplicate.moduleChats![0].value as any[];
  messages.push({ ...messages[0], text: 'Trùng mã khác nội dung' });
  assert.throws(() => parseGardenBackup(JSON.stringify(duplicate)));
  assert.equal(readModuleChat(key)[0].text, 'Gốc');
});

test('failed import rolls back new analysis and chat keys as well as the original collections', () => {
  saveCdAnalysis(calculateCdResearch(input, 2000), 'account-a');
  const key = moduleChatScope('care', garden.id);
  saveModuleChat(key, [{ id: 'm1', sender: 'user', text: 'Gốc', timestamp: 1000 }]);
  const backup = createGardenBackup(garden);
  store.delete(CD_ANALYSES_KEY);
  store.delete(key);
  const before = [...store.entries()].sort();
  let fail = true;
  localStorage.setItem = (name, value) => {
    if (fail && name === key) { fail = false; throw new Error('QUOTA_FIXTURE'); }
    store.set(name, value);
  };
  assert.throws(() => importGardenBackup(backup), /Đã khôi phục/);
  assert.deepEqual([...store.entries()].sort(), before);
});

test('tree IDs named sessions or containing delimiters retain both active and archived chat keys', () => {
  const expected = new Map<string, string>();
  for (const treeId of ['sessions', 't:1', '@garden']) {
    const key = moduleChatScope('crs', garden.id, treeId);
    const messages = [{ id: `m-${treeId}`, sender: 'user' as const, text: treeId, timestamp: 1000 }];
    saveModuleChat(key, messages);
    archiveModuleChat(key, messages);
    expected.set(key, store.get(key)!);
    expected.set(`${key}:sessions`, store.get(`${key}:sessions`)!);
  }
  const backup = createGardenBackup(garden);
  assert.equal(backup.moduleChats?.length, 6);
  store.clear();
  importGardenBackup(backup);
  for (const [key, value] of expected) assert.deepEqual(JSON.parse(store.get(key)!), JSON.parse(value));
});
