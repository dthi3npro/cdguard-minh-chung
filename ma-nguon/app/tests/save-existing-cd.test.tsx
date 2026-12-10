import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {readFileSync} from 'node:fs';
import {recordForSelectedTree,storeTreeRecord} from '../src/services/treeMeasurementService';
import {roomStorageService} from '../src/services/roomStorageService';
import {readingPhIndex} from '../src/services/phIndex';
import {PhIndexPanel} from '../src/components/PhIndexPanel';
import {DEFAULT_GARDEN} from '../src/services/demoDataService';
const memory=new Map<string,string>();
Object.assign(globalThis,{localStorage:{getItem:(k:string)=>memory.get(k)??null,setItem:(k:string,v:string)=>memory.set(k,v)},window:new EventTarget()});
test('saving an existing packet immediately derives CRS and Cd without a device command or changing raw score',()=>{
 memory.clear();const now=Date.now(),garden={...DEFAULT_GARDEN,id:'save-cd',deviceId:'esp32-01'},tree={id:'tree',gardenId:'save-cd',name:'Cây thử',spotNumber:1,variety:'Ri6'};
 roomStorageService.addOrUpdateTreeLocation(tree);
 const record=storeTreeRecord(recordForSelectedTree(garden,tree,{success:true,online:false,data:{deviceId:'esp32-01',ts:now-600000,ph:5.86,ec:.216,moisture:42,temp:28}},0,now,true,{corner:1}));
 const model=readingPhIndex(garden,record).analysis!;assert.ok(model.crsRaw!>0);assert.ok(model.cPred!>0);assert.equal(record.crs,null);
 const html=renderToStaticMarkup(<PhIndexPanel garden={garden} reading={record}/>);assert.match(html,/Cd linh động dự đoán/);assert.doesNotMatch(html,/Chưa có số liệu đủ/);
 assert.equal(readingPhIndex(garden,{...record,ph:3.94}).analysis!.cPred,null);
});
test('default measurement flow reads existing Firebase packets without requiring target commands',()=>{
 const app=readFileSync('src/App.tsx','utf8'),modal=readFileSync('src/components/LegacyRealtimeReadingModal.tsx','utf8');
 assert.match(app,/const ReadingModal = LegacyRealtimeReadingModal/);
 assert.doesNotMatch(modal,/if \(!tree \|\| !selectedAt \|\| operationBusy/);
 assert.match(modal,/Lấy số đo gần nhất/);
});
