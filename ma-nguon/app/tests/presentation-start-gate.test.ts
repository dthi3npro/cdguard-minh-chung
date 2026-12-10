import test from 'node:test';
import assert from 'node:assert/strict';
import {StartGate,STAGE_LEASE_MS} from '../public/presentation/start-gate.mjs';
import {AppFrameDriver} from '../public/presentation/dom-driver.mjs';

test('run waits for connection, visible screen and ready app, then sends exactly once',()=>{
 const sent:any[]=[],notes:string[]=[];const gate=new StartGate({send:(...args)=>{sent.push(args);},report:n=>{notes.push(n);},now:()=>100});
 gate.arm('start',{scenarioId:'tour'});
 gate.update({connected:false,visible:true,ready:true});
 gate.update({connected:true,visible:false,ready:true});
 gate.update({connected:true,visible:true,ready:false,readinessReason:'Login first'});
 assert.equal(sent.length,0);assert.ok(notes.includes('Login first'));
 gate.update({connected:true,visible:true,ready:true,manualAt:0});
 gate.update({connected:true,visible:true,ready:true,manualAt:0});
 assert.deepEqual(sent,[['start',{scenarioId:'tour'}]]);assert.equal(gate.pending,null);
});
test('Pause cancels a queued run permanently even when app later becomes ready',()=>{
 let sent=0;const gate=new StartGate({send:()=>sent++,now:()=>100});gate.arm('resume',{index:4});gate.cancel();
 gate.update({connected:true,visible:true,ready:true});assert.equal(sent,0);
});
test('manual app input cancels queued automation before it can take control',()=>{
 let sent=0;const gate=new StartGate({send:()=>sent++,now:()=>100});gate.arm('start');
 gate.update({connected:true,visible:true,ready:true,manualAt:101});
 gate.update({connected:true,visible:true,ready:true,manualAt:0});assert.equal(sent,0);assert.equal(gate.pending,null);
});
test('a timed out start never silently resumes on a later heartbeat',()=>{
 let clock=100,sent=0;const gate=new StartGate({send:()=>sent++,now:()=>clock});gate.arm('start');clock=45101;
 gate.update({connected:false});gate.update({connected:true,visible:true,ready:true});assert.equal(sent,0);assert.equal(gate.pending,null);
 assert.equal(STAGE_LEASE_MS,8000);
});
test('a newly selected demo replaces the previous queued demo',()=>{
 const sent:any[]=[];const gate=new StartGate({send:(...args)=>{sent.push(args);},now:()=>100});
 gate.arm('start',{scenarioId:'old'});gate.arm('start',{scenarioId:'new'});gate.update({connected:true,visible:true,ready:true});
 assert.deepEqual(sent,[['start',{scenarioId:'new'}]]);
});
test('new demo can close its own metric popup but never dismiss an unrelated user dialog',()=>{
 const original=globalThis.getComputedStyle;Object.assign(globalThis,{getComputedStyle:()=>({visibility:'visible'})});
 let closed=0;
 const modal={isConnected:true,closest:()=>null,getClientRects:()=>[{}],matches:selector=>selector==='dialog[aria-labelledby="metric-detail-title"]',querySelector:()=>({click:()=>{closed++;}})};
 const nav={isConnected:true,closest:()=>null,getClientRects:()=>[{}]};
 const doc={querySelector:()=>modal,querySelectorAll:css=>css.startsWith('dialog[')?[modal]:css.includes('nav[')?[nav]:[]};
 const driver=new AppFrameDriver({frame:{addEventListener:()=>{}}});driver.document=()=>doc;
 try{
  assert.equal(driver.readiness().ready,false);driver.closeOwnedDialog();assert.equal(closed,0);
  driver.allowedDialog='dialog[aria-labelledby="metric-detail-title"]';
  assert.equal(driver.readiness().ready,true);driver.closeOwnedDialog();assert.equal(closed,1);
  driver.allowedDialog='[aria-label="Unrelated form"]';driver.closeOwnedDialog();assert.equal(closed,1);
 }finally{Object.assign(globalThis,{getComputedStyle:original});}
});
