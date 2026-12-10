import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {GardenChooser} from '../src/views/GardenChooser';
import {TUAN_TUONG_GARDEN} from '../src/services/gardenFieldData';
import {DEFAULT_GARDEN} from '../src/services/demoDataService';
import {roomStorageService} from '../src/services/roomStorageService';
import {seedLocalFirebaseTrees} from '../src/services/localFirebaseTreeImport';

test('Tuấn Tường chooser shows 52 trees and 208 readings without inventing area, ages or height',()=>{
 Object.assign(globalThis,{localStorage:{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},window:new EventTarget()});
 const before=JSON.stringify(TUAN_TUONG_GARDEN),noop=()=>{};
 const html=renderToStaticMarkup(React.createElement(GardenChooser,{gardens:[TUAN_TUONG_GARDEN],onSelect:noop,onCreate:noop,onHelp:noop}));
 assert.match(html,/52 cây/);assert.match(html,/208 số đo/);
 assert.doesNotMatch(html,/Lịch sử gốc nhóm|bản ghi nguồn/);
 assert.match(html,/12.133 m² \(ước tính\)/);assert.doesNotMatch(html,/Ước theo 3.500|chưa đo diện tích thực tế/);
 assert.equal(JSON.stringify(TUAN_TUONG_GARDEN),before);
});

test('chooser counts the loaded 20/11 records for all three gardens and labels estimated area',()=>{
 const storage=new Map<string,string>(),noop=()=>{};
 Object.assign(globalThis,{localStorage:{getItem:(key:string)=>storage.get(key)??null,setItem:(key:string,value:string)=>storage.set(key,value),removeItem:(key:string)=>storage.delete(key)},window:new EventTarget()});
 const nguyenKhoi={...TUAN_TUONG_GARDEN,id:'nguyen-khoi-2026-11-20',name:'Vườn Nguyên Khôi'};
 const gardens=[TUAN_TUONG_GARDEN,DEFAULT_GARDEN,nguyenKhoi];
 gardens.forEach((garden,group)=>seedLocalFirebaseTrees(garden.id,group));
 const html=renderToStaticMarkup(React.createElement(GardenChooser,{gardens,onSelect:noop,onCreate:noop,onHelp:noop}));
 assert.match(html,/12\.133 m² \(ước tính\) · 52 cây.*229 số đo · 4–8 số đo/);
 assert.match(html,/3\.500 m² · 15 cây.*252 số đo · 16–20 số đo/);
 assert.match(html,/17\.967 m² \(ước tính\) · 77 cây.*308 số đo · 4 số đo \/ cây/);
 assert.doesNotMatch(html,/Diện tích chưa nhập/);
 const original=roomStorageService.getRawMeasurements(nguyenKhoi.id)[0];
 roomStorageService.saveMeasurements([...roomStorageService.getStoredMeasurements(),{...original,id:'new-measurement',dayStr:'2026-11-22'}]);
 const updated=renderToStaticMarkup(React.createElement(GardenChooser,{gardens:[nguyenKhoi],onSelect:noop,onCreate:noop,onHelp:noop}));
 assert.match(updated,/309 số đo · 4–5 số đo \/ cây/);
 assert.match(updated,/308 số đo ngày 20\/11\/2026/);
});
