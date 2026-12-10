import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {readFileSync} from 'node:fs';
import {BottomNav} from '../src/components/BottomNav';
import {Header} from '../src/components/Header';
import {DEFAULT_GARDEN} from '../src/services/demoDataService';
import {homeDssSnapshot} from '../src/views/TodayDssView';
import {normalizeMeasurementMetadata} from '../src/utils/crsCalculator';
Object.assign(globalThis,{React});
test('main navigation has the five familiar destinations',()=>{
 const visited:string[]=[];
 const html=renderToStaticMarkup(<BottomNav activeTab="overview" onTabChange={tab=>visited.push(tab)}/>);
 assert.equal((html.match(/data-guide="nav-/g)||[]).length,5);
 for(const label of ['Hôm nay','Vườn','Theo dõi vườn','Trợ lý','Tiện ích'])assert.ok(html.includes(label),label);
 const more=renderToStaticMarkup(<BottomNav activeTab="trends" onTabChange={()=>{}}/>);
 assert.match(more,/data-guide="nav-trends" aria-current="page"/);
});
test('header uses one compact row with real garden selector and simulator',()=>{
 const html=renderToStaticMarkup(<Header currentGarden={DEFAULT_GARDEN} userProfile={null} onLogout={()=>{}} onResetApp={()=>{}} onChooseGarden={()=>{}} onSimulator={()=>{}}/>);
 assert.match(html,/Chọn vườn/);assert.match(html,/Simulator/);
 assert.doesNotMatch(html,/Đã nhận số đo mới|Chưa nhận số đo mới|Đồng bằng sông Cửu Long/);
});
test('main shell opens Home without automatic tutorial or hidden DSS route',()=>{
 const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
 const main=readFileSync(new URL('../src/main.tsx',import.meta.url),'utf8');
 assert.doesNotMatch(app,/cdg-guide-float|showFloatingGuideButton/);
 assert.doesNotMatch(main,/rules-demo|DurianRuleSimulator/);
 assert.match(app,/\[showGardenChooser, setShowGardenChooser\] = useState\(false\)/);
 assert.match(app,/cdg-assistant-chooser/);
 assert.match(app,/<DssSheet title="Chọn vườn"/);
 assert.match(app,/if \(tutorialReplay\)/);
});
test('Home preserves missing channels, latest per tree, scope and quality without mixing mock data',()=>{
 const garden={...DEFAULT_GARDEN,id:'home-real',hasVerifiedReading:false};
 const row={id:'field-home',gardenId:garden.id,spotId:'T1',ph:6.5,ec:.75,moisture:41,timestamp:Date.now(),recordedInField:true,simulated:false};
 const data=homeDssSnapshot(garden,[row,{...row,id:'foreign',gardenId:'other',ph:4.5},{...row,id:'test-only',isTestData:true,ph:4.6,timestamp:row.timestamp+10}],['T1']);
 assert.equal(data.ph,6.5);assert.equal(data.ec,.75);assert.equal(data.moisture,41);assert.equal(data.vwc,null);assert.equal(data.ecVerified,false);assert.ok(data.crs!==null);
 const manual=homeDssSnapshot(garden,[{...row,id:'manual-real',ec:null,moisture:null}],['T1']);
 assert.equal(manual.hasData,true);assert.equal(manual.ph,6.5);assert.equal(manual.ec,null);assert.equal(manual.moisture,null);assert.ok(manual.crs!==null);
 const suspect=homeDssSnapshot(garden,[row,{...row,id:'latest-bad',ph:9,timestamp:row.timestamp+1}],['T1']);
 assert.equal(suspect.hasData,true);assert.equal(suspect.crs,null);assert.equal(suspect.ph,null);
 const verified=homeDssSnapshot({...garden,careProfile:{ecChannelVerified:true,ecVerificationReference:'lab-reference'}},[{...row,ecMethod:'bulk_probe',moistureMethod:'volumetric'}],['T1']);
 assert.equal(verified.ecVerified,true);assert.equal(verified.vwc,41);
 assert.equal(homeDssSnapshot({...garden,id:'demo-vuon-c',hasVerifiedReading:true},[],[]).hasData,false);
 assert.deepEqual(normalizeMeasurementMetadata({isTestData:true,moistureMethod:'volumetric'}),{isTestData:true,moistureMethod:'volumetric'});
});
