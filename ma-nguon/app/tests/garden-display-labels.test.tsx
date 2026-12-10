import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {localStorageService} from '../src/services/localStorageService';
import {DEFAULT_GARDEN} from '../src/services/demoDataService';
import {TUAN_TUONG_GARDEN} from '../src/services/gardenFieldData';
import {GardenChooser} from '../src/views/GardenChooser';
import {gardenTreeStatus} from '../src/config/gardenTreeVisuals';
import {CRS_RULE_VERSION} from '../src/utils/crsCalculator';
import type {DetailedMeasurement} from '../src/services/roomStorageService';

test('both garden cards shorten the old tourism phrase without modifying saved profiles or other gardens',()=>{
 const data=[{...DEFAULT_GARDEN,name:'Vườn Sầu Riêng khu du lịch sinh thái Phi Yến'},
  {...TUAN_TUONG_GARDEN,name:'Vườn khu du lịch sinh thái Tuấn Tường'},
  {...DEFAULT_GARDEN,id:'another-garden',name:'Vườn khu du lịch sinh thái Khác'}];
 const raw=JSON.stringify(data),store=new Map([['cdguard_gardens',raw]]);
 Object.assign(globalThis,{window:new EventTarget(),localStorage:{getItem:(key:string)=>store.get(key)??null,setItem:(key:string,value:string)=>store.set(key,value),removeItem:(key:string)=>store.delete(key)}});
 const gardens=localStorageService.getGardens();
 assert.equal(gardens[0].name,'Vườn Sầu Riêng Phi Yến');
 assert.equal(gardens[1].name,'Vườn Tuấn Tường');
 assert.equal(gardens[2].name,data[2].name);
 assert.equal(store.get('cdguard_gardens'),raw);
 const html=renderToStaticMarkup(<GardenChooser gardens={gardens.slice(0,2)} onSelect={()=>{}} onCreate={()=>{}} onHelp={()=>{}}/>);
 assert.match(html,/Vườn Sầu Riêng Phi Yến/);assert.match(html,/Vườn Tuấn Tường/);
 assert.doesNotMatch(html,/khu du lịch sinh thái/i);
});
test('low legacy map label is concise while the stored score and model version stay unchanged',()=>{
 const row={id:'fixture',gardenId:'fixture',spotId:'tree',timestamp:1793034000000,ph:6,ec:0.1,moisture:40,temperature:28,crs:10,crsVersion:CRS_RULE_VERSION,simulated:false} as DetailedMeasurement;
 const before=JSON.stringify(row);assert.match(gardenTreeStatus(row).label,/^CRS [\d,]+ · Chỉ số thấp$/u);assert.equal(JSON.stringify(row),before);
});
