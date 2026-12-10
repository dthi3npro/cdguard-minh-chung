import test from 'node:test';
import assert from 'node:assert/strict';
import {manualPhKey,paperPhMethod,meterPhMethod,readManualPh,syncManualPh,type ManualPh} from '../src/services/manualPhStorage';

test('paper pH retries the same private Firebase path and records acknowledgement only after success',async ()=>{
 const storage=new Map<string,string>();
 Object.assign(globalThis,{localStorage:{getItem:(key:string)=>storage.get(key)??null,setItem:(key:string,value:string)=>storage.set(key,value)}});
 const owner='owner-a';
 const key=manualPhKey(owner);
 const reading:ManualPh={id:'manual-example',gardenId:'garden-a',treeId:'tree-09',corner:2,ph:6,method:paperPhMethod,timestamp:1000,cloud:'pending'};
 localStorage.setItem(key,JSON.stringify([reading]));
 const calls:string[]=[];
 let status=401;
 let identity=owner;
 let expectedReading=reading;
 const services={
  identity:async()=>identity,
  profile:async(uid:string)=>assert.equal(uid,owner),
  authorize:async(url:string)=>url,
  send:async(input:RequestInfo|URL,init?:RequestInit)=>{
   calls.push(String(input));
   assert.equal(init?.method,'PUT');
   const {cloud,...expected}=expectedReading;
   assert.deepEqual(JSON.parse(String(init?.body)),expected);
   return new Response(null,{status});
  },
 };
 await assert.rejects(syncManualPh(owner,reading,services),/HTTP 401/);
 assert.equal(readManualPh(key)[0].cloud,'pending');
 identity='other-account';
 await assert.rejects(syncManualPh(owner,reading,services),/đúng tài khoản/);
 await assert.rejects(syncManualPh(owner,{...reading,ph:5.25},services),/chưa hợp lệ/);
 status=200;identity=owner;
 await syncManualPh(owner,reading,services);
 assert.equal(readManualPh(key)[0].cloud,'synced');
 assert.equal(calls.length,2);
 assert.equal(calls[0],calls[1]);
 assert.match(calls[0],/\/users\/owner-a\/manual_ph\/manual-example\.json$/);
 const half:ManualPh={...reading,id:'manual-half',ph:5.5};
 expectedReading=half;
 localStorage.setItem(key,JSON.stringify([half,...readManualPh(key)]));
 await syncManualPh(owner,half,services);
 assert.equal(readManualPh(key)[0].cloud,'synced');
 const meter:ManualPh={...reading,id:'manual-meter',ph:5.8,method:meterPhMethod};
 await assert.rejects(syncManualPh(owner,{...meter,ph:14.1},services),/chưa hợp lệ/);
 expectedReading=meter;
 localStorage.setItem(key,JSON.stringify([meter,...readManualPh(key)]));
 await syncManualPh(owner,meter,services);
 assert.equal(calls.length,4);
 assert.equal(readManualPh(key)[0].cloud,'synced');
});
