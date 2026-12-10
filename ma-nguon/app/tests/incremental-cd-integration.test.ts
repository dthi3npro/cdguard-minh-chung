import test from 'node:test';
import assert from 'node:assert/strict';
import { createIncrementalStudy, appendIncrementalSamples } from '../src/services/incrementalCd';
import { readIntegratedStudy, saveIntegratedStudy, integratedPrediction } from '../src/services/incrementalCdIntegration';
const now=1_800_000_000_000;
const sample={sampleId:'fixture-only',groupId:'fixture-group',readingId:'fixture-r',gardenId:'fixture-training',role:'train',ph:5.86,labCd:1,
 cdUnit:'µg/kg',soilTexture:'silty_clay',extractionMethod:'fixture-method',analyticalMethod:'fixture-AAS',labReportId:'fixture-report',
 measuredAt:now-100,sampledAt:now-100,labVerified:true,sameSampleConfirmed:true,researchConsent:true,sensorSource:'device',
 cdFraction:'extractable',massBasis:'dry_soil',usedInBaselineCalibration:false};
const garden={id:'g1',soilTexture:'silty_clay' as const};
const reading={id:'sensor-new',gardenId:'g1',spotId:'t1',ph:5.86,timestamp:now-100,simulated:false,crs:77,crsVersion:'old'};
test('integrated models persist per garden/owner and retain versions without changing raw readings',()=>{
 const storage=new Map<string,string>();Object.assign(globalThis,{localStorage:{getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>storage.set(k,v)}});
 const study=appendIncrementalSamples(createIncrementalStudy(),[sample],now),before=JSON.stringify(reading);
 assert.equal(readIntegratedStudy('g1','alice',now),null);
 saveIntegratedStudy('g1',study,'alice',now);
 assert.deepEqual(readIntegratedStudy('g1','alice',now),study);
 assert.equal(readIntegratedStudy('g2','alice',now),null);assert.equal(readIntegratedStudy('g1','bob',now),null);
 const prediction=integratedPrediction(garden,reading,study,now);
 assert.ok(prediction.candidate!==null);assert.equal(prediction.revision,1);
 assert.equal(JSON.stringify(reading),before);
 saveIntegratedStudy('g1',createIncrementalStudy(),'alice',now);
 assert.equal(readIntegratedStudy('g1','alice',now)?.revision,0);
 assert.ok([...storage.values()].some(value=>JSON.parse(value).versions.length===2));
});
test('no prediction without a trained model, matching texture or valid sourced reading',()=>{
 const study=appendIncrementalSamples(createIncrementalStudy(),[sample],now);
 assert.equal(integratedPrediction(garden,reading,null,now).candidate,null);
 assert.equal(integratedPrediction({...garden,soilTexture:'clay'},reading,study,now).candidate,null);
 assert.equal(integratedPrediction(garden,{...reading,simulated:true},study,now).candidate,null);
 assert.equal(integratedPrediction(garden,{...reading,gardenId:'g2'},study,now).candidate,null);
 assert.equal(integratedPrediction(garden,{...reading,timestamp:0},study,now).candidate,null);
});
test('corrupt storage is not overwritten and quota failure does not report a successful save',()=>{
 const storage=new Map<string,string>();Object.assign(globalThis,{localStorage:{getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>storage.set(k,v)}});
 saveIntegratedStudy('g1',createIncrementalStudy(),'alice',now);const key=[...storage.keys()][0];
 storage.set(key,'broken');assert.throws(()=>readIntegratedStudy('g1','alice',now));
 assert.throws(()=>saveIntegratedStudy('g1',createIncrementalStudy(),'alice',now));assert.equal(storage.get(key),'broken');
 Object.assign(globalThis,{localStorage:{getItem:()=>null,setItem:()=>{throw new Error('quota');}}});
 assert.throws(()=>saveIntegratedStudy('g1',createIncrementalStudy(),'alice',now));
});
