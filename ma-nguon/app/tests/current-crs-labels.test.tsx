import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PhIndexPanel } from '../src/components/PhIndexPanel';
import { DEFAULT_GARDEN } from '../src/services/demoDataService';
import { PH_INDEX_VERSION } from '../src/services/phIndex';
import type { DetailedMeasurement } from '../src/services/roomStorageService';
import { TrendsTab } from '../src/views/TrendsTab';

const store = new Map<string, string>();
const garden = { ...DEFAULT_GARDEN, id: 'ui-current-labels' };
const reading: DetailedMeasurement = { id: 'sensor-ui-labels', gardenId: garden.id,
  spotId: 'tree-ui', locationName: 'Cây kiểm thử', timestamp: Date.now() - 1000,
  dayStr: '27/10/2026', timeStr: '10:00', sessionName: 'Sáng', ph: 5.86, ec: 0.2,
  moisture: 45, temperature: 28, crs: null, crsVersion: PH_INDEX_VERSION,
  deviceId: 'ui-device', simulated: false, syncedToCloud: false };
beforeEach(() => {
  store.clear();
  Object.assign(globalThis, { window: new EventTarget(), localStorage: {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
  } });
});

test('a sourced reading shows current CRS separately from a missing saved point without persisting it', () => {
  const before = JSON.stringify(reading);
  const html = renderToStaticMarkup(<PhIndexPanel garden={garden} reading={reading}/>);
  assert.match(html, /CRS tính hiện tại/);
  assert.match(html, /20,26/);
  assert.match(html, /Chưa lưu điểm CRS/);
  assert.doesNotMatch(html, /chờ công thức|Chưa có số liệu/i);
  assert.equal(JSON.stringify(reading), before);
  assert.equal(store.size, 0);
});

test('history renders the derived current result while keeping a legacy saved score and its version', () => {
  const legacy = { ...reading, crs: 50.13, crsVersion: 'cd-cacl2-measured-v2-20261025' };
  store.set('room_measurements', JSON.stringify([legacy]));
  store.set('room_tree_locations', JSON.stringify([{ id: reading.spotId, gardenId: garden.id, spotNumber: 1, name: reading.locationName, variety: '' }]));
  const before = new Map(store);
  const html = renderToStaticMarkup(<TrendsTab garden={garden}/>);
  assert.match(html, /CRS tính hiện tại: 20,26/);
  assert.match(html, /Điểm đã lưu: 50.13/);
  assert.match(html, /cd-cacl2-measured-v2-20261025/);
  assert.doesNotMatch(html, /chờ công thức/i);
  assert.deepEqual(store, before);
});

test('missing metadata, excluded sources and outside-domain pH explain why no current result is shown', () => {
  const missing = renderToStaticMarkup(<PhIndexPanel garden={garden} ph={5.86}/>);
  assert.match(missing, /ngày đo và nguồn số đo rõ ràng/);
  assert.doesNotMatch(missing, /20,26/);
  const outside = renderToStaticMarkup(<PhIndexPanel garden={garden} reading={{ ...reading, ph: 4 }}/>);
  assert.match(outside, /Chưa tính được CRS/);
  assert.match(outside, /ngoài miền/);
  assert.doesNotMatch(outside, /chờ công thức/);
  const simulated = renderToStaticMarkup(<PhIndexPanel garden={garden} reading={{ ...reading, simulated: true }}/>);
  assert.doesNotMatch(simulated, /20,26/);
});
