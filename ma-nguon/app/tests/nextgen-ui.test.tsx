import { localCRSAnswer } from '../src/services/crsAssistantReply';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { HeroCRSGauge } from '../src/components/HeroCRSGauge';
import { ActionPrescriptionCard } from '../src/components/ActionPrescriptionCard';
import { TodayTab } from '../src/views/TodayTab';
import { DEFAULT_GARDEN } from '../src/services/demoDataService';

test('HeroCRSGauge renders standby state when score is null', () => {
  const html = renderToStaticMarkup(
    <HeroCRSGauge score={null} ph={null} scopeLabel="Toàn vườn" />
  );
  assert.match(html, /Chưa cắm que đo/);
  assert.match(html, /—/);
  assert.match(html, /data-guide="hero-crs-gauge"/);
});

test('HeroCRSGauge renders safe zone when score is under 25', () => {
  const html = renderToStaticMarkup(
    <HeroCRSGauge score={22.5} ph={6.2} scopeLabel="Cây 01" />
  );
  assert.match(html, /VÙNG AN TOÀN XUẤT KHẨU/);
  assert.match(html, /22.5/);
  assert.match(html, /Đất ngọt/);
});

test('HeroCRSGauge renders danger zone when score is over 70', () => {
  const html = renderToStaticMarkup(
    <HeroCRSGauge score={72.4} ph={4.6} scopeLabel="Cây 08" />
  );
  assert.match(html, /NGUY CƠ CAO · CADIMI DỄ TAN VÀO RỄ/);
  assert.match(html, /72.4/);
});

test('ActionPrescriptionCard prescribes lime when pH is strongly acidic', () => {
  const html = renderToStaticMarkup(
    <ActionPrescriptionCard ph={4.6} crs={72} treeName="Cây số 08" />
  );
  assert.match(html, /Rải Vôi Khẩn Cấp Để Khóa Độc Cadimi/);
  assert.match(html, /1.5 – 2.0 kg vôi/);
  assert.match(html, /Cây số 08/);
});

test('ActionPrescriptionCard praises soil when pH is optimal 6.0', () => {
  const html = renderToStaticMarkup(
    <ActionPrescriptionCard ph={6.0} crs={22} treeName="Cây số 01" />
  );
  assert.match(html, /Đất Chuẩn Ngọt Đẹp · An Tâm Nuôi Trái/);
  assert.match(html, /không cần bón vôi/i);
});

test('localCRSAnswer answers chemistry mechanism questions accurately', () => {
  const ans1 = localCRSAnswer('Cơ chế hóa học là gì?', [], 'Vườn test', 'unknown', { status: 'unknown' }, false);
  assert.match(ans1, /Vì sao app dùng pH/);
  assert.match(ans1, /khác với toàn bộ cadimi có trong đất/);
  assert.doesNotMatch(ans1, /khóa độc|trái sạch an toàn/);
  assert.match(ans1, /không tự đưa liều vôi/);

  const ans2 = localCRSAnswer('Tại sao đo pH lại tính được Cadimi?', [], 'Vườn test', 'unknown', { status: 'unknown' }, false);
  assert.match(ans2, /Vì sao app dùng pH/);
  assert.match(ans2, /pH không phải phép đo cadimi trực tiếp/);
});
