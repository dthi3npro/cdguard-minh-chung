import test from 'node:test';
import assert from 'node:assert/strict';
import {gardenFieldGroups,TUAN_TUONG_GARDEN_ID} from '../src/services/gardenFieldData';
import {PHI_YEN_GARDEN_ID} from '../src/data/phiYenReadings';

test('source history groups four consecutive readings into each tree without dropping flagged readings',()=>{
 for(const [id,count] of [[PHI_YEN_GARDEN_ID,15],[TUAN_TUONG_GARDEN_ID,52]] as const){
  const groups=gardenFieldGroups(id);
  assert.equal(groups.length,count);
  assert.ok(groups.every(g=>g.readings.length===4));
  assert.equal(new Set(groups.flatMap(g=>g.readings.map(r=>r.id))).size,count*4);
  assert.equal(groups[0].label,'Cây 01');
  assert.equal(groups[1].firstRecord,5);
 }
});
test('grouping preserves original values and unknown timestamps, without writing storage',()=>{
 const groups=gardenFieldGroups(TUAN_TUONG_GARDEN_ID);
 assert.equal(groups.flatMap(g=>g.readings).filter(r=>r.ph===9).length,100);
 assert.ok(groups.flatMap(g=>g.readings).every(r=>r.measuredAt===null));
 assert.deepEqual(gardenFieldGroups('other-garden'),[]);
});
