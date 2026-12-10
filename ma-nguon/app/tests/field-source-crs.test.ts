import test from 'node:test';
import assert from 'node:assert/strict';
import {gardenFieldGroups,gardenFieldCrsSummary,fieldPointCrs,tuanTuongProvisionalCrs,TUAN_TUONG_GARDEN_ID} from '../src/services/gardenFieldData';
import {crsFromPH} from '../src/utils/cdResearchModel';

test('historical field CRS uses source pH per point, then equal weight per eligible tree, never eight B samples',()=>{
 const groups=gardenFieldGroups(TUAN_TUONG_GARDEN_ID),before=JSON.stringify(groups);
 const stats=gardenFieldCrsSummary(TUAN_TUONG_GARDEN_ID);
 assert.equal(stats.total,52);assert.ok(stats.count>0);assert.ok(stats.mean!==null);
 const expected=groups.flatMap(g=>{
  const scores=g.readings.flatMap(r=>{const n=fieldPointCrs(r);return n===null?[]:[n];});
  return scores.length?[scores.reduce((a,b)=>a+b,0)/scores.length]:[];
 });
 assert.equal(stats.count,expected.length);
 assert.ok(Math.abs(stats.mean!-expected.reduce((a,b)=>a+b,0)/expected.length)<1e-10);
 assert.equal(JSON.stringify(groups),before);
 assert.equal(gardenFieldCrsSummary('new-garden').mean,null);
});
test('flagged Tuấn Tường readings are provisional; sensor endpoints and undefined pH remain excluded',()=>{
 const rows=gardenFieldGroups(TUAN_TUONG_GARDEN_ID)[0].readings;
 assert.equal(tuanTuongProvisionalCrs(rows[0]),null);
 assert.equal(tuanTuongProvisionalCrs(rows[1]),crsFromPH(rows[1].ph));
 assert.equal(tuanTuongProvisionalCrs({...rows[1],ph:9}),null);
});
