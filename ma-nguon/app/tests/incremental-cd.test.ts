import test from 'node:test';
import assert from 'node:assert/strict';
import { createIncrementalStudy, appendIncrementalSamples, predictIncrementalCd, evaluateIncrementalStudy, restoreIncrementalStudy } from '../src/services/incrementalCd';
import { cdFromCRS, crsFromPH } from '../src/utils/cdResearchModel';

// Disposable mathematical fixtures, not field measurements or laboratory evidence.
const now=1_800_000_000_000;
function sample(i:number,role:'train'|'validation'='train') {
 const ph=5+i*.07;
 return {sampleId:`s${i}`,groupId:`group${i}`,readingId:`r${i}`,gardenId:role==='train'?'fixture-train':'fixture-holdout',
  role,ph,labCd:cdFromCRS(crsFromPH(ph)!)*2,cdUnit:'µg/kg',soilTexture:'silty_clay',
  extractionMethod:'fixture-extraction',analyticalMethod:'fixture-AAS',labReportId:`fixture-report-${i}`,
  measuredAt:now-10000,sampledAt:now-9000,labVerified:true,sameSampleConfirmed:true,researchConsent:true,sensorSource:'device',
  cdFraction:'extractable',massBasis:'dry_soil',usedInBaselineCalibration:false};
}
test('incremental updates equal sequential updates, are immutable and improve only on explicitly held-out fixtures',()=>{
 const initial=createIncrementalStudy();const before=JSON.stringify(initial);
 const rows=Array.from({length:12},(_,i)=>sample(i));
 const batch=appendIncrementalSamples(initial,rows,now);
 const sequential=rows.reduce((s,row)=>appendIncrementalSamples(s,[row],now),initial);
 assert.deepEqual(batch,sequential);assert.equal(JSON.stringify(initial),before);
 assert.equal(batch.model.count,12);
 const withHoldout=appendIncrementalSamples(batch,[sample(16,'validation'),sample(17,'validation')],now);
 assert.deepEqual(withHoldout.model,batch.model);
 const metrics=evaluateIncrementalStudy(withHoldout);
 assert.equal(metrics.count,2);assert.ok(metrics.candidate!.mae<metrics.baseline!.mae);
 assert.equal(withHoldout.status,'experimental');
 assert.deepEqual(restoreIncrementalStudy(JSON.parse(JSON.stringify(withHoldout)),now),withHoldout);
});
test('reject invalid labels, units, missing provenance, mixed textures or methods and all duplicate groups atomically',()=>{
 const state=appendIncrementalSamples(createIncrementalStudy(),[sample(1)],now);
 const before=JSON.stringify(state);
 for(const patch of [{labCd:0},{labCd:-1},{labCd:null},{cdUnit:'mg/kg'},{labVerified:false},{sameSampleConfirmed:false},
  {researchConsent:false},{sensorSource:'simulated'},{soilTexture:'unknown'},{soilTexture:'clay'},
  {extractionMethod:'different'},{measuredAt:now+1},{labReportId:''},{readingId:''},
  {cdFraction:'total'},{massBasis:'wet_soil'},{usedInBaselineCalibration:true}]) {
  assert.throws(()=>appendIncrementalSamples(state,[{...sample(2),...patch}],now));
 }
 assert.throws(()=>appendIncrementalSamples(state,[sample(1)],now));
 assert.throws(()=>appendIncrementalSamples(state,[{...sample(2),groupId:'group1'}],now));
 assert.throws(()=>appendIncrementalSamples(state,[sample(3),{...sample(4),labCd:null}],now));
 assert.equal(JSON.stringify(state),before);
});
test('validation garden cannot enter training or vice versa; held-out labels do not update weights',()=>{
 const state=appendIncrementalSamples(createIncrementalStudy(),[sample(1)],now);
 assert.throws(()=>appendIncrementalSamples(state,[{...sample(2,'validation'),gardenId:'fixture-train'}],now));
 const holdout=appendIncrementalSamples(createIncrementalStudy(),[sample(2,'validation')],now);
 assert.throws(()=>appendIncrementalSamples(holdout,[{...sample(3),gardenId:'fixture-holdout'}],now));
 assert.equal(evaluateIncrementalStudy(state).candidate,null);
 assert.equal(predictIncrementalCd(createIncrementalStudy(),5.86).candidate,null);
 assert.equal(predictIncrementalCd(state,3).candidate,null);
 assert.equal(predictIncrementalCd(state,8).candidate,null);
});
test('restore rejects forged base versions and recomputes weights instead of trusting an imported model',()=>{
 const state=appendIncrementalSamples(createIncrementalStudy(),[sample(1)],now);
 assert.throws(()=>restoreIncrementalStudy({...state,baseVersion:'other'},now));
 assert.deepEqual(restoreIncrementalStudy({...state,model:{count:999,theta:[999,999]}},now).model,state.model);
});

test('RLS coefficients match the independent closed-form ridge solution for log residuals',()=>{
 const rows=[sample(1),sample(6),{...sample(12),labCd:1.7}];
 const state=appendIncrementalSamples(createIncrementalStudy(),rows,now);
 // Batch normal equation (XᵀX + I) theta = Xᵀy; not the recursive implementation.
 let a=1,b=0,d=1,u=0,v=0;
 const min=4.445,max=7.565;
 for(const row of rows){const x=(row.ph-(min+max)/2)/((max-min)/2),y=Math.log(row.labCd/cdFromCRS(crsFromPH(row.ph)!));a++;b+=x;d+=x*x;u+=y;v+=x*y;}
 const determinant=a*d-b*b;
 assert.ok(Math.abs(state.model.theta[0]-(d*u-b*v)/determinant)<1e-12);
 assert.ok(Math.abs(state.model.theta[1]-(a*v-b*u)/determinant)<1e-12);
});
