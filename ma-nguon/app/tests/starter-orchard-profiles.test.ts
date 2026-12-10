import test from 'node:test';
import assert from 'node:assert/strict';
import {completeStarterGarden,completeStarterTree} from '../src/data/starterOrchardProfiles';
import {DEFAULT_GARDEN} from '../src/services/demoDataService';
import {NGUYEN_KHOI_ID,TUAN_TUONG_GARDEN} from '../src/services/gardenFieldData';
import {evaluateGardenLimeCrsPersistence} from '../src/services/gardenLiming';
import {placeUnlocatedTrees} from '../src/services/gardenLayout';

test('three supplied orchard profiles and 144 trees fill gaps without claiming measured dimensions',()=>{
 const gardens=[DEFAULT_GARDEN,TUAN_TUONG_GARDEN,{...TUAN_TUONG_GARDEN,id:NGUYEN_KHOI_ID}];
 const counts=[15,52,77],now=Date.parse('2026-11-22T05:00:00Z');
 for(const [i,original] of gardens.entries()){
  const garden=completeStarterGarden({...original,limingHistory:{status:'unknown'}});
  assert.equal(garden.area,[3.5,12.133,17.967][i]);
  assert.equal(garden.limingHistory?.mixDepthM,[0.12,0.15,0.12][i]);
  assert.equal(garden.soilTexture,i===0?'clay_loam':'silty_clay');
  assert.equal(evaluateGardenLimeCrsPersistence(garden.limingHistory,now).formulaBranch,'ph_and_lime');
  assert.equal(completeStarterGarden(garden),garden);
  const trees=Array.from({length:counts[i]},(_,n)=>completeStarterTree({
   gardenId:garden.id,id:`tree-${n}`,name:`Cây ${n+1}`,spotNumber:n+1,variety:'',height:0,
  }));
  const placed=placeUnlocatedTrees(garden,trees);
  assert.equal(new Set(placed.map(t=>`${t.row}:${t.col}`)).size,counts[i]);
  assert.ok(placed.every(t=>t.stage===garden.careProfile?.stage&&t.estimatedProfileFields?.includes('height')));
 }
 const known={...DEFAULT_GARDEN,area:4,limingHistory:{status:'never' as const},soilTexture:'silt_loam' as const};
 const merged=completeStarterGarden(known);
 assert.equal(merged.area,4);
 assert.equal(merged.soilTexture,'silt_loam');
 assert.equal(merged.limingHistory?.status,'never');
 const manual={id:'manual',gardenId:known.id,name:'Cây 01',spotNumber:1,variety:'Monthong',height:6,canopyWidth:5,row:4,col:2,stage:'ra_dot' as const};
 assert.equal(completeStarterTree(manual),manual);
});
