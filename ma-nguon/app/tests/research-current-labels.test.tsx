import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ResearchMeasurementDetails } from '../src/components/ResearchPanel';
import type { DetailedMeasurement } from '../src/services/roomStorageService';

test('reachable research measurement details show the current CRS without claiming the formula is pending',()=>{
  const record={id:'sensor-research-ui',gardenId:'ui-research',spotId:'tree-1',ph:5.86,
    ec:0.2,moisture:45,temperature:28,timestamp:Date.now()-1000,crs:null,
    crsVersion:'ph-pending-1',deviceId:'ui-device',simulated:false} as DetailedMeasurement;
  const before=JSON.stringify(record);
  const html=renderToStaticMarkup(<ResearchMeasurementDetails record={record}/>);
  assert.doesNotMatch(html,/chờ công thức/i);
  assert.match(html,/CRS tính hiện tại: 20,26/);
  assert.match(html,/Chưa lưu điểm CRS/);
  assert.equal(JSON.stringify(record),before);
});
