import test from 'node:test';
import assert from 'node:assert/strict';
import {buildFptResearchGarden,fptDataset,fptExperimentalUnits,importFptResearchGarden,isFptResearchRecord,FPT_GARDEN_ID} from '../src/services/fptResearchGarden';
import {calculateCdResearch,crsFromPH,cdFromCRS} from '../src/utils/cdResearchModel';
import {createGardenBackup,parseGardenBackup,importGardenBackup} from '../src/services/gardenBackup';
import {localStorageService} from '../src/services/localStorageService';
import {metricDataCSV} from '../src/services/metricDataExport';
import {snapshotMeasurementSoil} from '../src/services/measurementSoilContext';
test('Excel source has 8 paired groups, CD01–CD16 preserve the exact A/B pH cells and no invented readings',()=>{
 const b=buildFptResearchGarden(12345);assert.equal(b.garden.name,'Vườn thực nghiệm CDGuard');assert.equal(b.garden.soilTexture,'silty_clay');assert.equal(b.trees.length,16);assert.equal(b.measurements.length,16);
 assert.equal(b.trees[0].name,'CD01');assert.equal(b.trees[15].name,'CD16');assert.equal(b.measurements[0].ph,4.4400000000000004);assert.equal(b.measurements[15].ph,7.6);
 for(const [i,r] of b.measurements.entries()){
  assert.equal(r.researchSource.phCell,fptDataset.readings[i].phCell);assert.equal(r.researchSource.replicate,i%2?'B':'A');assert.equal(r.ph,fptDataset.readings[i].ph);
  assert.equal(r.timestamp,null);for(const key of ['ec','moisture','temperature'] as const)assert.equal(r[key],null);
  assert.equal(b.trees[i].row,undefined);assert.equal(b.trees[i].col,undefined);assert.equal(b.trees[i].treeAge,undefined);assert.equal(b.trees[i].lastMeasuredAt,undefined);
  assert.ok(isFptResearchRecord(r));assert.equal(r.cdAnalysis.phUsed,r.ph);assert.equal(r.crs,crsFromPH(r.ph));assert.equal(r.cdAnalysis.cPred,cdFromCRS(r.crs));
 }
 assert.equal(b.measurements[0].researchSource.labGroup.labCells.M26.cell.value,null);
 assert.equal(b.measurements[0].researchSource.labGroup.labCells.L26.cell.value,4.15625);
 assert.equal(b.measurements[0].researchSource.groupId,b.measurements[1].researchSource.groupId);
 const units=fptExperimentalUnits();assert.equal(units.length,8);assert.ok(units.every(g=>g.nReadings===2));assert.ok(Math.abs(units[0].ph-4.445)<1e-12);
 const changed=calculateCdResearch({...b.measurements[0].cdAnalysis.input,soilTexture:'sand',limeAmount:100,limeUnit:'g/kg'},12345);assert.equal(changed.crsRaw,b.measurements[0].crs);
 const csv=metricDataCSV([b.measurements[0]],'ph');assert.match(csv,/Nhóm thí nghiệm/);assert.match(csv,/B4/);assert.doesNotMatch(csv,/1970/);
});
test('explicit import is idempotent, preserves existing gardens and backup roundtrip preserves source/nulls',()=>{
 const storage=new Map<string,string>([['cdguard_gardens',JSON.stringify([{id:'existing',name:'Giữ nguyên',custom:'raw'}])],['room_tree_locations','[]'],['room_measurements','[]']]);
 const oldStorage=Object.getOwnPropertyDescriptor(globalThis,'localStorage'),oldWindow=Object.getOwnPropertyDescriptor(globalThis,'window');
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>storage.set(k,v),removeItem:(k:string)=>storage.delete(k)}});
 Object.defineProperty(globalThis,'window',{configurable:true,value:new EventTarget()});
 try{
  assert.equal(importFptResearchGarden(12345).added,33);assert.equal(importFptResearchGarden(99999).added,0);
  assert.deepEqual(JSON.parse(storage.get('cdguard_gardens')!)[0],{id:'existing',name:'Giữ nguyên',custom:'raw'});
  const garden=localStorageService.getGardens().find(g=>g.id===FPT_GARDEN_ID)!;assert.equal(garden.area,null);assert.equal(garden.waterSource,'');assert.equal(garden.province,'');
  const backup=parseGardenBackup(JSON.stringify(createGardenBackup(garden)));assert.equal(backup.trees.length,16);assert.equal(backup.measurements.length,16);assert.equal(backup.measurements[0].timestamp,null);
  const before=JSON.parse(JSON.stringify(backup.measurements[0].researchSource));storage.clear();importGardenBackup(backup);assert.deepEqual(JSON.parse(storage.get('room_measurements')!)[0].researchSource,before);assert.equal(JSON.parse(storage.get('room_measurements')!)[0].ec,null);
 }finally{if(oldStorage)Object.defineProperty(globalThis,'localStorage',oldStorage);else delete (globalThis as any).localStorage;if(oldWindow)Object.defineProperty(globalThis,'window',oldWindow);else delete (globalThis as any).window;}
});
test('measurement metadata snapshots shared garden soil/lime without later mutation or inferred zero',()=>{
 const garden={soilTexture:'silty_clay' as const,limingHistory:{status:'applied' as const,amount:2,unit:'kg' as const}};
 const s=snapshotMeasurementSoil(garden,123);garden.limingHistory.amount=50;assert.equal(s.limingHistory.amount,2);assert.equal(s.capturedAt,123);
 const unknown=snapshotMeasurementSoil({},123);assert.equal(unknown.limingHistory,null);assert.equal(unknown.soilTexture,'unknown');
});
