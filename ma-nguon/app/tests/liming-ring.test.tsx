import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {calculateLimingRing} from '../src/utils/limingRing';
import {normalizeLimingHistory,gardenLimingPatch,evaluateGardenLimeCrsPersistence} from '../src/services/gardenLiming';
import {GardenLimingField} from '../src/components/GardenLimingField';
import {readingPhIndex} from '../src/services/phIndex';
import {snapshotMeasurementSoil} from '../src/services/measurementSoilContext';
const ring={amountPerTreeKg:1.5,ringInnerM:0.5,ringOuterM:1,mixDepthM:0.2,bulkDensityTPerM3:1};
const close=(a:number|null,b:number)=>assert.ok(a!==null&&Math.abs(a-b)<1e-10,`${a} != ${b}`);
test('ring conversions use annular area and explicit depth/density units',()=>{
 const r=calculateLimingRing(ring);close(r.areaM2,Math.PI*0.75);close(r.kgPerM2,2/Math.PI);close(r.kgPerM3,10/Math.PI);close(r.gramsPerCm2,0.2/Math.PI);close(r.gramsPerCm3,0.01/Math.PI);close(r.gramsPerKgSoil,10/Math.PI);close(r.gramsPer20gSoil,0.2/Math.PI);
 assert.deepEqual(r.reasons,{});
});
test('missing or invalid fields leave dependent quantities null with reasons',()=>{
 const empty=calculateLimingRing({});assert.equal(empty.areaM2,null);assert.ok(empty.reasons.areaM2);assert.ok(empty.reasons.gramsPer20gSoil);
 const noMass=calculateLimingRing({...ring,amountPerTreeKg:null});close(noMass.areaM2,Math.PI*0.75);assert.equal(noMass.kgPerM2,null);
 const noDepth=calculateLimingRing({...ring,mixDepthM:null});close(noDepth.kgPerM2,2/Math.PI);assert.equal(noDepth.kgPerM3,null);
 const noDensity=calculateLimingRing({...ring,bulkDensityTPerM3:null});close(noDensity.kgPerM3,10/Math.PI);assert.equal(noDensity.gramsPerKgSoil,null);
 for(const patch of [{ringInnerM:-1},{ringOuterM:0.5},{ringOuterM:0.3},{ringOuterM:Infinity},{amountPerTreeKg:0},{mixDepthM:0},{bulkDensityTPerM3:NaN}])assert.equal(calculateLimingRing({...ring,...patch}).gramsPer20gSoil,null);
 close(calculateLimingRing({...ring,ringInnerM:0}).areaM2,Math.PI);
});
test('legacy totals never infer per-tree mass, radii, depth or density',()=>{
 const raw={status:'applied',amount:12,unit:'kg',legacy:'keep'} as const;const normalized=normalizeLimingHistory(raw);
 for(const key of Object.keys(ring))assert.ok(!(key in normalized));assert.equal(calculateLimingRing(normalized).kgPerM2,null);
 assert.equal(JSON.stringify(raw),'{"status":"applied","amount":12,"unit":"kg","legacy":"keep"}');
});
test('garden normalizer and remote patch preserve optional ring values and explicit nulls',()=>{
 const value={status:'applied',...ring} as const;assert.equal(normalizeLimingHistory(value).ringInnerM,0.5);assert.equal(gardenLimingPatch(value).amountPerTreeKg,1.5);
 assert.equal(normalizeLimingHistory({...value,ringInnerM:0}).ringInnerM,0);assert.equal(normalizeLimingHistory({...value,mixDepthM:null}).mixDepthM,null);
});
test('garden-only field explains the ring and shows editable defaults without mutating legacy data',()=>{
 const raw={status:'applied' as const,amount:12,unit:'kg' as const};const before=JSON.stringify(raw);
 const html=renderToStaticMarkup(<GardenLimingField value={raw} onChange={()=>{}}/>);
 assert.match(html,/kg mỗi gốc/);assert.match(html,/0,5–1 m/);assert.match(html,/0,7–1 m/);assert.match(html,/0,5–1,5 m/);assert.match(html,/0,5–2 m/);assert.match(html,/Có xới trộn đất/);assert.match(html,/r1/);assert.match(html,/r2/);assert.match(html,/0.2/);assert.match(html,/chọn công thức CRS/i);assert.equal(JSON.stringify(raw),before);
 const filled=renderToStaticMarkup(<GardenLimingField value={{status:'applied',...ring,soilTilled:true}} onChange={()=>{}}/>);assert.match(filled,/0,06366/);assert.match(filled,/g vôi \/ cm²/);assert.match(filled,/0,003183/);assert.match(filled,/g vôi \/ cm³/);
});
test('supplementary ring snapshot is lossless and cannot change the pH-only CRS',()=>{
 const garden={id:'ring-test',limingHistory:{status:'applied' as const,...ring}};
 const row={id:'sensor-ring',gardenId:garden.id,spotId:'t1',timestamp:Date.now()-1000,ph:5.86,simulated:false};
 const now=Date.now();const before=readingPhIndex({id:garden.id},row,now);assert.deepEqual(readingPhIndex(garden,row,now).analysis,before.analysis);
 const snap=snapshotMeasurementSoil(garden,123);assert.deepEqual(snap.limingHistory,garden.limingHistory);assert.notEqual(snap.limingHistory,garden.limingHistory);
});

test('garden backup/import preserves raw ring fields and legacy totals without migration',async()=>{
 const storage=new Map<string,string>();Object.assign(globalThis,{localStorage:{getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>storage.set(k,v),removeItem:(k:string)=>storage.delete(k)},window:new EventTarget()});
 const {DEFAULT_GARDEN}=await import('../src/services/demoDataService');
 const {localStorageService}=await import('../src/services/localStorageService');
 const {createGardenBackup,parseGardenBackup,importGardenBackup}=await import('../src/services/gardenBackup');
 for(const limingHistory of [{status:'applied' as const,...ring,amount:12,unit:'kg' as const,legacy_marker:'keep'},{status:'applied' as const,amount:12,legacy_marker:'old'}, {status:'applied' as const,...ring,mixDepthM:null}]){
  storage.clear();const garden={...DEFAULT_GARDEN,id:'ring-backup',limingHistory};localStorageService.saveGardens([garden]);
  const backup=parseGardenBackup(JSON.stringify(createGardenBackup(garden)));assert.deepEqual(backup.garden.limingHistory,limingHistory);
  storage.clear();importGardenBackup(backup);assert.deepEqual(localStorageService.getGardens()[0].limingHistory,limingHistory);
 }
});

test('a cleared or absent saved depth/density is not refilled when a ring already exists',()=>{
 for(const missing of [null,undefined]){
  const html=renderToStaticMarkup(<GardenLimingField value={{status:'applied',...ring,mixDepthM:missing,bulkDensityTPerM3:missing}} onChange={()=>{}}/>);
  assert.match(html,/data-lime-field="mixDepthM"[^>]*value=""/);
  assert.match(html,/data-lime-field="bulkDensityTPerM3"[^>]*value=""/);
  assert.match(html,/Cần độ sâu trộn/);
 }
});

test('lime persistence days and tillage automatically choose ph_and_lime vs ph_only CRS formula',()=>{
 const now=Date.parse('2026-11-21T12:00:00+07:00');
 const recentTilled={status:'applied' as const,...ring,appliedOn:'2026-10-25',soilTilled:true,persistenceDays:180};
 const active=evaluateGardenLimeCrsPersistence(recentTilled,now);
 assert.equal(active.stillPersists,true);
 assert.equal(active.formulaBranch,'ph_and_lime');
 assert.ok(active.limeL!==null&&active.limeL>0);
 const untilled=evaluateGardenLimeCrsPersistence({...recentTilled,soilTilled:false},now);
 assert.equal(untilled.formulaBranch,'ph_only');
 assert.equal(untilled.limeL,null);
 assert.equal(untilled.gramsPerCm3,null);
 assert.ok(untilled.gramsPerCm2!==null);
 const expired=evaluateGardenLimeCrsPersistence({...recentTilled,appliedOn:'2026-01-01'},now);
 assert.equal(expired.stillPersists,false);
 assert.equal(expired.formulaBranch,'ph_only');
 const row={id:'sensor-lime',gardenId:'g-lime',spotId:'t1',timestamp:now-1000,ph:5.5,simulated:false};
 const withLime=readingPhIndex({id:'g-lime',limingHistory:recentTilled},row,now).analysis!;
 const noLime=readingPhIndex({id:'g-lime',limingHistory:{...recentTilled,appliedOn:'2026-01-01'}},row,now).analysis!;
 assert.ok(withLime.L!==null&&withLime.L>0);
 assert.equal(noLime.L,null);
 assert.notEqual(withLime.crsRaw,noLime.crsRaw);
 assert.equal(evaluateGardenLimeCrsPersistence({...recentTilled,soilTilled:undefined},now).formulaBranch,'ph_and_lime');
 assert.equal(evaluateGardenLimeCrsPersistence({...recentTilled,mixDepthM:undefined},now).formulaBranch,'ph_only');
 assert.equal(evaluateGardenLimeCrsPersistence({...recentTilled,amountPerTreeKg:100},now).formulaBranch,'ph_only');
 assert.equal(evaluateGardenLimeCrsPersistence({...recentTilled,persistenceDays:29},now).persistenceDays,180);
 assert.equal(readingPhIndex({id:'g-lime',limingHistory:recentTilled},{...row,timestamp:Date.parse('2026-10-24')},now).analysis?.L,null);
});
