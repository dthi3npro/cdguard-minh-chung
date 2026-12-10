import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {CurrentCRSTimeline} from '../src/components/CurrentCRSTimeline';
import {GARDEN_C,GARDEN_C_FIELD_READINGS} from '../src/data/gardenCSimulation';
import {DEFAULT_GARDEN} from '../src/services/demoDataService';
import {TUAN_TUONG_GARDEN} from '../src/services/gardenFieldData';
import type {DetailedMeasurement} from '../src/services/roomStorageService';
Object.assign(globalThis,{React});

test('Phi Yến và Tuấn Tường dùng cùng bảng 7 ngày; lấy mốc của cây, giữ nguyên bản ghi',()=>{
 for(const garden of [DEFAULT_GARDEN,TUAN_TUONG_GARDEN,GARDEN_C]){
  const records=GARDEN_C_FIELD_READINGS.filter(r=>r.treeId==='C-01').map(r=>({...r,gardenId:garden.id,spotId:r.treeId,locationName:r.treeName,simulated:false,recordedInField:true,crs:null})) as unknown as DetailedMeasurement[];
  records.push({...records[0],id:'other-tree-later',spotId:'another-tree',timestamp:Date.UTC(2026,10,30)});
  const before=JSON.stringify(records);
  const html=renderToStaticMarkup(<CurrentCRSTimeline garden={garden} records={records}/>);
  assert.match(html,/Diễn biến CRS · 7 ngày/);assert.match(html,/Biểu đồ CRS 7 ngày/);
  assert.equal((html.match(/<tr[ >]/g)||[]).length,8);
  assert.ok(html.indexOf('11/11')<html.indexOf('17/11'));assert.doesNotMatch(html,/30\/11/);
  assert.equal(JSON.stringify(records),before);
 }
});
test('không bịa ngày cho dữ liệu chưa xác nhận thời gian',()=>{
 const html=renderToStaticMarkup(<CurrentCRSTimeline garden={TUAN_TUONG_GARDEN} records={[]}/>);
 assert.match(html,/Chưa có số đo có ngày/);assert.doesNotMatch(html,/<table/);
});

test('a single observed day shows four corners and no empty calendar rows',()=>{
 const sample=GARDEN_C_FIELD_READINGS[0];
 const start=Date.UTC(2026,10,20,10);
 const records=([1,2,3,4] as const).map(corner=>({...sample,id:`reading-${corner}`,gardenId:DEFAULT_GARDEN.id,spotId:'tree-1',
  locationName:'Cây 01',corner,ph:6+corner/100,timestamp:start+corner*60000,simulated:false,recordedInField:true})) as unknown as DetailedMeasurement[];
 const html=renderToStaticMarkup(<CurrentCRSTimeline garden={DEFAULT_GARDEN} records={[...records].reverse()}/>);
 assert.match(html,/Biểu đồ CRS theo lần đo Cây 01/);
 assert.match(html,/CRS theo lần đo · 20\/11/);
 assert.equal((html.match(/<tr[ >]/g)||[]).length,5);
 assert.match(html,/Góc 1.*Góc 2.*Góc 3.*Góc 4/s);
 assert.doesNotMatch(html,/Chưa đo|14\/11|19\/11/);
 const sparse=renderToStaticMarkup(<CurrentCRSTimeline garden={DEFAULT_GARDEN}
  records={[...records,{...records[0],id:'earlier',timestamp:start-3*86400000}]}/>);
 assert.equal((sparse.match(/<tr[ >]/g)||[]).length,3);
 assert.match(sparse,/17\/11.*20\/11/s);
 assert.doesNotMatch(sparse,/Chưa đo|18\/11|19\/11/);
});
