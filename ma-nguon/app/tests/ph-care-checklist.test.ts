import assert from 'node:assert/strict';
import test from 'node:test';
import type {Garden} from '../src/types';
import {buildActionableCrsRemediation,buildEvidencePlan} from '../src/services/evidenceSolutions';
import {manualPhToMeasurement, meterPhMethod,paperPhMethod} from '../src/services/manualPhStorage';
import type {TreeLocation} from '../src/services/roomStorageService';
import {limeProductForBufferedSoil} from '../src/utils/limePrescription';
import {readingPhIndex} from '../src/services/phIndex';
import {crsFromPhAndL} from '../src/utils/cdResearchModel';

const now = Date.parse('2026-11-27T12:00:00+07:00');
const garden = {id:'g', name:'Vườn', crop:'sầu riêng', limingHistory:{status:'never'}} as Garden;
const reading = (ph:number, timestamp=now-60_000) => manualPhToMeasurement({
 id:'manual-one',gardenId:'g',treeId:'tree-1',corner:2,ph,method:meterPhMethod,timestamp,
},'Cây 01');
const lime = {status:'applied', appliedOn:'2026-11-25', amountPerTreeKg:1, ringInnerM:0.6,
 ringOuterM:1.4, mixDepthM:0.1, soilTilled:true} as const;

test('pH 4 keeps CRS blank and gives targeted work in today, week and month',()=>{
 const plan=buildEvidencePlan(garden,reading(4),[],now);
 assert.equal(plan.crs,null);
 assert.equal(plan.tasks[0].id,'ph-strong-acid');
 assert.deepEqual(plan.tasks.filter(t=>t.id.startsWith('ph-')).map(t=>t.period),['today','week','month']);
 assert.match(plan.tasks[0].reason,/Góc 2.*pH 4/);
 assert.ok(plan.tasks.every(t=>t.id!=='acid-soil'));
});

test('mild acidity and readings before lime get different actions',()=>{
 const mild=buildEvidencePlan(garden,reading(5.2),[],now);
 assert.equal(mild.tasks[0].id,'ph-mild-acid');
 assert.ok(mild.tasks.every(t=>t.id!=='acid-soil'));
 const before=buildEvidencePlan({...garden,limingHistory:lime},reading(4.8,now-4*86_400_000),[],now);
 assert.equal(before.tasks[0].id,'ph-before-lime');
 assert.match(before.tasks[0].steps.join(' '),/Khoan bón thêm/);
});

test('observed standing water stays first even with normal or out-of-model pH',()=>{
 for(const ph of [4,6])assert.equal(buildEvidencePlan(garden,reading(ph),[],now,undefined,true).tasks[0].id,'ph-standing-water');
});

test('research checklist prioritizes recent lime and protects roots during fruit development',()=>{
 const sample=reading(4.8);
 const recent=buildEvidencePlan({...garden,limingHistory:lime},sample,[],now,'nuoi_trai');
 assert.equal(recent.tasks[0].id,'ph-recent-lime');
 assert.match(recent.tasks[0].steps.join(' '),/vùng đã rải.*Khoan bón thêm/s);
 assert.equal(buildEvidencePlan({...garden,limingHistory:lime},sample,[],now,'nuoi_trai',true).tasks[0].id,'ph-standing-water');
 const fruit=buildEvidencePlan(garden,sample,[],now,'nuoi_trai');
 assert.equal(fruit.tasks[0].id,'ph-sensitive-stage');
 assert.match(fruit.tasks[0].steps.join(' '),/tránh xới sâu/i);
 assert.match(buildEvidencePlan(garden,sample,[],now,'sau_thu_hoach').tasks[0].steps.join(' '),/khả năng đệm/);
});

test('strip and CaCl2 measurements keep model output but must not open the lime calculator',()=>{
 const tree={id:'tree-1',gardenId:'g',stage:'sau_thu_hoach'} as TreeLocation;
 const paper={...reading(4.5),manualMethod:paperPhMethod};
 assert.match(buildEvidencePlan(garden,paper,[],now).tasks[0].steps.join(' '),/Xác nhận pH bằng máy/);
 assert.equal(buildActionableCrsRemediation(garden,tree,paper,[],now)?.candidate,false);
 const calciumChloride={...reading(4.8),manualMethod:undefined,phMethod:'cacl2_0_01M' as const};
 assert.equal(buildActionableCrsRemediation(garden,tree,calciumChloride,[],now)?.candidate,false);
 assert.equal(readingPhIndex(garden,paper,now).analysis?.status,'research');
});

test('planned lime is derived from soil buffer, effective depth and actual material efficiency',()=>{
 const input={bufferMgKgPh:1000,initialPh:4.8,targetPh:5.8,innerM:0,outerM:1,depthCm:10,densityTPerM3:1,envPercent:80};
 const planned=limeProductForBufferedSoil(input);
 assert.ok(planned);
 assert.equal(planned.areaM2,Math.PI);
 assert.ok(Math.abs(planned.productKg-Math.PI/8)<1e-10);
 assert.equal(limeProductForBufferedSoil({...input,depthCm:NaN}),null);
 assert.equal(limeProductForBufferedSoil({...input,envPercent:0}),null);
 assert.equal(limeProductForBufferedSoil({...input,targetPh:7}),null);
});

test('manual pH calculates the model with and without applicable lime, without other channels',()=>{
 const sample=reading(6.5);
 const noLime=readingPhIndex(garden,sample,now).analysis!;
 assert.equal(noLime.crsDisplay?.toFixed(2),'14.75');
 assert.equal(noLime.L,null);
 const withLime=readingPhIndex({...garden,limingHistory:lime},sample,now).analysis!;
 assert.ok(withLime.L!>0);
 assert.equal(withLime.crsRaw,crsFromPhAndL(sample.ph,withLime.L!));
 const before=readingPhIndex({...garden,limingHistory:lime},reading(6.5,now-4*86_400_000),now).analysis!;
 assert.equal(before.L,null);
 assert.equal(readingPhIndex({...garden,limingHistory:lime},reading(4),now).analysis?.crsRaw,null);
});
