import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { calculateLime } from '../src/utils/limeCalculator';
import { SOIL_BULK_DENSITY, LIME_NCV } from '../src/config/soilParams';
import { LimeCalculatorPanel } from '../src/components/LimeCalculatorPanel';
import { DEFAULT_GARDEN } from '../src/services/demoDataService';
import { asksForLimeDose, enforceLimeAdvice, hasGeneratedLimeDose, LIME_DATA_NOTICE } from '../src/services/limeAdviceGuard';
import { offlineChatMessage, sendChatMessage } from '../src/services/aiService';
const density = { value: 1000, unit: 'kg/m3' as const, source: 'unit-test fixture, not an agronomic recommendation' };
const ncv = { value: 0.002, unit: 'kg_lime/kg_soil' as const, source: 'unit-test fixture, not an agronomic recommendation' };
const geometry = { innerRadiusM: 1, outerRadiusM: 2, depthCm: 20 };
test('annulus geometry converts cm to m and outputs kg with declared density/NCV units', () => {
  const result = calculateLime(geometry, density, ncv);
  assert.equal(result.status, 'ready'); if (result.status !== 'ready') return;
  assert.ok(Math.abs(result.volumeM3 - 0.6 * Math.PI) < 1e-10);
  assert.ok(Math.abs(result.soilMassKg - 600 * Math.PI) < 1e-10);
  assert.ok(Math.abs(result.massKg - 1.2 * Math.PI) < 1e-10);
});
test('production density and NCV are null for every texture and product, never zero dose', () => {
  for (const rho of Object.values(SOIL_BULK_DENSITY)) for (const value of Object.values(LIME_NCV)) {
    assert.equal(rho.value, null); assert.equal(rho.source, null); assert.equal(value.value, null); assert.equal(value.source, null);
    assert.equal(calculateLime(geometry, rho, value).massKg, null);
  }
  assert.equal(calculateLime({ ...geometry, depthCm: null }, density, ncv).status, 'missing_parameters');
  assert.equal(calculateLime(geometry, { ...density, source: null }, ncv).status, 'missing_parameters');
  assert.equal(calculateLime(geometry, density, { ...ncv, source: '' }).status, 'missing_parameters');
});
test('lime rejects impossible geometry, nonfinite values, wrong units and overflow', () => {
  for (const change of [{ innerRadiusM: -1 }, { outerRadiusM: 1 }, { depthCm: 0 }, { outerRadiusM: Infinity }, { innerRadiusM: NaN }, { outerRadiusM: 1e308 }]) assert.equal(calculateLime({ ...geometry, ...change }, density, ncv).status, 'invalid');
  assert.equal(calculateLime(geometry, { ...density, value: -1 }, ncv).status, 'invalid');
  assert.equal(calculateLime(geometry, density, { ...ncv, unit: '%' as never }).status, 'invalid');
});
test('lime interface displays missing data and advisory rather than a fabricated result', () => {
  const html = renderToStaticMarkup(<LimeCalculatorPanel garden={DEFAULT_GARDEN} />);
  assert.match(html, /Chưa có số liệu/); assert.match(html, /nên hỏi cán bộ khuyến nông/);
  assert.doesNotMatch(html, /0 kg|Lượng vôi tham khảo:/);
});
test('AI lime output guard catches ranges, word amounts, formulas and multiline dosing', async () => {
  for (const text of ['Bón vôi 20–30 kg/công.', 'Dolomite: hai ký mỗi cây.', 'Dùng CaO\n\nLiều 100 g/gốc.', 'Rải một nắm vôi.', 'Vôi: m = 20 kg.']) {
    assert.equal(hasGeneratedLimeDose(text), true, text); assert.equal(enforceLimeAdvice(text), LIME_DATA_NOTICE);
  }
  assert.equal(hasGeneratedLimeDose('Chưa có số liệu cho máy tính vôi; hỏi cán bộ khuyến nông.'), false);
  assert.equal(hasGeneratedLimeDose('EC cao. Nhật ký ghi bón 2 kg NPK.'), false);
  Object.assign(globalThis, { localStorage: { getItem: () => null } });
  assert.equal(asksForLimeDose('Tính lượng vôi cho vườn'), true);
  assert.match(offlineChatMessage('Bón bao nhiêu vôi?', DEFAULT_GARDEN), /Chưa có khuyến cáo lượng vôi/);
  assert.match(await sendChatMessage('Tính lượng vôi', [], DEFAULT_GARDEN), /Chưa có khuyến cáo lượng vôi/);
});
