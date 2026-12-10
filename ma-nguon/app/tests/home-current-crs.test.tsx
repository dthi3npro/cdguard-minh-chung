import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { HomeManagementCards } from '../src/components/HomeManagementCards';
import { PH_INDEX_VERSION } from '../src/services/phIndex';
import type { DetailedMeasurement } from '../src/services/roomStorageService';

const reading = { id:'sensor-home',gardenId:'ui-home',spotId:'tree-1',timestamp:Date.now()-1000,
  ph:5.86,ec:0.2,moisture:45,temperature:28,crs:null,crsVersion:PH_INDEX_VERSION,
  simulated:false,deviceId:'ui-device',locationName:'Cây kiểm thử' } as DetailedMeasurement;
const noop=()=>{};
test('selected-tree home card derives current CRS from the sourced pH without overwriting its snapshot',()=>{
  const before=JSON.stringify(reading);
  for(const compact of [true,false]){
    const html=renderToStaticMarkup(<HomeManagementCards compact={compact} reading={reading} onCRS={noop} onCare={noop}/>);
    assert.match(html,/20,26/);
    assert.match(html,/CRS tính hiện tại/);
  }
  assert.equal(JSON.stringify(reading),before);
});

test('whole-garden summary invites selecting a tree instead of deriving or averaging CRS',()=>{
  const html=renderToStaticMarkup(<HomeManagementCards compact reading={reading} records={[reading]}
    summary={{ph:5.86,crs:null}} onCRS={noop} onCare={noop}/>);
  assert.match(html,/Chọn cây để xem CRS/);
  assert.doesNotMatch(html,/20,26|CRS tính hiện tại/);
});

test('the latest eligible record remains scoped to this tree and leaves saved legacy scores untouched',()=>{
  const latest={...reading,id:'sensor-invalid',ph:4,timestamp:reading.timestamp+100};
  const old={...reading,crs:50.13,crsVersion:'cd-cacl2-measured-v2-20261025'};
  const rows=[latest,old,{...reading,gardenId:'foreign',ph:4.55,timestamp:reading.timestamp+200},
    {...reading,spotId:'another-tree',ph:4.55,timestamp:reading.timestamp+300},
    {...reading,simulated:true,ph:4.55,timestamp:reading.timestamp+400}];
  const before=JSON.stringify(rows);
  const html=renderToStaticMarkup(<HomeManagementCards compact reading={latest} records={rows} onCRS={noop} onCare={noop}/>);
  assert.match(html,/20,26/);
  assert.doesNotMatch(html,/50,13|50.13/);
  assert.equal(JSON.stringify(rows),before);
});
