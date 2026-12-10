import test from 'node:test';
import assert from 'node:assert/strict';
import { localCRSAnswer, CRS_ASSISTANT_DISCLAIMER } from '../src/services/crsAssistantReply';

test('chemistry explanations discuss mobile Cd and root uptake without asserting fruit contamination',()=>{
  const answer=localCRSAnswer('Cơ chế khi đất chua là gì?',[],'Vườn kiểm thử','unknown',{status:'unknown'});
  assert.doesNotMatch(answer,/ngấm vào trái|sầu riêng tăng vọt|trái sạch an toàn/i);
  assert.match(answer,/cadimi có thể dễ hòa tan/);
  assert.match(answer,/rễ.*hấp thu/);
  assert.ok(answer.endsWith(CRS_ASSISTANT_DISCLAIMER));
});
