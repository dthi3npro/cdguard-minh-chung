import test from 'node:test';
import assert from 'node:assert/strict';
import { enqueueIncomingReading, pendingIncomingReadings, dismissIncomingReading, saveIncomingReading, incomingReadingIndex } from '../src/services/incomingSensorReading';
import { roomStorageService } from '../src/services/roomStorageService';
import { DEFAULT_GARDEN } from '../src/services/demoDataService';
const memory = new Map<string,string>();
Object.assign(globalThis,{localStorage:{getItem:(k:string)=>memory.get(k)??null,setItem:(k:string,v:string)=>memory.set(k,v)},window:new EventTarget()});
const now=Date.now(), garden={...DEFAULT_GARDEN,id:'inbox-garden',deviceId:'esp32-01'};
const tree={id:'inbox-tree',gardenId:garden.id,name:'Cây kiểm thử',spotNumber:1,variety:'Ri6'};
const reading={success:true,online:true,data:{deviceId:garden.deviceId,ts:now-1000,ph:5.86,ec:.216,moisture:42,temp:28,n:12,p:4,k:19}};
const reset=()=>{memory.clear();roomStorageService.addOrUpdateTreeLocation(tree);};
test('new pending packet deduplicates SSE/poll, scopes owner/device, calculates CRS without saving',()=>{
 reset();enqueueIncomingReading('a',reading,now);enqueueIncomingReading('a',reading,now);
 const p=pendingIncomingReadings('a',garden.deviceId);assert.equal(p.length,1);assert.equal(p[0].data.n,12);
 assert.ok(Math.abs(incomingReadingIndex(garden,p[0]).analysis!.crsDisplay!-20.26)<.02);
 assert.equal(roomStorageService.getStoredMeasurements().length,0);
 assert.equal(pendingIncomingReadings('b',garden.deviceId).length,0);assert.equal(pendingIncomingReadings('a','other').length,0);
});
test('future and invalid packets are ignored; conflicting readings are not silently replaced',()=>{
 reset();for(const data of [{...reading.data,ts:0},{...reading.data,ts:NaN},{...reading.data,ts:now+1},{...reading.data,ph:NaN}])enqueueIncomingReading('a',{...reading,data},now);
 assert.equal(pendingIncomingReadings('a',garden.deviceId).length,0);
 enqueueIncomingReading('a',reading,now);assert.throws(()=>enqueueIncomingReading('a',{...reading,data:{...reading.data,ph:6}},now),/khác nhau/);
});
test('dismiss is persistent, a new packet still appears, history is not deleted',()=>{
 reset();enqueueIncomingReading('a',reading,now);dismissIncomingReading('a',pendingIncomingReadings('a',garden.deviceId)[0].id);
 enqueueIncomingReading('a',reading,now);assert.equal(pendingIncomingReadings('a',garden.deviceId).length,0);
 enqueueIncomingReading('a',{...reading,data:{...reading.data,ts:now}},now);assert.equal(pendingIncomingReadings('a',garden.deviceId).length,1);
 assert.equal(roomStorageService.getStoredMeasurements().length,0);
});
test('save assigns only the selected tree/corner, preserves raw values/time, prevents duplicates',()=>{
 reset();enqueueIncomingReading('a',reading,now);const item=pendingIncomingReadings('a',garden.deviceId)[0];
 const saved=saveIncomingReading('a',item.id,garden,tree.id,3,false,now);
 assert.equal(saved.spotId,tree.id);assert.equal(saved.corner,3);assert.equal(saved.timestamp,reading.data.ts);
 assert.equal(saved.ph,5.86);assert.equal(saved.ec,.216);assert.equal(saved.n,12);assert.equal(saved.crs,null);assert.equal(saved.syncedToCloud,false);
 assert.equal(pendingIncomingReadings('a',garden.deviceId).length,0);
 assert.throws(()=>saveIncomingReading('a',item.id,garden,tree.id,1,false,now));
 enqueueIncomingReading('b',reading,now);assert.equal(pendingIncomingReadings('b',garden.deviceId).length,0);
 assert.equal(roomStorageService.getStoredMeasurements().length,1);
});
test('packet bindings and suspect reading confirmation are enforced',()=>{
 reset();enqueueIncomingReading('a',{...reading,data:{...reading.data,treeId:'other'}},now);
 assert.throws(()=>saveIncomingReading('a',pendingIncomingReadings('a',garden.deviceId)[0].id,garden,tree.id,1,false,now),/khác/);
 reset();enqueueIncomingReading('a',{...reading,data:{...reading.data,ph:9}},now);
 assert.throws(()=>saveIncomingReading('a',pendingIncomingReadings('a',garden.deviceId)[0].id,garden,tree.id,1,false,now),/xác nhận/);
 assert.equal(roomStorageService.getStoredMeasurements().length,0);
});
test('corrupt inbox storage is preserved',()=>{
 reset();enqueueIncomingReading('a',reading,now);const key=[...memory.keys()].find(k=>k.startsWith('cdguard_sensor_inbox'))!;
 memory.set(key,'{broken');assert.throws(()=>enqueueIncomingReading('a',reading,now),/bộ nhớ/);assert.equal(memory.get(key),'{broken');
});
