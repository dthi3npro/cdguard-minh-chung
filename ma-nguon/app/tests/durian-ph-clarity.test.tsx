import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {durianPhCare,carePhReply} from '../src/services/durianPhCare';
import {DurianPhSummary} from '../src/components/DurianPhSummary';
import {PhCareChecklist} from '../src/components/PhCareChecklist';
import {DEFAULT_GARDEN} from '../src/services/demoDataService';
import type {DetailedMeasurement} from '../src/services/roomStorageService';
import {calculateCdResearch,type CdResearchInput} from '../src/utils/cdResearchModel';
import {CdResearchResultView} from '../src/components/CdResearchPanel';
import {localCRSAnswer} from '../src/services/crsAssistantReply';

test('durian pH reuses the sourced target with both boundaries included',()=>{
 for(const ph of [5.5,6,6.5])assert.equal(durianPhCare(ph)?.state,'within');
 assert.equal(durianPhCare(5.49)?.state,'below');assert.equal(durianPhCare(6.51)?.state,'above');
 const care=durianPhCare(7.53)!;assert.ok(care.target.sources.length);assert.match(care.actions.join(' '),/Không bón thêm vôi/);
 for(const ph of [null,undefined,NaN,-0.1,14.1])assert.equal(durianPhCare(ph),null);
 assert.equal(durianPhCare(0)?.ph,0);assert.equal(durianPhCare(2.9)?.state,'below');assert.equal(durianPhCare(9.1)?.state,'above');
 assert.equal(durianPhCare(7.53,'cà phê'),null);
});
test('pH guidance remains independent from CRS and never prescribes a dose or recheck interval',()=>{
 const care=durianPhCare(7.53)!;assert.match(care.reason,/cao hơn/i);assert.doesNotMatch(care.actions.join(' '),/\d+\s*(kg|g|ngày)/);
 assert.match(care.recheck,/chưa tự đặt số ngày/);
 const reply=carePhReply('pH cao có bón vôi không?','Cây 1',7.53)!;
 assert.match(reply,/Không bón thêm vôi/);assert.match(reply,/tham khảo, nên hỏi cán bộ khuyến nông/);
 assert.equal(carePhReply('Giải thích CRS','Cây 1',7.53),null);assert.equal(carePhReply('pH thế nào','Cây 1',undefined),null);
 assert.equal(carePhReply('pH cho cây cà phê thế nào?','Cây 1',7.53),null);
 const result=calculateCdResearch({mode:'measured',phMeasured:7.53,measuredAt:1000,source:'Fixture đã xác nhận',gardenId:'fixture',treeId:'t1',measurementId:'r1',soilTexture:'unknown',limeAmount:null,limeUnit:null,confirmedZero:false,sameExperimentalConditions:false},2000);
 const crsReply=localCRSAnswer('Tại sao CRS thấp? ',[],'Cây 1','unknown',{status:'never'},false,[{id:'r1',measuredAt:1000,ph:7.53}],result);
 assert.match(crsReply,/không bón thêm vôi/);assert.match(crsReply,/CRS thấp không đồng nghĩa/);
});
test('mobile pH visual exposes its measured value and target without an unsafe Cd claim',()=>{
 const html=renderToStaticMarkup(<DurianPhSummary ph={7.53} details/>);
 assert.match(html,/aria-valuemin="3"/);assert.match(html,/aria-valuemax="9"/);assert.match(html,/aria-valuenow="7.53"/);
 assert.match(html,/5,5–6,5/);assert.match(html,/Không bón thêm vôi/);assert.match(html,/độc lập với CRS/);
});
test('checklist is bound to the actual garden/reading and cannot record field completion for research data',()=>{
 const garden={...DEFAULT_GARDEN,id:'fixture-ph'};
 const row={id:'reading-one',gardenId:garden.id,spotId:'tree-one',ph:7.53,timestamp:1000,researchSource:{datasetId:'research'}} as DetailedMeasurement;
 const html=renderToStaticMarkup(<PhCareChecklist garden={garden} reading={row}/>);
 assert.match(html,/Checklist pH của cây/);assert.match(html,/disabled=""/);assert.match(html,/không ghi việc đã làm ngoài vườn/);
 assert.equal(renderToStaticMarkup(<PhCareChecklist garden={garden} reading={{...row,gardenId:'other'}}/>),'');
});
test('result view distinguishes display/raw values and preserves archived model values',()=>{
 const input:CdResearchInput={mode:'measured',phMeasured:7.53,measuredAt:1000,source:'Fixture',gardenId:'fixture',treeId:'t1',measurementId:'r1',soilTexture:'unknown',limeAmount:null,limeUnit:null,confirmedZero:false,sameExperimentalConditions:false};
 const result=calculateCdResearch(input,2000),before=JSON.stringify(result);
 const html=renderToStaticMarkup(<CdResearchResultView result={result}/>);
 assert.match(html,/pH phù hợp với cây/);assert.match(html,/Điểm tính trước khi giới hạn thang/);assert.match(html,/Không bón thêm vôi/);
 assert.match(html,/µg\/kg/);assert.equal(JSON.stringify(result),before);
});
