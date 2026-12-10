import test from 'node:test';
import assert from 'node:assert/strict';
import {queueMeasurement,pendingMeasurements,syncMeasurementOutbox} from '../src/services/measurementOutboxService';
import {roomStorageService} from '../src/services/roomStorageService';

test('outbox retains offline/failed delivery, retries stable ID and clears only acknowledged data',async()=>{
 const memory=new Map<string,string>();Object.assign(globalThis,{localStorage:{getItem:(k:string)=>memory.get(k)??null,setItem:(k:string,v:string)=>memory.set(k,v)},window:new EventTarget()});
 const record={id:'sensor-outbox',gardenId:'fixture-garden',spotId:'fixture-tree',timestamp:1,ph:6,ec:.3,moisture:40,temperature:29,crs:null,simulated:false,syncedToCloud:false};
 roomStorageService.saveMeasurements([record as any]);
 const payload={measurementId:'outbox-1',deviceId:'fixture-device',treeId:record.spotId,sessionId:'fixture-session'} as any;
 queueMeasurement({ownerUid:'fixture-owner',gardenId:record.gardenId,recordId:record.id,payload});queueMeasurement({ownerUid:'fixture-owner',gardenId:record.gardenId,recordId:record.id,payload});assert.equal(pendingMeasurements().length,1);
 let online=false,attempts=0;const ids:string[]=[];
 const deps={online:()=>online,identity:async()=>'fixture-owner',send:async(_garden:string,p:any)=>{ids.push(p.measurementId);if(++attempts===1)throw Error('network fault');return p.measurementId;}};
 assert.equal(await syncMeasurementOutbox(deps),0);assert.equal(attempts,0);
 online=true;await assert.rejects(()=>syncMeasurementOutbox(deps),/network fault/);assert.equal(pendingMeasurements().length,1);assert.equal(roomStorageService.getStoredMeasurements()[0].syncedToCloud,false);
 assert.equal(await syncMeasurementOutbox(deps),1);assert.deepEqual(ids,['outbox-1','outbox-1']);assert.equal(pendingMeasurements().length,0);assert.equal(roomStorageService.getStoredMeasurements()[0].syncedToCloud,true);
});
