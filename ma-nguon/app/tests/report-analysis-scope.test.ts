import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeReportMeasurements } from '../src/services/reportMeasurements';
import { readingPhIndex } from '../src/services/phIndex';
import { PHI_YEN_FIELD_READINGS, PHI_YEN_GARDEN_ID, phiYenReview } from '../src/data/phiYenReadings';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PhIndexPanel } from '../src/components/PhIndexPanel';

const now = 1_800_000_000_000;
const garden = {id:'report-garden'};
const recorded = {id:'field-1',spotId:'tree-1',timestamp:now-5000,ph:5.4,ec:.118,moisture:45,temperature:28,recordedInField:true,crs:77,crsVersion:'legacy'};

test('report CRS comes from the same source group as the 50 analyzed field samples, not newer unknown records',()=>{
 const rows=[...Array.from({length:50},(_,i)=>({...recorded,id:`field-${i}`,timestamp:recorded.timestamp-i})),
  ...Array.from({length:240},(_,i)=>({...recorded,id:`unknown-${i}`,timestamp:now-100-i,recordedInField:false,crs:null}))];
 const before=JSON.stringify(rows);
 const {analysis,reading}=analyzeReportMeasurements(garden,rows,{sampleLimit:240},now);
 assert.equal(analysis.sampleCount,50);
 assert.equal(reading?.id,analysis.latestRecordId);
 assert.equal(reading?.id,'field-0');
 assert.equal(reading?.spotId,'tree-1');
 const model=readingPhIndex(garden,reading,now).analysis;
 assert.ok(model?.crsRaw!=null);
 assert.equal(analysis.phIndex?.analysis?.crsRaw,model.crsRaw);
 assert.equal(reading?.crs,77);
 assert.equal(JSON.stringify(rows),before);
});

test('report does not invent provenance, dates or CRS when all selected records lack them',()=>{
 const unknown=analyzeReportMeasurements(garden,[{...recorded,recordedInField:false}],{},now);
 assert.equal(readingPhIndex(garden,unknown.reading,now).analysis,undefined);
 const invalid=analyzeReportMeasurements(garden,[{...recorded,timestamp:0}],{},now);
 assert.equal(invalid.reading,undefined);
 assert.equal(invalid.analysis.hasData,false);
});

test('Phi Yến report renders current CRS from the 50 eligible source readings without changing their saved scores',()=>{
 const sourceGarden={id:PHI_YEN_GARDEN_ID};
 const before=JSON.stringify(PHI_YEN_FIELD_READINGS);
 const rows=PHI_YEN_FIELD_READINGS.filter(row=>!phiYenReview({...row,gardenId:sourceGarden.id}).excluded)
  .map(row=>({...row,spotId:row.treeId,recordedInField:true}));
 const {analysis,reading}=analyzeReportMeasurements(sourceGarden,rows,{sampleLimit:240},now);
 assert.equal(analysis.sampleCount,50);
 assert.ok(analysis.phIndex?.analysis?.crsRaw!=null);
 const html=renderToStaticMarkup(React.createElement(PhIndexPanel,{garden:sourceGarden,reading,compact:true}));
 assert.match(html,/CRS tính hiện tại:/);
 assert.doesNotMatch(html,/Chưa có số liệu đủ thông tin/);
 assert.equal(reading?.ph,analysis.current?.ph);
 assert.equal(JSON.stringify(PHI_YEN_FIELD_READINGS),before);
});
