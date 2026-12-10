import test from 'node:test';
import assert from 'node:assert/strict';
import {syncTreeRecord} from '../src/services/treeMeasurementService';
import type {DetailedMeasurement} from '../src/services/roomStorageService';
test('synthetic C seed never reaches Firebase identity or PUT',async()=>{
 let calls=0;
 const identity=async()=>{calls++;return 'test';};
 for(const partial of [
 {id:'vuon-c-C-01-1',gardenId:'demo-vuon-c'},
 {id:'new-test',gardenId:'demo-vuon-c',synthetic:true},
 {id:'demo-live-C-01-1',gardenId:'demo-vuon-c',simulated:true},
 ]){
  assert.equal(await syncTreeRecord(partial as DetailedMeasurement,identity),false);
 }
 assert.equal(calls,0);
});
