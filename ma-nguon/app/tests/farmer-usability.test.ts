import test from 'node:test';
import assert from 'node:assert/strict';
import {currentGardenCrs,crsContinuousColor} from '../src/services/currentGardenCrs';
import {treePositionLimits} from '../src/services/gardenLayout';
import {readingPhIndex} from '../src/services/phIndex';
import type {DetailedMeasurement} from '../src/services/roomStorageService';
const now=Date.now();const row=(id:string,tree:string,ph:number,time=now-1000)=>({id,gardenId:'g',spotId:tree,ph,timestamp:time,simulated:false,ec:0.2,moisture:45,temperature:28,crs:null}) as DetailedMeasurement;
test('legacy garden allows new rows/cols; explicit grids and zones retain their limits',()=>{
 assert.deepEqual(treePositionLimits({shape:'custom'},undefined),{rows:99,cols:99});
 assert.deepEqual(treePositionLimits({gridRows:2,gridCols:3},undefined),{rows:2,cols:3});
});
test('garden CRS averages latest eligible result per tree, not mean pH or all readings',()=>{
 const rows=[row('sensor-a','a',5.86),row('sensor-old','a',4.6,now-5000),row('sensor-b','b',7.34),row('sensor-c','c',4),{...row('sensor-foreign','a',4.6),gardenId:'other'}, {...row('demo-mock','b',4.6),simulated:true}];
 const before=JSON.stringify(rows);const result=currentGardenCrs('g',['a','b','c'],rows,now);
 const a=readingPhIndex({id:'g'},rows[0],now).analysis!.crsDisplay!,b=readingPhIndex({id:'g'},rows[2],now).analysis!.crsDisplay!;
 assert.equal(result.mean,(a+b)/2);assert.equal(result.count,2);assert.equal(result.total,3);assert.equal(JSON.stringify(rows),before);
 assert.equal(currentGardenCrs('g',['x'],rows,now).mean,null);
});
test('continuous CRS colour changes gradually and preserves green/yellow/orange/red order',()=>{
 assert.equal(crsContinuousColor(0).background,'#16a34a');assert.equal(crsContinuousColor(25).background,'#facc15');assert.equal(crsContinuousColor(50).background,'#fb923c');assert.equal(crsContinuousColor(75).background,'#ef4444');
 assert.notEqual(crsContinuousColor(10).background,crsContinuousColor(11).background);assert.equal(crsContinuousColor(null).background,'#064e3b');
});
