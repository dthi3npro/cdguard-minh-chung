import test from 'node:test';
import assert from 'node:assert/strict';
import {enqueueIncomingReading,pendingIncomingReadings,saveIncomingReading} from '../src/services/incomingSensorReading';
import {roomStorageService} from '../src/services/roomStorageService';
import {DEFAULT_GARDEN} from '../src/services/demoDataService';
const memory=new Map<string,string>();
Object.assign(globalThis,{localStorage:{getItem:(k:string)=>memory.get(k)??null,setItem:(k:string,v:string)=>memory.set(k,v)},window:new EventTarget()});
test('latest unread device reading remains assignable after app was closed beyond five minutes',()=>{
 memory.clear();const now=Date.now(),ts=now-45*60000,garden={...DEFAULT_GARDEN,id:'reopen-test',deviceId:'esp32-01'};
 roomStorageService.addOrUpdateTreeLocation({id:'tree',gardenId:garden.id,name:'Cây thử',spotNumber:1,variety:'Ri6'});
 enqueueIncomingReading('owner',{success:true,online:false,data:{deviceId:'esp32-01',ts,ph:5.86,ec:.216,moisture:42,temp:28,n:0,p:0,k:0}},now);
 const pending=pendingIncomingReadings('owner','esp32-01');assert.equal(pending.length,1);
 const saved=saveIncomingReading('owner',pending[0].id,garden,'tree',2,true,now);assert.equal(saved.timestamp,ts);assert.equal(saved.ph,5.86);assert.equal(saved.crs,null);
 assert.equal(pendingIncomingReadings('owner','esp32-01').length,0);
});
