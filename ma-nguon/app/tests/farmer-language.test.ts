import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {CdResearchResultView} from '../src/components/CdResearchPanel';
import {calculateCdResearch} from '../src/utils/cdResearchModel';
import {localCRSAnswer} from '../src/services/crsAssistantReply';

test('result explains Cd and keeps raw calculation in expandable technical details',()=>{
 const result=calculateCdResearch({mode:'measured',phMeasured:5.86,measuredAt:Date.now()-1000,source:'Số đo thiết bị',gardenId:'test',treeId:'tree',measurementId:'reading',soilTexture:'unknown',limeAmount:null,limeUnit:null,confirmedZero:false,sameExperimentalConditions:false},Date.now());
 const html=renderToStaticMarkup(React.createElement(CdResearchResultView,{result}));
 assert.match(html,/phần cadimi dễ hòa tan trong đất/);
 assert.doesNotMatch(html,/Trong miền số hiệu chỉnh|CRS_raw|đường cong 8 mẫu thí nghiệm/);
 assert.match(html,/Không phải số đo Cd trực tiếp/);
});
test('default chemistry explanation uses plain Vietnamese without promising crops are safe',()=>{
 const answer=localCRSAnswer('Vì sao đo pH?',[],'Cây 01','unknown',{status:'unknown'});
 assert.match(answer,/pH cho biết đất chua/);
 assert.doesNotMatch(answer,/otavite|vs Cadimi|khóa độc|ion H|Cd²|CaCO₃ \+/);
 assert.match(answer,/không.*(?:kết luận|chứng minh).*quả/i);
});
