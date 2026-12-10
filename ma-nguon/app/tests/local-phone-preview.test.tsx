import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {shouldShowLocalPhonePreview,LocalPhonePreview} from '../src/components/LocalPhonePreview';
import {screenshotSize} from '../src/services/appScreenshot';
test('Samsung preview wraps wide top-level CDGuard pages and leaves narrow, native and embedded views full-screen',()=>{
 assert.equal(shouldShowLocalPhonePreview('127.0.0.1',false,false,1024),true);
 assert.equal(shouldShowLocalPhonePreview('localhost',false,false,480),true);
 assert.equal(shouldShowLocalPhonePreview('localhost',false,false,390),false);
 assert.equal(shouldShowLocalPhonePreview('localhost',true,false,1024),false);
 assert.equal(shouldShowLocalPhonePreview('localhost',false,false,1024,true),false);
 assert.equal(shouldShowLocalPhonePreview('cdguard-vuon.thenpc47.chatgpt.site',false,false,1280,true),false);
 assert.equal(shouldShowLocalPhonePreview('cdguard-vuon.thenpc47.chatgpt.site',false,false,1024),true);
 assert.equal(shouldShowLocalPhonePreview('cdguard-vuon.thenpc47.chatgpt.site',false,false,390),false);
 assert.equal(shouldShowLocalPhonePreview('cdguard-vuon.elatedeel35.chatgpt.site',false,false,1024),true);
 assert.equal(shouldShowLocalPhonePreview('cdguard-vuon.elatedeel35.chatgpt.site',false,false,390),false);
 assert.equal(shouldShowLocalPhonePreview('cdguard-vuon.thenpc47.chatgpt.site',false,true,1024),false);
 assert.equal(shouldShowLocalPhonePreview('cdguard-vuon.thenpc47.chatgpt.site',true,false,1024),false);
 assert.equal(shouldShowLocalPhonePreview('127.0.0.1',false,true,1024),false);
});
test('export geometry includes thin bezels only when requested and preserves portrait screen dimensions',()=>{
 assert.deepEqual(screenshotSize(false),{width:390,height:800});
 assert.deepEqual(screenshotSize(true),{width:406,height:860});
});
test('preview exposes a separate app screenshot action and a same-origin mobile viewport preserving the garden URL',()=>{
 const html=renderToStaticMarkup(<LocalPhonePreview appUrl="http://127.0.0.1:4198/?garden=fixture&amp;tree=t1"/>);
 assert.match(html,/Chụp màn hình app/);assert.match(html,/Kèm khung Samsung/);
 assert.match(html,/Sao chép ảnh/);
 assert.match(html,/title="CDGuard trên điện thoại"/);
 assert.match(html,/garden=fixture/);assert.match(html,/width="390"/);assert.match(html,/height="800"/);
});
test('Android view keeps the same app viewport and deep link without the capture toolbar',()=>{
 const html=renderToStaticMarkup(<LocalPhonePreview appUrl="http://127.0.0.1:4202/?garden=fixture&tree=t1&workspace=solutions" showCaptureTools={false}/>);
 assert.match(html,/title="CDGuard trên điện thoại".*garden=fixture&amp;tree=t1&amp;workspace=solutions.*width="390" height="800"/);
 assert.doesNotMatch(html,/cdg-preview-toolbar|cdg-preview-notice/);
});
