import test from 'node:test';
import assert from 'node:assert/strict';
import { reportCurrentCrs } from '../src/services/reportMeasurements';
test('report derives a single sourced pH reading and preserves saved score',()=>{
 const row={id:'sensor-report-test',treeId:'t1',timestamp:Date.now()-1000,ph:5.86,ec:0.2,moisture:45,temperature:28,simulated:false,crs:77,crsVersion:'legacy'};
 const before=JSON.stringify(row);
 const result=reportCurrentCrs({id:'g1'},row);
 assert.match(result.current,/20,26/);assert.match(result.saved,/77.*legacy/);
 assert.equal(JSON.stringify(row),before);
 assert.match(reportCurrentCrs({id:'g1'},{...row,simulated:undefined}).current,/đủ nguồn/);
});
