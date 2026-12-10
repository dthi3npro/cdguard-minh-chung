import test from 'node:test';
import assert from 'node:assert/strict';
import {learningIntentReply} from '../src/services/learningIntent';
import {sendGardenCRSMessage,sendGardenCareMessage,sendTreeCRSMessage,sendTreeCareMessage} from '../src/services/aiService';
import {DEFAULT_GARDEN} from '../src/services/demoDataService';
import {calibrationFit} from '../src/utils/cdResearchModel';
for (const q of ['app có tự học không','AI có học từ dữ liệu của tôi không','mô hình có được huấn luyện thêm không']) test(q,()=>{
 const reply=learningIntentReply(q);
 assert.ok(reply);assert.match(reply,/chưa/i);assert.match(reply,/chưa kiểm định độc lập/i);assert.match(reply,/số đo cảm biến không tự/i);
});
test('model accuracy reports in-sample MAE from the actual calibration',()=>{
 const reply=learningIntentReply('dự đoán có chính xác không');
 assert.ok(reply);assert.match(reply,/chưa kiểm định độc lập/i);
 assert.ok(reply.includes(calibrationFit().mae.toLocaleString('vi-VN',{minimumFractionDigits:3,maximumFractionDigits:3})));
 assert.match(reply,/không thay xét nghiệm/i);
});
for(const q of ['Máy đo pH có chính xác không?','Độ chính xác của thiết bị là bao nhiêu?','Tôi muốn học thêm cách bón phân','Làm sao huấn luyện con em dùng app?']) test(`không chặn: ${q}`,()=>assert.equal(learningIntentReply(q),null));
test('all four assistant scopes answer learning questions locally without a network call',async()=>{
 const q='AI có học từ dữ liệu của tôi không';
 const calls=[sendGardenCRSMessage(q,[],DEFAULT_GARDEN),sendGardenCareMessage(q,[],DEFAULT_GARDEN),sendTreeCRSMessage(q,[],DEFAULT_GARDEN,'fixture'),sendTreeCareMessage(q,[],DEFAULT_GARDEN,'fixture')];
 for(const answer of await Promise.all(calls))assert.match(answer,/Số đo cảm biến không tự thay đổi công thức/);
});
