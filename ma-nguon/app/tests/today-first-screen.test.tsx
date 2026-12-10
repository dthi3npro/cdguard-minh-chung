import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TodayTab } from '../src/views/TodayTab';
import { DEFAULT_GARDEN } from '../src/services/demoDataService';

beforeEach(() => {
  const store = new Map<string, string>();
  Object.assign(globalThis, { window: new EventTarget(), localStorage: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
  } });
});

test('Today presents the two direct management cards without an invented prescription', () => {
  const noop = () => {};
  const html = renderToStaticMarkup(<TodayTab garden={{ ...DEFAULT_GARDEN, id: 'ui-first-screen' }}
    onOpenGarden={noop} onMeasure={noop} onPhoto={noop} onAssistant={noop} onOpenCRS={noop} onOpenCare={noop}/>);
  assert.doesNotMatch(html, /data-guide="hero-crs-gauge"|NGUY CƠ CADIMI NGẤM VÀO TRÁI|Đơn Thuốc Chăm Sóc Cây|65–75%/i);
  assert.match(html, /data-guide="home-crs"/);
  assert.match(html, /data-guide="home-care"/);
  assert.doesNotMatch(html,/Chụp ảnh|is-photo/);
  assert.match(html,/Đo đất/);assert.match(html,/Hỏi trợ lý/);assert.doesNotMatch(html,/data-dss-metric=/);
});
