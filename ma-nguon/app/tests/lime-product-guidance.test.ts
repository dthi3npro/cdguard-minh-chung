import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {VietnamAddressFields} from '../src/components/VietnamAddressFields';
import {GardenLimingField} from '../src/components/GardenLimingField';
import {LimeProductHints} from '../src/components/LimeProductHints';

test('address form omits catalog technical footer',()=>{
 const html=renderToStaticMarkup(React.createElement(VietnamAddressFields,{value:{province:'',district:''},onChange:()=>{}}));
 assert.doesNotMatch(html,/provinces.open-api|Danh mục 34 tỉnh|tải ngày/);
});
test('local reference is scoped to Lâm Đồng and post-flood conditions, with no dose or automatic selection',()=>{
 const html=renderToStaticMarkup(React.createElement(LimeProductHints,{province:'Tỉnh Lâm Đồng'}));
 assert.match(html,/khi đất đã khô ráo/);assert.match(html,/không áp cho mọi vườn/);
 assert.match(html,/khuyennong.lamdong.gov.vn/);
 assert.doesNotMatch(html,/\d+(?:[.,]\d+)?\s*(?:kg|g)\b/);
});
test('lime choices are sourced references, not an automatic prescription from an address',()=>{
 const raw={status:'applied' as const,product:'Vôi của chủ vườn',amount:2,unit:'kg' as const};
 const before=JSON.stringify(raw);
 const html=renderToStaticMarkup(React.createElement(GardenLimingField,{value:raw,onChange:()=>{},province:'Thành phố Cần Thơ',ward:'Xã Trường Thành'}));
 assert.match(html,/Chọn nhanh loại đã dùng/);assert.match(html,/Vôi nông nghiệp/);assert.match(html,/Dolomite/);
 assert.match(html,/Chưa có khuyến cáo riêng đã kiểm chứng/);
 assert.match(html,/Cần Thơ/);assert.match(html,/wasi.org.vn/);
 assert.match(html,/value="Vôi của chủ vườn"/);assert.equal(JSON.stringify(raw),before);
 assert.doesNotMatch(html,/\d+(?:[.,]\d+)?\s*kg\/(?:gốc|cây).*khuyên/);
});
