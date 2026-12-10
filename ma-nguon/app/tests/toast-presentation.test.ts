import test from 'node:test';
import assert from 'node:assert/strict';
import {loginToastMessage,TOAST_DURATION_MS} from '../src/services/toastPresentation';
test('guest and login notices are distinct and timed',()=>{
 assert.match(loginToastMessage('demo'),/chế độ khách/i);
 assert.match(loginToastMessage('google'),/đăng nhập/i);
 assert.equal(TOAST_DURATION_MS,3000);
});
