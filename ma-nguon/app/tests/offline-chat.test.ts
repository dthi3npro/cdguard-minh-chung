import assert from 'node:assert/strict';
import { BASIC_FAQ_PAIRS } from '../src/data/basicFaq';
import { offlineChatMessage, MANDATORY_DISCLAIMER } from '../src/services/aiService';
import { DEFAULT_GARDEN } from '../src/services/demoDataService';

globalThis.fetch = async () => { throw new Error('Offline chat must not use the network'); };
Object.assign(globalThis, { localStorage: { getItem: () => null } });
assert.equal(BASIC_FAQ_PAIRS.length, 100);
for (const pair of BASIC_FAQ_PAIRS) {
  const answer = offlineChatMessage(pair.question, DEFAULT_GARDEN);
  assert.ok(answer.length > MANDATORY_DISCLAIMER.length, pair.question);
  assert.ok(answer.includes(MANDATORY_DISCLAIMER), pair.question);
  assert.ok(!/\b(?:NaN|undefined)\b/.test(answer), pair.question);
}
const emptyAnswer = offlineChatMessage('Tình trạng vườn hôm nay thế nào?', { ...DEFAULT_GARDEN, id: 'unit-empty-garden', hasVerifiedReading: false });
assert.ok(emptyAnswer.includes('Chưa có mẫu hợp lệ'), 'Missing measurements must remain explicit in the current reply wording');
assert.ok(!/NaN|undefined/.test(emptyAnswer));
console.log('PASS: 100 offline questions return bounded, source-aware guidance without API/network.');
