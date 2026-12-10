import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {OnboardingView} from '../src/views/OnboardingView';

test('soil and liming stay visible while address remains optional',()=>{
 const html=renderToStaticMarkup(React.createElement(OnboardingView,{onComplete:()=>{},onSkipToDemo:()=>{}}));
 const main=html.slice(0,html.indexOf('data-setup-extra'));
 assert.doesNotMatch(main,/aria-label="Tỉnh \/ Thành phố"/);
 assert.match(html,/aria-label="Tỉnh \/ Thành phố"/);
 assert.equal((html.match(/\brequired=""/g)??[]).length,1);
 assert.match(main,/Cách xác định sa cấu/);
 assert.match(main,/Lịch sử bón vôi/);
 assert.match(main,/Chưa có thông tin/);
 assert.match(main,/Đã bón vôi/);
 assert.match(main,/vôi có thể cập nhật/);
 assert.doesNotMatch(main,/Phần trăm sét từ phòng lab/);
});
