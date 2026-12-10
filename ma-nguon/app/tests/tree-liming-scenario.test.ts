import test from 'node:test';
import assert from 'node:assert/strict';
import {canopyRing,exampleTreeSize,treeLimingScenario} from '../src/utils/treeLimingScenario';
import {DEFAULT_GARDEN} from '../src/services/demoDataService';
import {effectiveTreeGarden,treeLimingError} from '../src/services/treeCareContext';
import {readingPhIndex} from '../src/services/phIndex';
import {buildChatContext} from '../src/services/chatContextBuilder';
import type {DetailedMeasurement,TreeLocation} from '../src/services/roomStorageService';

const now=Date.parse('2026-11-22T10:00:00+07:00');
const garden={...DEFAULT_GARDEN,id:'fixture',limingHistory:{status:'never' as const}};
const tree:TreeLocation={id:'a',gardenId:garden.id,name:'Cây 01',spotNumber:1,variety:'Ri6',height:4.3,canopyWidth:3.4,estimatedProfileFields:['height']};
const rows=[1,2,3,4].map(corner=>({id:`sensor-${corner}`,spotId:tree.id,gardenId:garden.id,corner,timestamp:now-corner*1000,
 ph:6.2,ec:.2,moisture:45,temperature:28,simulated:false,deviceId:'test',crs:null}) as DetailedMeasurement);

test('tree sizes and ring geometry use three reproducible groups',()=>{
 const counts=[0,0,0];
 for(let n=1;n<=77;n++){
  const size=exampleTreeSize(n),ring=canopyRing(size.canopyWidth);
  assert.ok(ring);
  const group=ring.ringOuterM===1?0:ring.ringOuterM===1.5?1:2;
  counts[group]++;
  assert.ok(size.height>=[2.6,4,5][group]&&size.height<=[3.4,4.8,5.8][group]);
 }
 assert.ok(counts[0]>=12&&counts[0]<=16);
 assert.ok(counts[1]>=42&&counts[1]<=47);
 assert.ok(counts[2]>=15&&counts[2]<=20);
});

test('pH selects counterfactual scenarios without writing observations or history',()=>{
 const before=JSON.stringify({tree,rows});
 const normal=treeLimingScenario(tree,rows,now)!;
 assert.equal(normal.cornerCount,4);
 assert.equal(normal.comparison.formulaBranch,'ph_and_lime');
 for(const [i,kind] of ['expired','surface','never'].entries()){
  const acid=treeLimingScenario({...tree,spotNumber:i+1},rows.map(r=>({...r,ph:5})),now)!;
  assert.equal(acid.caseId,kind);
  assert.equal(acid.comparison.formulaBranch,'ph_only');
 }
 assert.equal(treeLimingScenario(tree,rows.map(r=>({...r,ph:7})),now)?.caseId,'high-ph');
 assert.equal(treeLimingScenario(tree,[rows[0]],now)?.cornerCount,1);
 assert.equal(JSON.stringify({tree,rows}),before);
 assert.equal(readingPhIndex(effectiveTreeGarden(garden,tree),rows[0],now).analysis?.L,null);
});

test('explicit tree lime is isolated and chat context lists only the selected tree and four corners',()=>{
 const own={...tree,limingHistory:{...canopyRing(tree.canopyWidth)!,scope:'tree_override' as const,status:'applied' as const,appliedOn:'2026-10-01',soilTilled:true}};
 const sibling={...tree,id:'b'};
 assert.equal(treeLimingError({...own.limingHistory,ringOuterM:0.1}), 'Mép ngoài phải xa gốc hơn mép trong.');
 const scoped=effectiveTreeGarden(garden,own);
 assert.notEqual(readingPhIndex(scoped,rows[0],now).analysis?.L,null);
 assert.equal(readingPhIndex(scoped,{...rows[0],timestamp:Date.parse('2026-09-01')},now).analysis?.L,null);
 assert.equal(effectiveTreeGarden(garden,sibling).limingHistory?.status,'never');
 const context=buildChatContext(garden,{trees:[own,sibling],readings:[...rows,{...rows[0],spotId:'b',id:'private-b'}],treeId:tree.id,corner:2,now,runtime:{ownerUid:'fixture'}});
 assert.equal(context.tree?.profile?.limeScope,'tree_override');
 assert.equal(context.tree?.profile?.formulaBranch,'ph_and_lime');
 assert.equal(context.tree?.profile?.cornerReadings.length,4);
 assert.equal(context.tree?.latestMeasurementId,'sensor-2');
 assert.equal(context.tree?.profile?.estimatedFields.includes('height'),true);
 assert.ok(!JSON.stringify(context.tree).includes('private-b'));
});
