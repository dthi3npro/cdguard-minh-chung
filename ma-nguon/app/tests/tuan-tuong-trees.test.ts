import test from 'node:test';import assert from 'node:assert/strict';
import {ensureTuanTuongSourceTrees,tuanTuongGroupForTree} from '../src/services/tuanTuongTrees';
import {roomStorageService} from '../src/services/roomStorageService';
import {TUAN_TUONG_GARDEN_ID,gardenFieldRows} from '../src/services/gardenFieldData';
import {seedLocalFirebaseTrees} from '../src/services/localFirebaseTreeImport';
import packetsByGarden from '../src/data/localFirebaseNov20.json';
const map=new Map<string,string>();Object.assign(globalThis,{localStorage:{getItem:(k:string)=>map.get(k)??null,setItem:(k:string,v:string)=>map.set(k,v),removeItem:(k:string)=>map.delete(k)},window:new EventTarget()});
test('Firebase import assigns all corners in source order and backfills saved rows without duplicating readings',()=>{
 map.clear();
 for(const [group,gardenId] of [TUAN_TUONG_GARDEN_ID,'phi-yen-2026-09-05','nguyen-khoi-2026-11-20'].entries()){
  seedLocalFirebaseTrees(gardenId,group);
  const rows=roomStorageService.getStoredMeasurements(gardenId).sort((a,b)=>a.timestamp-b.timestamp);
  const trees=roomStorageService.getTreeLocations(gardenId);
  const treeById=new Map(trees.map(tree=>[tree.id,tree.spotNumber]));
  assert.deepEqual(rows.map(row=>row.timestamp),packetsByGarden[group].map(packet=>packet.ts));
  for(const [index,row] of rows.entries()){
   assert.equal(row.corner,index%4+1);
   assert.equal(treeById.get(row.spotId),Math.floor(index%(trees.length*4)/4)+1);
  }
 }
 const rows=roomStorageService.getStoredMeasurements();
 const [missing,explicit]=rows.filter(row=>row.gardenId===TUAN_TUONG_GARDEN_ID).sort((a,b)=>a.timestamp-b.timestamp);
 roomStorageService.saveMeasurements(rows.map(row=>row.id===missing.id?{...row,corner:undefined}:row.id===explicit.id?{...row,corner:4}:row));
 seedLocalFirebaseTrees(TUAN_TUONG_GARDEN_ID,0);
 const updated=roomStorageService.getStoredMeasurements();
 assert.equal(updated.length,789);
 assert.deepEqual(updated.find(row=>row.id===missing.id),missing);
 assert.equal(updated.find(row=>row.id===explicit.id)?.corner,4);
 map.clear();
});
test('source history creates isolated stable local tree profiles and keeps all 208 original records',()=>{const existing={id:'existing',gardenId:'another-garden',spotNumber:1,name:'Cây tự nhập',variety:'Ri6'};map.set('room_tree_locations',JSON.stringify([existing]));const before=JSON.stringify(gardenFieldRows(TUAN_TUONG_GARDEN_ID));ensureTuanTuongSourceTrees();const trees=roomStorageService.getTreeLocations(TUAN_TUONG_GARDEN_ID);assert.equal(trees.length,52);assert.deepEqual(roomStorageService.getTreeLocations().find(t=>t.id==='existing'),existing);const generated=trees.filter(t=>t.id.startsWith('tuan-tuong-source-group-'));assert.equal(generated.length,52);const groups=generated.map(t=>tuanTuongGroupForTree(TUAN_TUONG_GARDEN_ID,t.id)!);assert.ok(groups.every(g=>g.readings.length===4));assert.equal(new Set(groups.flatMap(g=>g.readings.map(r=>r.id))).size,208);assert.ok(groups.flatMap(g=>g.readings).every(r=>r.measuredAt===null));assert.ok(generated.every(t=>t.treeAge===undefined&&t.estimatedProfileFields?.includes('height')&&t.row===Math.floor((t.spotNumber-1)/8)+1&&t.col===(t.spotNumber-1)%8+1));assert.equal(JSON.stringify(gardenFieldRows(TUAN_TUONG_GARDEN_ID)),before);assert.deepEqual(roomStorageService.getMeasurements(TUAN_TUONG_GARDEN_ID),[]);assert.equal(tuanTuongGroupForTree(TUAN_TUONG_GARDEN_ID,'existing'),null);ensureTuanTuongSourceTrees();assert.equal(roomStorageService.getTreeLocations(TUAN_TUONG_GARDEN_ID).length,52);});

test('existing Tuấn Tường profiles are never silently matched or duplicated',()=>{map.clear();const existing={id:'owner-tree',gardenId:TUAN_TUONG_GARDEN_ID,spotNumber:1,name:'Cây của chủ vườn',variety:''};map.set('room_tree_locations',JSON.stringify([existing]));ensureTuanTuongSourceTrees();assert.deepEqual(roomStorageService.getTreeLocations(TUAN_TUONG_GARDEN_ID),[existing]);assert.equal(map.get('cdguard:tuan-tuong-source-trees:v1'),undefined);});

test('new local measurement remains with its selected profile and never rewrites original rows',()=>{map.clear();ensureTuanTuongSourceTrees();const id='tuan-tuong-source-group-01';const before=JSON.stringify(tuanTuongGroupForTree(TUAN_TUONG_GARDEN_ID,id));roomStorageService.addMeasurement({id:'fixture-new',gardenId:TUAN_TUONG_GARDEN_ID,spotId:id,locationName:'Cây 01',timestamp:1700000000000,dayStr:'14/11',timeStr:'00:00',sessionName:'Khác',ph:6,ec:0.2,moisture:40,temperature:27,crs:null,syncedToCloud:true});assert.equal(roomStorageService.getMeasurements(TUAN_TUONG_GARDEN_ID).filter(r=>r.spotId===id).length,1);assert.equal(roomStorageService.getMeasurements(TUAN_TUONG_GARDEN_ID).filter(r=>r.spotId==='tuan-tuong-source-group-02').length,0);assert.equal(JSON.stringify(tuanTuongGroupForTree(TUAN_TUONG_GARDEN_ID,id)),before);});
