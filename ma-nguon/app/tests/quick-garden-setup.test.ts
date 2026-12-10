import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {OnboardingView} from '../src/views/OnboardingView';

test('quick garden setup exposes name and optional basics, keeping detailed forms collapsed and optional',()=>{
 const html=renderToStaticMarkup(React.createElement(OnboardingView,{onComplete:()=>{},onSkipToDemo:()=>{}}));
 assert.match(html,/Chỉ cần tên vườn để bắt đầu/);
 assert.match(html,/Bổ sung sau/);
 assert.equal((html.match(/required=""/g)||[]).length,1);
 const extra=html.match(/<details[^>]*data-setup-extra[^>]*>/)?.[0];
 assert.ok(extra);assert.doesNotMatch(extra,/\sopen(?:=|\s|>)/);
 assert.match(html,/Sa cấu · đất thiên về cát, thịt hay sét/);
});
