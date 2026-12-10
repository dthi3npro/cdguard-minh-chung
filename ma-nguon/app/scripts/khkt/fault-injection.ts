import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {parseRealtimeReading} from '../../src/services/realtimeReading';
import {enqueueIncomingReading,incomingReadingId,pendingIncomingReadings,saveIncomingReading} from '../../src/services/incomingSensorReading';
import {roomStorageService} from '../../src/services/roomStorageService';
import {queueMeasurement,pendingMeasurements,syncMeasurementOutbox} from '../../src/services/measurementOutboxService';
import type {Garden} from '../../src/types';
import {memoryEnvironment,rng,quantile,json,csv} from './shared';

memoryEnvironment();const random=rng(20261110),now=Date.UTC(2026,10,10,12),base=now-10000;
const owner='synthetic-owner',garden={id:'chaos-garden',name:'Dữ liệu thử chaos',deviceId:'esp32-01',crop:'sầu riêng',soilTexture:'silty_clay',limingHistory:{status:'never'}} as Garden;
const trees=Array.from({length:8},(_,i)=>({id:`chaos-tree-${i}`,gardenId:garden.id,name:`Cây thử ${i}`,variety:'Ri6',spotNumber:i+1}));
trees.forEach(t=>roomStorageService.addOrUpdateTreeLocation(t));
type Packet={scenario:string;valid:boolean;uid:number;tree:number;packet:Record<string,any>;expected:any};
const packets:Packet[]=[],make=(uid:number,scenario:string,valid=true):Packet=>{
 const tree=uid%8,expected={deviceId:garden.deviceId,gardenId:garden.id,treeId:trees[tree].id,sessionId:`session-${uid}`,selectedAt:base-1};
 const packet={device_id:garden.deviceId,garden_id:garden.id,tree_id:expected.treeId,session_id:expected.sessionId,measurement_id:`chaos-${uid}`,ts:base+uid,corner:uid%4+1,values:{ph:5.6+(uid%14)/20,ec:200+uid%200,moisture:35+uid%20,temp:27+uid%4,n:20,p:15,k:80}};
 return{scenario,valid,uid,tree,packet,expected};
};
for(let i=0;i<200;i++)packets.push(make(i,'network_drop'));
for(let i=0;i<100;i++){const p=make(200+i,'duplicate');packets.push(p,structuredClone(p));}
for(let i=0;i<200;i++)packets.push(make(300+i,'out_of_order'));
for(let i=0;i<200;i++){const p=make(500+i,'out_of_range',false);if(i%4===0)p.packet.values.ph=15;else if(i%4===1)p.packet.values.ec=-1;else if(i%4===2)p.packet.values.moisture=101;else p.packet.values.temp=101;packets.push(p);}
for(let i=0;i<200;i++){const p=make(700+i,'wrong_tree',false);p.packet.tree_id='foreign-tree';packets.push(p);}
// Seeded Fisher–Yates: every category experiences arrival interleaving as well.
for(let i=packets.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[packets[i],packets[j]]=[packets[j],packets[i]];}
assert.equal(packets.length,1000);
const oracle=new Map(packets.filter(p=>p.valid).map(p=>[p.packet.measurement_id,p]));
const cloud=new Map<string,unknown>(),firstFailure=new Map<string,'before'|'after'>();
for(let i=0;i<200;i++)if(random()<.35)firstFailure.set(`chaos-${i}`,random()<.5?'before':'after');
const injectedNetworkCount=firstFailure.size;let online=true,networkFailures=0,putAttempts=0,offlineChecks=0;
const deps={identity:async()=>owner,online:()=>online,send:async(gardenId:string,payload:any)=>{
 putAttempts++;const fail=firstFailure.get(payload.measurementId);firstFailure.delete(payload.measurementId);
 if(fail==='before'){networkFailures++;throw Error('injected disconnect before commit');}
 cloud.set(`${gardenId}:${payload.deviceId}:${payload.measurementId}`,structuredClone(payload));
 if(fail==='after'){networkFailures++;throw Error('injected lost acknowledgement');}
 return payload.measurementId as string;
}};
const logs:any[]=[],started=performance.now();let rejectCount=0,duplicateSuppressed=0,acceptedInvalid=0,validLostAtLocal=0;
for(let order=0;order<packets.length;order++){
 const p=packets[order],t=performance.now(),beforeCount=roomStorageService.getStoredMeasurements().length;let rejected=false,error='',localAdded=false;
 try{
  const parsed=parseRealtimeReading({[`p${order}`]:p.packet},p.expected);
  // Explicit contract bridge used by this harness: parser EC µS/cm -> inbox EC dS/m.
  const data={deviceId:parsed.deviceId,gardenId:parsed.gardenId,treeId:parsed.treeId,sessionId:parsed.sessionId,ts:parsed.ts,ph:parsed.ph,ec:parsed.ec/1000,moisture:parsed.moisture,temp:parsed.temp,n:parsed.n,p:parsed.p,k:parsed.k,corner:parsed.corner};
  enqueueIncomingReading(owner,{success:true,online:true,data},now);
  const id=incomingReadingId(data),pending=pendingIncomingReadings(owner,garden.deviceId).find(r=>r.id===id);
  const stored=pending?saveIncomingReading(owner,id,garden,trees[p.tree].id,(p.uid%4+1) as 1|2|3|4,false,now):roomStorageService.getStoredMeasurements().find(r=>r.id===id);
  if(!stored)throw Error('valid packet missing after enqueue');
  if(!p.valid)acceptedInvalid++;
  localAdded=roomStorageService.getStoredMeasurements().length>beforeCount;
  if(!localAdded)duplicateSuppressed++;
  if(!stored.syncedToCloud){
   // Adapter is explicit: incoming-save currently does not automatically call schema-v2 outbox.
   // These synthetic raw/quality fields are harness inputs, not physical measurements.
   const payload={measurementId:parsed.measurementId,treeId:stored.spotId,sessionId:parsed.sessionId!,deviceId:stored.deviceId!,tsDevice:stored.timestamp,ph:stored.ph,ec:stored.ec,moisture:stored.moisture,temp:stored.temperature,n:stored.n,p:stored.p,k:stored.k,simulated:true,raw:{n:3,std:{ph:0,ec:0,moisture:0,temp:0}},quality:{soilPreset:'am',depthCm:0,tiltDeg:0,insertTries:1,pilotUsed:false,mudFoot:false,battV:0,stable:true,score:0}} as const;
   queueMeasurement({ownerUid:owner,gardenId:garden.id,recordId:stored.id,payload});
  }
 }catch(e){rejected=true;error=(e as Error).message;if(!p.valid)rejectCount++;else validLostAtLocal++;}
 const localMs=performance.now()-t,netStart=performance.now();
 online=!(p.scenario==='network_drop'&&random()<.3);if(!online)offlineChecks++;
 try{await syncMeasurementOutbox(deps);}catch{/* Expected injected fault; persistent queue remains. */}
 logs.push({order,scenario:p.scenario,measurementId:p.packet.measurement_id,expectedValid:p.valid,rejected,localAdded,localMs,endToEndHarnessMs:performance.now()-t,syncAttemptMs:performance.now()-netStart,error});
}
online=true;let recoveryPasses=0;
while(pendingMeasurements().length&&recoveryPasses++<1000){try{await syncMeasurementOutbox(deps);}catch{}}
const stored=roomStorageService.getStoredMeasurements(),missingLocal=[...oracle.values()].filter(p=>!stored.some(r=>r.timestamp===p.packet.ts&&r.spotId===trees[p.tree].id)),missingCloud=[...oracle.keys()].filter(id=>!cloud.has(`${garden.id}:${garden.deviceId}:${id}`));
const bindingErrors=stored.filter(r=>{const p=[...oracle.values()].find(p=>p.packet.ts===r.timestamp);return !p||r.spotId!==trees[p.tree].id;}).length;
const treeLatestCorrect=trees.every(t=>{const values=stored.filter(r=>r.spotId===t.id);return roomStorageService.getTreeLocations(garden.id).find(x=>x.id===t.id)?.lastMeasuredAt===Math.max(...values.map(r=>r.timestamp));});
const summary={seed:20261110,packets:packets.length,uniqueValid:oracle.size,invalidPackets:400,invalidCorrectlyRejected:rejectCount,invalidRejectionRatePercent:100*rejectCount/400,acceptedInvalid,duplicatePackets:100,duplicateSuppressed,localCount:stored.length,cloudLogicalCount:cloud.size,validLocalMissing:missingLocal.length,validCloudMissing:missingCloud.length,validDataLossPercent:100*missingCloud.length/oracle.size,localExceptionsOnValid:validLostAtLocal,bindingErrors,treeLatestCorrect,outboxRemaining:pendingMeasurements().length,injectedNetworkCount,networkFailures,offlineChecks,putAttempts,recoveryPasses,totalHarnessMs:performance.now()-started,p50Ms:quantile(logs.map(r=>r.localMs),.5),p95Ms:quantile(logs.map(r=>r.localMs),.95),p99Ms:quantile(logs.map(r=>r.localMs),.99),syncInclusiveP95Ms:quantile(logs.map(r=>r.endToEndHarnessMs),.95)};
const perScenario=['network_drop','duplicate','out_of_order','out_of_range','wrong_tree'].map(s=>{const rows=logs.filter(r=>r.scenario===s);return{scenario:s,packets:rows.length,expectedValidPackets:rows.filter(r=>r.expectedValid).length,rejected:rows.filter(r=>r.rejected).length,p50Ms:quantile(rows.map(r=>r.localMs),.5),p95Ms:quantile(rows.map(r=>r.localMs),.95),p99Ms:quantile(rows.map(r=>r.localMs),.99)};});
json('chaos-1000.json',{kind:'Synthetic software fault injection; not field/device/Firebase performance',bridge:'Parser-to-inbox unit conversion and explicit inbox-to-schema-v2-outbox adapter in harness; production incoming path uses a different local retry path',summary,perScenario,logs});
csv('chaos-1000-packets.csv',logs);csv('chaos-summary.csv',perScenario);
assert.equal(acceptedInvalid,0);assert.equal(rejectCount,400);assert.equal(missingLocal.length,0);assert.equal(missingCloud.length,0);assert.equal(stored.length,500);assert.equal(cloud.size,500);assert.equal(bindingErrors,0);assert.ok(treeLatestCorrect);assert.equal(pendingMeasurements().length,0);
console.log(JSON.stringify(summary,null,2));
