import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {METRIC_VISUALS} from '../src/config/metricVisuals';
import { TrendsTab } from '../src/views/TrendsTab';
import { GardenOverviewPanel } from '../src/components/GardenOverviewPanel';
import { DEFAULT_GARDEN } from '../src/services/demoDataService';
import { roomStorageService, type DetailedMeasurement } from '../src/services/roomStorageService';
import {gardenCrsOverview} from '../src/services/gardenOverview';
const storage = new Map<string, string>();
const garden = { ...DEFAULT_GARDEN, id: 'npk-garden', name: 'Vườn thử NPK' };
beforeEach(() => {
  storage.clear();
  Object.assign(globalThis, { localStorage: { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) }, window: new EventTarget() });
  roomStorageService.saveTreeLocations([{ id: 'tree-1', gardenId: garden.id, name: 'Cây 1', spotNumber: 1, variety: '', treeAge: 1, height: 1, canopyWidth: 1 }]);
});
test('monitoring screen includes selectable NPK metrics and explicit missing-data text', () => {
  const html = renderToStaticMarkup(<TrendsTab garden={garden} />);
  assert.match(html, /N \/ P \/ K · nguồn &amp; lưu ý/);
  for (const key of ['n','p','k'] as const) assert.ok(html.includes(`${METRIC_VISUALS[key].label}: xem biểu đồ lịch sử`));
  assert.ok((html.match(/CHƯA CÓ SỐ LIỆU/gi) || []).length >= 3);
});
test('garden CRS overview omits the extra soil card when an editor is already on the page',()=>{
 const props={garden,mode:'crs' as const,records:[]};
 const page=renderToStaticMarkup(<GardenOverviewPanel {...props} hasSoilEditor/>);
 assert.match(page,/CRS trung bình toàn vườn/);
 assert.match(page,/Kết quả theo lần đo/);
 assert.doesNotMatch(page,/Sa cấu &amp; lượng vôi của vườn|CRS \(Dự đoán độ linh động Cadimi\)/);
 assert.match(renderToStaticMarkup(<GardenOverviewPanel {...props}/>),/Sa cấu &amp; lượng vôi của vườn/);
});
test('monitoring NPK overview uses only the selected garden, not another garden samples', () => {
  const base: DetailedMeasurement = { id: 'npk-record', gardenId: garden.id, spotId: 'tree-1', locationName: 'Cây 1',
    timestamp: Date.now(), dayStr: '19/10', timeStr: '10:00', sessionName: 'Sáng', ph: 5.2, ec: 0.2, moisture: 65, temperature: 28,
    crs: null, crsVersion: 'ph-pending-1', syncedToCloud: false, n: 0, p: 12, k: 20, nutrientSources: { n: 'sensor', p: 'manual' } };
  roomStorageService.saveMeasurements([base, { ...base, id: 'other', gardenId: 'other-garden', n: 999 }]);
  const html = renderToStaticMarkup(<TrendsTab garden={garden} />);
  assert.ok(html.includes('N · Đạm: xem biểu đồ lịch sử')); assert.doesNotMatch(html, /999/);
  assert.match(html, /N · Đạm: 0[^"]*Xem lý do/); assert.match(html, /1 mẫu/); assert.match(html, /1 nhập tay/);
});

test('whole-garden CRS ranks trees by eligible corner and averages each tree once',()=>{
 const first=roomStorageService.getTreeLocations(garden.id)[0];
 const trees=[first,{...first,id:'tree-2',name:'Cây 2',spotNumber:2},{...first,id:'tree-3',name:'Cây 3',spotNumber:3}];
 const now=Date.parse('2026-11-22T10:00:00+07:00');
 const base={id:'sensor-1',gardenId:garden.id,spotId:first.id,locationName:first.name,timestamp:now-1000,
  ph:6.4,ec:0.2,moisture:40,temperature:28,corner:1,simulated:false,crs:null} as DetailedMeasurement;
 const rows:DetailedMeasurement[]=[base,{...base,id:'sensor-2',corner:2,ph:6.8},{...base,id:'older',timestamp:now-2000,ph:4.5},
  {...base,id:'sensor-3',spotId:'tree-2',ph:5.2},{...base,id:'bad',spotId:'tree-3',ph:4.5,moisture:0},
  {...base,id:'foreign',gardenId:'elsewhere',ph:4.5}];
 const result=gardenCrsOverview(garden,trees,rows,now);
 assert.equal(result.ranked[0].tree.id,'tree-2');
 assert.equal(result.ranked[0].reading.id,'sensor-3');
 assert.deepEqual([result.acidic.length,result.normal.length,result.high.length,result.phCount],[1,0,1,2]);
 assert.ok(Math.abs(result.meanPh!-5.9)<1e-8);
 const html=renderToStaticMarkup(<GardenOverviewPanel garden={garden} mode="crs" records={rows} crsSummary={result} onSolutions={()=>{}} totalRecords={6}/>);
 assert.ok(html.indexOf('CRS trung bình toàn vườn')<html.indexOf('Lần đo đầu vào'));
 assert.match(html,/pH trung bình 5,9 · 2 cây/);
});
