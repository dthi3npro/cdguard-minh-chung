import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { gardenLayoutError, savedGardenLayout } from '../src/services/gardenLayout';
import { GardenLayoutFields } from '../src/components/GardenLayoutFields';
import { MetricSummaryCard } from '../src/components/MetricSummaryCard';
import { FIRST_USE_GUIDE_KEY, FIRST_USE_STEPS } from '../src/components/FirstUseGuide';
import { OnboardingView } from '../src/views/OnboardingView';
import { localStorageService } from '../src/services/localStorageService';
import { DEFAULT_GARDEN } from '../src/services/demoDataService';
import { createGardenBackup, parseGardenBackup } from '../src/services/gardenBackup';
import { GardenChooser } from '../src/views/GardenChooser';
import { completeQuickGardenLayout, seedQuickGardenTrees } from '../src/services/quickGardenSetup';
import { roomStorageService } from '../src/services/roomStorageService';

const storage = new Map<string, string>();
beforeEach(() => {
  storage.clear();
  Object.assign(globalThis, { localStorage: { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v) }, window: new EventTarget() });
});
test('first-use lesson explains tree creation, assignment and four separately saved corners', () => {
  assert.deepEqual(FIRST_USE_STEPS.map(step => step.id), ['garden', 'tree', 'measure', 'save', 'solutions', 'chat']);
  assert.match(FIRST_USE_GUIDE_KEY, /v1$/);
  const text = FIRST_USE_STEPS.map(s => s.text).join(' ');
  assert.match(text, /app tự xếp sơ đồ/);
  assert.match(text, /chiều cao, đường kính tán/);
  assert.match(text, /Góc 1–4/);
  assert.match(text, /ESP32/);
  assert.match(text, /Lưu số đo/);
  assert.match(text, /không thay xét nghiệm cadimi/);
  assert.match(text, /Cam AI/);
});
test('quick setup generates one stable, empty profile per declared tree', () => {
  const garden = { ...DEFAULT_GARDEN, id: 'test-quick-garden',
    ...completeQuickGardenLayout({ declaredTreeCount: 12, careProfile: { stage: 'ra_dot' } }),
  };
  assert.ok(Math.abs(garden.area! - 2.4) < 0.000001);
  assert.equal(garden.areaEstimated, true);
  assert.ok(garden.gridRows! * garden.gridCols! >= 12);
  seedQuickGardenTrees(garden);
  const trees = roomStorageService.getTreeLocations(garden.id);
  assert.equal(trees.length, 12);
  assert.equal(trees[0].name, 'Cây 01');
  assert.equal(trees[11].name, 'Cây 12');
  assert.equal(trees[0].height, 3);
  assert.deepEqual(trees[0].estimatedProfileFields, ['height', 'canopyWidth']);
  assert.equal(new Set(trees.map(tree => `${tree.row}:${tree.col}`)).size, 12);
  seedQuickGardenTrees({ ...garden, declaredTreeCount: 20 });
  assert.deepEqual(roomStorageService.getTreeLocations(garden.id), trees);
});
test('quick setup preserves entered area and accepts up to 200 trees', () => {
  const layout = completeQuickGardenLayout({ area: 29, declaredTreeCount: 200 });
  assert.equal(layout.area, 29);
  assert.equal(layout.areaEstimated, false);
  assert.ok(layout.gridRows! * layout.gridCols! >= 200);
  for (const declaredTreeCount of [0, 1.5, 201, NaN]) {
    assert.throws(() => completeQuickGardenLayout({ declaredTreeCount }));
  }
});
test('garden chooser lists supplied gardens and a create action without invented trees or metrics', () => {
  const html = renderToStaticMarkup(<GardenChooser gardens={[DEFAULT_GARDEN]} onSelect={() => {}} onCreate={() => {}} onHelp={() => {}} />);
  assert.match(html, /Vườn của bạn/);
  assert.match(html, /Phi Yến/);
  assert.match(html, /Tạo vườn/);
  assert.doesNotMatch(html, /pH|70m|50m|Đang kết nối/);
});
test('garden setup starts with a required empty name and no assumed area', () => {
  const html = renderToStaticMarkup(<OnboardingView onComplete={() => {}} onSkipToDemo={() => {}} />);
  assert.match(html, /<input[^>]*required=""[^>]*aria-label="Tên vườn sầu riêng"[^>]*value=""/);
  assert.doesNotMatch(html, /value="Vườn của tôi"/);
  assert.doesNotMatch(html, /Không đều|Chữ nhật|Hình vuông/);
  assert.match(html, /Diện tích vườn/);
  assert.match(html, /Số hàng/);
  assert.ok(gardenLayoutError({ shape: 'rectangle' }));
});
test('irregular garden requires real area and integer tree count, never fabricated dimensions', () => {
  for (const area of [undefined, 0, -1, NaN, Infinity]) assert.ok(gardenLayoutError({ shape: 'custom', area, declaredTreeCount: 15 }));
  for (const declaredTreeCount of [undefined, 0, -1, 2.5, Infinity]) assert.ok(gardenLayoutError({ shape: 'custom', area: 3.5, declaredTreeCount }));
  const result = savedGardenLayout({ shape: 'custom', area: 3.5, declaredTreeCount: 15, length: 70, width: 50 });
  assert.deepEqual(result, { shape: 'custom', area: 3.5, length: undefined, width: undefined, declaredTreeCount: 15 });
  const html = renderToStaticMarkup(<GardenLayoutFields value={result} onChange={() => {}} />);
  assert.match(html, /Diện tích vườn/);
  assert.match(html, /value="3500"/);
  assert.doesNotMatch(html, /Chiều dài/);
});
test('square and rectangular layouts keep exact dimensions, without rounding small gardens to zero', () => {
  assert.equal(savedGardenLayout({ shape: 'square', length: 20, width: 10 }).area, 0.4);
  assert.equal(savedGardenLayout({ shape: 'rectangle', length: 1, width: 2 }).area, 0.002);
  assert.throws(() => savedGardenLayout({ shape: 'rectangle', length: 70, width: 0 }));
});
test('custom garden survives local saving and reopening without default rectangular dimensions', () => {
  localStorageService.saveGardens([{ ...DEFAULT_GARDEN, ...savedGardenLayout({ shape: 'custom', area: 3.501, declaredTreeCount: 15 }) }]);
  const saved = localStorageService.getGardens()[0];
  assert.equal(saved.shape, 'custom');
  assert.equal(saved.area, 3.501);
  assert.equal(saved.declaredTreeCount, 15);
  assert.equal(saved.length, undefined);
  assert.equal(saved.width, undefined);
  const backup = parseGardenBackup(JSON.stringify(createGardenBackup(saved)));
  assert.equal(backup.garden.shape, 'custom');
  assert.equal(backup.garden.area, 3.501);
  assert.equal(backup.garden.declaredTreeCount, 15);
  assert.equal(backup.trees.length, 0);
});
test('circular value cards preserve real zero and missing values without implied safety percentages', () => {
  const empty = renderToStaticMarkup(<MetricSummaryCard label="EC" value={null} unit="dS/m" selected={false} onClick={() => {}} />);
  const zero = renderToStaticMarkup(<MetricSummaryCard label="EC" value={0} unit="dS/m" selected={true} onClick={() => {}} />);
  assert.match(empty, /CHƯA CÓ SỐ LIỆU/i);
  assert.match(zero, />0<\/strong>/);
  assert.doesNotMatch(zero, /Chưa có số liệu|an toàn/);
});
