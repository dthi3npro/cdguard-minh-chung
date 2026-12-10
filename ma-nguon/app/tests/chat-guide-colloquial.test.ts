import test from 'node:test';import assert from 'node:assert/strict';
import {chatGuideTopic} from '../src/tutorial/chatGuide';
test('colloquial measurement help includes sao de do v',()=>{for(const q of ['sao để đo v','sao de do v','sao để đo vậy','chỉ mình đo với'])assert.equal(chatGuideTopic(q),'measure',q);for(const q of ['tại sao đo pH cao','sao đo pH được 8','CRS là gì'])assert.equal(chatGuideTopic(q),null,q);});
