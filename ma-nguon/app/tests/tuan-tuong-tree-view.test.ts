import test from 'node:test';import assert from 'node:assert/strict';import React from 'react';import {renderToStaticMarkup} from 'react-dom/server';
import {HomeManagementCards} from '../src/components/HomeManagementCards';import {tuanTuongTreeSummary} from '../src/services/tuanTuongTrees';
import {TuanTuongTreeHistory} from '../src/components/TuanTuongTreeHistory';import {tuanTuongGroupForTree} from '../src/services/tuanTuongTrees';import {TUAN_TUONG_GARDEN_ID} from '../src/services/gardenFieldData';
import {readFileSync} from 'node:fs';
test('per-tree historical view shows only its four source readings without claiming timestamps',()=>{const id='tuan-tuong-source-group-01';const group=tuanTuongGroupForTree(TUAN_TUONG_GARDEN_ID,id)!;const html=renderToStaticMarkup(React.createElement(TuanTuongTreeHistory,{gardenId:TUAN_TUONG_GARDEN_ID,treeId:id}));assert.match(html,/4 số đo gốc/);for(const row of group.readings)assert.ok(html.includes(row.id));assert.match(html,/chưa xác nhận ngày giờ/i);assert.match(html,/EC chưa rõ đơn vị/i);const other=tuanTuongGroupForTree(TUAN_TUONG_GARDEN_ID,'tuan-tuong-source-group-02')!;assert.ok(other.readings.every(row=>!html.includes(row.id)));assert.equal(renderToStaticMarkup(React.createElement(TuanTuongTreeHistory,{gardenId:'elsewhere',treeId:id})), '');});

test('tree summary identifies provisional mean and does not assign an EC unit',()=>{const summary=tuanTuongTreeSummary(TUAN_TUONG_GARDEN_ID,'tuan-tuong-source-group-01')!;assert.equal(summary.ec,null);const html=renderToStaticMarkup(React.createElement(HomeManagementCards,{compact:true,sourceHistory:summary,onCRS:()=>{},onCare:()=>{}}));assert.match(html,/CRS tạm tính/);assert.match(html,/Số đo gốc/);assert.match(html,/1\/4/);});

test('Home keeps historical garden CRS separate and counts only calculated scores',()=>{const code=readFileSync('src/views/TodayDssView.tsx','utf8');assert.match(code,/gardenFieldCrsSummary\(garden.id\)/);assert.match(code,/crsCount:crs.count/);assert.match(code,/historical:true/);const summary=tuanTuongTreeSummary(TUAN_TUONG_GARDEN_ID,'tuan-tuong-source-group-01')!;assert.equal(summary.count,1);assert.ok(summary.crs!==null);});


test('đồng bộ CRS từng cây với tổng quan từ 4 mẫu gốc, không lấy CRS của pH trung bình',async()=>{
 const {gardenFieldCrsSummary,gardenFieldGroups,fieldPointCrs}=await import('../src/services/gardenFieldData');
 const groups=gardenFieldGroups(TUAN_TUONG_GARDEN_ID),before=JSON.stringify(groups),overview=gardenFieldCrsSummary(TUAN_TUONG_GARDEN_ID);
 for(let i=0;i<52;i++){
  const treeId=`tuan-tuong-source-group-${String(i+1).padStart(2,'0')}`,summary=tuanTuongTreeSummary(TUAN_TUONG_GARDEN_ID,treeId)!;
  const values=groups[i].readings.flatMap(r=>{const score=fieldPointCrs(r);return score===null?[]:[score];});
  assert.equal(summary.count,values.length);assert.equal(summary.crs,overview.trees[i].mean);
  assert.equal(summary.crs,values.length?values.reduce((a,b)=>a+b,0)/values.length:null);
  const html=renderToStaticMarkup(React.createElement(TuanTuongTreeHistory,{gardenId:TUAN_TUONG_GARDEN_ID,treeId}));
  assert.match(html,/Dự đoán độ linh động Cadimi/);
  if(summary.crs!==null)assert.ok(html.includes(summary.crs.toLocaleString('vi-VN',{maximumFractionDigits:2})));
 }
 assert.equal(JSON.stringify(groups),before);
});
