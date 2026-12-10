import test,{beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {TodayTab} from '../src/views/TodayTab';
import {GardenChooser} from '../src/views/GardenChooser';
import {CdResearchCharts} from '../src/components/CdResearchPanel';
import {readGardenAssistantContext} from '../src/services/gardenAssistantContext';
import {DEFAULT_GARDEN} from '../src/services/demoDataService';
import {TUAN_TUONG_GARDEN} from '../src/services/gardenStudy';
const noop=()=>{};
beforeEach(()=>{const store=new Map<string,string>();Object.assign(globalThis,{localStorage:{getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>store.set(k,v),removeItem:(k:string)=>store.delete(k)},window:new EventTarget()});});
test('Today cannot display an eight-training-sample CRS or training pH as a garden measurement',()=>{
 for(const garden of [DEFAULT_GARDEN,TUAN_TUONG_GARDEN]){
  const html=renderToStaticMarkup(React.createElement(TodayTab,{garden,onOpenGarden:noop,onMeasure:noop,onPhoto:noop,onAssistant:noop,onOpenCRS:noop,onOpenCare:noop}));
  assert.doesNotMatch(html,/CRS TB thí nghiệm|pH TB thí nghiệm|8 mẫu thí nghiệm|8 mẫu</);
 }
});
test('garden selection and normal charts do not expose model training records',()=>{
 const html=renderToStaticMarkup(React.createElement(GardenChooser,{gardens:[DEFAULT_GARDEN,TUAN_TUONG_GARDEN],onSelect:noop,onCreate:noop,onHelp:noop}));assert.doesNotMatch(html,/8 mẫu|lượt A|lượt B|thí nghiệm/);
 const charts=renderToStaticMarkup(React.createElement(CdResearchCharts));assert.doesNotMatch(charts,/Đối chiếu 8 nhóm|Cd xét nghiệm · 8 nhóm/);
});
test('garden assistant has no sample-assignment or training-average context',()=>{
 const context=readGardenAssistantContext(DEFAULT_GARDEN,'crs');assert.ok(!('study' in context));assert.doesNotMatch(JSON.stringify(context),/experimentSummary|assignmentSource|8 mẫu thí nghiệm/);
});
