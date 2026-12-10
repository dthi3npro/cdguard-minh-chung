import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { IncomingReadingSummary } from '../src/components/IncomingReadingNotice';
import { DEFAULT_GARDEN } from '../src/services/demoDataService';
import { readFileSync } from 'node:fs';
const item={id:'packet',state:'pending' as const,receivedAt:Date.now(),data:{deviceId:'esp32-01',ts:Date.now(),ph:5.86,ec:.216,moisture:42,temp:28}};
test('pending summary shows original values, derived CRS, no invented NPK and an unassigned label',()=>{
 const html=renderToStaticMarkup(<IncomingReadingSummary item={item} garden={DEFAULT_GARDEN}/>);
 assert.match(html,/Chưa lưu vào cây/);assert.match(html,/5,86/);assert.match(html,/20,26/);assert.match(html,/CRS \(Dự đoán độ linh động Cadimi\)/);assert.match(html,/N —/);assert.match(html,/không thay xét nghiệm/);
 const outside=renderToStaticMarkup(<IncomingReadingSummary item={{...item,data:{...item.data,ph:4}}} garden={DEFAULT_GARDEN}/>);
 assert.match(outside,/4,05/);assert.doesNotMatch(outside,/NaN|Infinity/);
});
test('app subscribes for the active device, feeds pending inbox and suppresses prompt during measurement modal',()=>{
 const source=readFileSync('src/App.tsx','utf8');
 assert.match(source,/enqueueIncomingReading\(userProfile.id, state.reading\)/);
 assert.match(source,/<IncomingReadingNotice/);assert.match(source,/suppressed=\{showRealtime \|\| showLiveSurveyModal/);
 assert.match(source,/undefined, currentGarden.deviceId/);
 const ui=readFileSync('src/components/IncomingReadingNotice.tsx','utf8');
 assert.match(ui,/Lưu ngay/);assert.match(ui,/Bỏ số đo/);assert.match(ui,/showModal\(\)/);
 assert.doesNotMatch(ui,/method:\s*['"]DELETE/);
});

test('latest measurement is accessible below the compact header without an automatic modal or overlay',()=>{
 const header=readFileSync('src/App.tsx','utf8'),ui=readFileSync('src/components/IncomingReadingNotice.tsx','utf8');
 assert.match(header,/id="incoming-reading-header"/);
 assert.match(ui,/createPortal/);assert.match(ui,/Số đo gần nhất/);assert.match(ui,/Xem & lưu/);
 assert.doesNotMatch(ui,/fixed z-50 right-3/);assert.match(ui,/setSnoozed\(true\); setTreeId/);
});
