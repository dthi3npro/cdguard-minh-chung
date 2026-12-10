import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { IS_DEMO_MODE } from '../src/services/demoMode';
import { resolveAppProfile } from '../src/services/demoMode';
import { spawnSync } from 'node:child_process';
import { roomStorageService } from '../src/services/roomStorageService';
import { DEFAULT_GARDEN, generateDailyDetailedSpotData } from '../src/services/demoDataService';
import { Header } from '../src/components/Header';

test('missing configuration defaults to hardware and synthetic timeline cannot write to a real garden', () => {
  assert.equal(IS_DEMO_MODE, false);
  const storage = new Map<string, string>();
  Object.assign(globalThis, { window: new EventTarget(), localStorage: { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) } });
  roomStorageService.saveTreeLocations([{ id: 'real-tree', gardenId: 'real-garden', spotNumber: 1, name: 'Cây thật', variety: '' }]);
  roomStorageService.seedRecentDemoTimeline('real-garden');
  assert.equal(storage.has('room_measurements'), false);
  assert.deepEqual(generateDailyDetailedSpotData({ ...DEFAULT_GARDEN, id: 'real-garden' }), []);
});

test('only an explicit, non-conflicting demo configuration enables simulation', () => {
  for (const env of [{}, { VITE_APP_PROFILE: 'hardware' }, { VITE_DEMO_MODE: 'false' }, { VITE_APP_PROFILE: 'demo', VITE_DEMO_MODE: 'false' }, { VITE_APP_PROFILE: 'hardware', VITE_DEMO_MODE: 'true' }, { VITE_APP_PROFILE: 'typo' }, { VITE_DEMO_MODE: 'yes' }]) {
    assert.equal(resolveAppProfile(env).profile, 'hardware');
  }
  for (const env of [{ VITE_APP_PROFILE: 'demo' }, { VITE_DEMO_MODE: 'true' }, { VITE_APP_PROFILE: 'demo', VITE_DEMO_MODE: 'true' }]) assert.equal(resolveAppProfile(env).profile, 'demo');
  assert.ok(resolveAppProfile({ VITE_APP_PROFILE: 'demo', VITE_DEMO_MODE: 'false' }).warning);
});

test('real profile runtimes enforce hardware fences and show the matching badge while demo remains local', () => {
  const script = `
    import React from 'react';
    import {renderToStaticMarkup} from 'react-dom/server';
    import {APP_PROFILE} from './src/services/demoMode.ts';
    import {AppModeBadge} from './src/components/AppModeBadge.tsx';
    import {roomStorageService} from './src/services/roomStorageService.ts';
    import {persistSurveyReading} from './src/services/surveyReading.ts';
    import {DEFAULT_GARDEN} from './src/services/demoDataService.ts';
    const data=new Map();Object.assign(globalThis,{window:new EventTarget(),localStorage:{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}});
    const garden={...DEFAULT_GARDEN,id:'g',deviceId:'real-device'};
    roomStorageService.saveTreeLocations([{id:'t',gardenId:'g',spotNumber:1,name:'Cây 1',variety:''}]);
    roomStorageService.seedRecentDemoTimeline('g');
    let blocked=false;try{persistSurveyReading({deviceId:'CDGuard Demo',ts:Date.now(),ph:6,ec:0.2,moisture:40,temp:28,raw:{garden_id:'g',session_id:'s',tree_num:1,spot_num:1}},garden,'s',1,1,Date.now(),true);}catch{blocked=true;}
    console.log(JSON.stringify({profile:APP_PROFILE,blocked,rows:roomStorageService.getMeasurements('g'),badge:renderToStaticMarkup(React.createElement(AppModeBadge))}));
  `;
  for (const profile of ['hardware', 'demo']) {
    const run = spawnSync(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', script], { encoding: 'utf-8', env: { ...process.env, VITE_APP_PROFILE: profile, VITE_DEMO_MODE: '' } });
    assert.equal(run.status, 0, run.stderr);
    const result = JSON.parse(run.stdout);
    assert.equal(result.profile, profile);
    assert.equal(result.blocked, profile === 'hardware');
    if (profile === 'hardware') { assert.deepEqual(result.rows, []); assert.equal(result.badge, ''); }
    else { assert.equal(result.rows.length, 5); assert.match(result.badge, />DEMO</); assert.ok(result.rows.every((row: any) => row.simulated === true && row.syncedToCloud === false && row.crs === null)); }
  }
});

test('hardware mode hides its badge in both headers and never claims a connected device', () => {
  Object.assign(globalThis, { localStorage: { getItem: () => null } });
  for (const compact of [false, true]) {
    const html = renderToStaticMarkup(<Header currentGarden={DEFAULT_GARDEN} userProfile={null} onLogout={() => {}} onResetApp={() => {}} compact={compact} />);
    assert.doesNotMatch(html, /THIẾT BỊ THẬT/);
    assert.doesNotMatch(html, />DEMO</);
    assert.doesNotMatch(html, />Đã kết nối thiết bị</);
  }
});
