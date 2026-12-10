import test from 'node:test';import assert from 'node:assert/strict';import React from 'react';import {renderToStaticMarkup} from 'react-dom/server';
import {recordForSelectedTree} from '../src/services/treeMeasurementService';import {LegacyRealtimeReadingModal} from '../src/components/LegacyRealtimeReadingModal';import {DEFAULT_GARDEN} from '../src/services/demoDataService';import {roomStorageService} from '../src/services/roomStorageService';
const m=new Map<string,string>();Object.assign(globalThis,{localStorage:{getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>m.set(k,v)},window:new EventTarget()});
test('measurement errors retain the actual Firebase failure instead of disguising it as wrong device',()=>{const g={...DEFAULT_GARDEN,id:'missing-device',deviceId:'esp32-01'},t={id:'t',gardenId:g.id,name:'Cây 1',spotNumber:1,variety:'Ri6'};assert.throws(()=>recordForSelectedTree(g,t,{success:false,online:false,errorMsg:'Mất kết nối / Timeout Firebase (6s)'},0),/Timeout Firebase/);assert.throws(()=>recordForSelectedTree({...g,deviceId:''},t,{success:false,online:false},0),/Chọn máy đo/)});
test('measurement opens in manual CRS mode and offers opt-in full sensor measurement',()=>{
 const garden={...DEFAULT_GARDEN,id:'missing-device',deviceId:''};
 roomStorageService.addOrUpdateTreeLocation({id:'t',gardenId:garden.id,name:'Cây 1',spotNumber:1,variety:'Ri6'});
 const html=renderToStaticMarkup(<LegacyRealtimeReadingModal garden={garden} onClose={()=>{}}/>);
 assert.match(html,/<button[^>]+aria-pressed="true"[^>]*>Đo CRS/);
 assert.match(html,/<button[^>]+aria-pressed="false"[^>]*>Đo toàn bộ cây/);
 assert.match(html,/Chọn màu giấy thử/);
 assert.match(html,/Nhập số máy đo pH/);
 assert.doesNotMatch(html,/aria-label="Máy đo của vườn"/);
});
