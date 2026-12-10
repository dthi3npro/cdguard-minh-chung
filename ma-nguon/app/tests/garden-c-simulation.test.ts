import test from 'node:test';
import assert from 'node:assert/strict';
import {GARDEN_C,GARDEN_C_DAYS,GARDEN_C_FERTILIZER_LOGS,GARDEN_C_FIELD_READINGS,GARDEN_C_ID,GARDEN_C_TREES} from '../src/data/gardenCSimulation';
import {cdFromCRS,crsFromPH} from '../src/utils/cdResearchModel';
import {roomStorageService} from '../src/services/roomStorageService';
import {currentGardenCrs} from '../src/services/currentGardenCrs';
import {buildEvidencePlan} from '../src/services/evidenceSolutions';
import {fertilizerJournal} from '../src/services/fertilizerJournal';
import {buildMonitoringSeries,fertilizerMarkers} from '../src/services/gardenMonitoring';
import {createGardenBackup,parseGardenBackup} from '../src/services/gardenBackup';

test('Vườn C có đúng 63 lần đo giả lập, đủ mọi dải CRS và 8 luật',()=>{
 assert.equal(GARDEN_C_TREES.length,9);
 assert.equal(GARDEN_C_DAYS.length,7);
 assert.equal(GARDEN_C_DAYS.at(-1)!-GARDEN_C_DAYS[0],6*86400000);
 const records=GARDEN_C_TREES.flatMap(tree=>tree.readings);
 assert.equal(records.length,63);
 assert.equal(new Set(records.map(row=>row.id)).size,63);
 for(const tree of GARDEN_C_TREES){
  assert.deepEqual(tree.readings.map(row=>row.measuredAt),GARDEN_C_DAYS);
  for(const row of tree.readings){
   assert.equal(row.treeId,tree.id);
   assert.ok(row.simulated&&row.gardenId==='demo-vuon-c'&&row.corner===1);
   assert.ok([row.ph,row.ec,row.vwc,row.temperature,row.n,row.p,row.k].every(Number.isFinite));
   assert.equal(row.crs,tree.id==='C-09'?null:crsFromPH(row.ph));
   assert.equal(row.cd,row.crs===null?null:cdFromCRS(row.crs));
  }
 }
 const latest=GARDEN_C_TREES.map(tree=>tree.readings[6]);
 assert.equal(new Set(latest.map(row=>row.result.band.label)).size,5);
 assert.deepEqual([...new Set(latest.flatMap(row=>row.result.matched.map(rule=>rule.rule_id)))].sort(),
  ['R-01','R-02','R-03','R-04','R-05','R-06','R-07','R-08']);
});

test('seedGardenCMeasurements khởi tạo 9 cây và 63 bản ghi minh họa dùng luồng vườn chung',()=>{
 const store=new Map<string,string>();
 const prevStorage=globalThis.localStorage;
 const prevWindow=globalThis.window;
 Object.assign(globalThis,{
  localStorage:{
   getItem:(k:string)=>store.get(k)??null,
   setItem:(k:string,v:string)=>store.set(k,v),
   removeItem:(k:string)=>store.delete(k),
  },
  window:new EventTarget(),
 });
 try{
  roomStorageService.seedGardenCMeasurements();
  const trees=roomStorageService.getTreeLocations(GARDEN_C_ID);
  const rows=roomStorageService.getMeasurements(GARDEN_C_ID);
  assert.equal(trees.length,9);
  assert.equal(rows.length,GARDEN_C_FIELD_READINGS.length);
  assert.equal(rows.length,63);
  assert.ok(rows.every(r=>!r.simulated&&r.synthetic===true&&r.recordedInField===false&&!/^demo[-_]/i.test(r.id)));
  const summary=currentGardenCrs(GARDEN_C_ID,trees.map(t=>t.id),rows,GARDEN_C_DAYS[6]+1000);
  assert.equal(summary.total,9);
  assert.equal(summary.count,9);
  assert.ok(summary.mean!==null);
  const c03=rows.find(r=>r.spotId==='C-03');
  const plan=buildEvidencePlan(GARDEN_C,c03,rows,GARDEN_C_DAYS[6]+1000);
  assert.equal(plan.state,'ready');
  assert.ok(plan.tasks.some(t=>t.id==='humic-root-support'));
  assert.equal(GARDEN_C.limingHistory?.status,'applied');
  assert.equal(GARDEN_C.limingHistory?.amount,13.5);
  assert.equal(GARDEN_C.limingHistory?.amountPerTreeKg,1.5);
  assert.equal(GARDEN_C.limingHistory?.ringInnerM,0.6);
  assert.equal(GARDEN_C.limingHistory?.ringOuterM,1.8);
  const ferts=fertilizerJournal.list(GARDEN_C_ID);
  assert.equal(ferts.length,GARDEN_C_FERTILIZER_LOGS.length);
  const markers=fertilizerMarkers(ferts,GARDEN_C_ID,'all',GARDEN_C_DAYS[0],GARDEN_C_DAYS[6]);
  assert.equal(markers.length,4);
  const series=buildMonitoringSeries(rows,false);
  assert.equal(series.length,7);
  assert.ok(series.every(point=>
   [point.ph,point.ec,point.moisture,point.temp,point.n,point.p,point.k,point.crs]
    .every(v=>typeof v==='number'&&Number.isFinite(v))
  ));
  const backup=parseGardenBackup(JSON.stringify(createGardenBackup(GARDEN_C)));
  assert.equal(backup.measurements.length,63);
  assert.equal(backup.fertilizerLogs.length,4);
  assert.equal(backup.garden.limingHistory?.amount,13.5);
  for(const item of ferts)fertilizerJournal.remove(GARDEN_C_ID,item.id);
  roomStorageService.seedGardenCMeasurements();
  assert.equal(fertilizerJournal.list(GARDEN_C_ID).length,0);
 }finally{
  Object.assign(globalThis,{localStorage:prevStorage,window:prevWindow});
 }
});


test('vườn C demo dùng cùng màn hình chính, bộ lọc và lịch sử như vườn chuẩn',async()=>{
 const {readFileSync}=await import('node:fs');
 const field=readFileSync('src/views/FieldGardenTab.tsx','utf8');
 assert.doesNotMatch(field,/GardenCLivePanel/);
 assert.match(field,/GardenGrid/);assert.match(field,/TreeDetailView/);
 const {gardenOverviewRecords}=await import('../src/services/gardenOverview');
 const {scopedTreeMeasurements}=await import('../src/services/gardenLayout');
 const rows=GARDEN_C_FIELD_READINGS.map(r=>({...r,spotId:r.treeId,locationName:r.treeName,synthetic:true,simulated:false,recordedInField:false,notes:'Dữ liệu minh họa Vườn C'}));
 assert.equal(gardenOverviewRecords(rows as any,GARDEN_C_ID,GARDEN_C_TREES.map(t=>t.id)).length,63);
 assert.equal(scopedTreeMeasurements(rows,GARDEN_C_ID,'C-03').length,7);
});
