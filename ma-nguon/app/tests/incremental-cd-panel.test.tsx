import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {IncrementalLearningPanel} from '../src/components/IncrementalLearningPanel';
import {CdResearchPanel} from '../src/components/CdResearchPanel';
import {IncrementalCdResult} from '../src/components/IncrementalCdResult';
import {DEFAULT_GARDEN} from '../src/services/demoDataService';
test('incremental research UI starts untrained and explains holdout, file storage and no CRS activation',()=>{
 const html=renderToStaticMarkup(<IncrementalLearningPanel gardenId="fixture-garden"/>);
 assert.match(html,/Mô hình thử nghiệm, tính riêng với CRS hiện tại/);
 assert.match(html,/Đã học <strong>0 mẫu/);
 assert.match(html,/Không tự kích hoạt dù sai số giảm/);
 assert.match(html,/chưa nằm trong sao lưu vườn/);
 assert.match(html,/Mở phiên bản đã lưu/);
 assert.match(html,/không gửi lên mạng/);
 assert.match(html,/Kiểm tra &amp; học mẫu mới/);
});
test('normal CRS hides learning, while the research component remains available',()=>{
 const html=renderToStaticMarkup(<CdResearchPanel garden={{...DEFAULT_GARDEN,id:'fixture-direct-crs'}} records={[]}/>);
 assert.doesNotMatch(html,/Mô hình học từ dữ liệu mới/);
 const research=renderToStaticMarkup(<IncrementalCdResult garden={{...DEFAULT_GARDEN,id:'fixture-direct-crs'}}/>);
 assert.match(research,/Mô hình học từ dữ liệu mới/);
 assert.match(research,/Bổ sung mẫu lab &amp; quản lý mô hình/);
});
