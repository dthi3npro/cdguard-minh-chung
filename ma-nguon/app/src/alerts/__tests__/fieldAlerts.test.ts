import assert from 'node:assert/strict';
import {test} from 'node:test';
import fixture from './fixtures/tuan-tuong-20260906.json';
import {ALERT_CONFIG, ALERT_SOURCES, ruleReady} from '../config';
import {qualityGate} from '../qualityGate';
import {buildBaseline} from '../baseline';
import {evaluateAlerts,approximateSalinity} from '../evaluateAlerts';
import {toAlertReading,uniqueReadings} from '../adapters';
import {reconcileAlerts,aggregateGardenAlerts} from '../aggregate';
import type {AlertReading,AlertContext,CareEvent,Evaluation} from '../types';
const NOW=Date.UTC(2026,0,20,10),DAY=86400000;
const reading=(id:string,overrides:Partial<AlertReading>={}):AlertReading=>({id,gardenId:'garden-a',treeId:'C01',deviceId:'esp32-01',medium:'soil',measuredAt:NOW,ph:6,ec:120,moisture:42,temperature:29,source:'sensor',...overrides});
const history=(count=12)=>Array.from({length:count},(_,i)=>reading(`past-${i}`,{measuredAt:NOW-(count-i)*3600000,ec:100+i%5*10,moisture:40+i%5,temperature:27+i%3}));
const context=(overrides:Partial<AlertContext>={}):AlertContext=>({gardenId:'garden-a',profile:{ecChannelVerified:true,ecVerificationReference:'test-only calibration reference'},events:[],now:NOW,...overrides});
const ids=(e:Evaluation)=>e.alerts.map(a=>a.ruleId);
test('actual Tuấn Tường fixture: 208 original rows, 100 pH9 blocked; no fabricated tree or field timestamp',()=>{
  assert.equal(fixture.rows.length,208);assert.equal(fixture.rows.filter(r=>r.ph===9).length,100);
  for(const row of fixture.rows.filter(r=>r.ph===9)) {
    // NOW is a UNIT TEST CLOCK, not a conversion of the original spreadsheet serial ts.
    const r=reading(String(row.key),{treeId:undefined,ph:row.ph,ec:row.ec,moisture:row.moisture,temperature:row.temp});
    assert.ok(qualityGate(r).flags.includes('PH_NGOAI_DAI'));
    assert.deepEqual(evaluateAlerts(r,[],context()).alerts,[]);assert.equal(row.tree,'');
  }
});
test('EC0 excluded; missing/NaN/invalid data never becomes zero',()=>{
  const zero=reading('zero',{ec:0});assert.ok(qualityGate(zero).flags.includes('EC_0'));
  assert.equal(buildBaseline([zero],zero.gardenId,NOW).ec.count,0);
  for(const r of [reading('a',{ec:undefined}),reading('b',{moisture:NaN}),reading('c',{temperature:100}),reading('d',{ph:-1}),reading('e',{source:'unknown'})])assert.equal(qualityGate(r).valid,false);
});
test('9 prior valid records do not enable garden-relative rules',()=>{
  const e=evaluateAlerts(reading('new',{ec:1000}),history(9),context());
  assert.equal(e.baseline.ec.count,9);assert.equal(e.baseline.ec.ready,false);assert.ok(!ids(e).some(x=>x.startsWith('EC_')||x==='NGHI_NHIEM_MAN'));
  assert.equal(ALERT_CONFIG.labels.learning.replace('{count}','9').replace('{required}','10'),'Đang học nền vườn: 9/10 lần đo');
});
test('wet high vs baseline requires 12h separation, not just two packets',()=>{
  for(const hours of [13,6]) {
    const h=[...history(),reading('wet-before',{moisture:95,measuredAt:NOW-hours*3600000})];
    assert.equal(ids(evaluateAlerts(reading('wet-now',{moisture:96}),h,context())).includes('UNG_RE'),hours===13);
  }
});
test('manual flood journal is scoped, flood ended cancels the active-flood trigger',()=>{
  const flood:CareEvent={id:'flood',gardenId:'garden-a',type:'flood',occurredAt:NOW-DAY,createdAt:NOW};
  assert.ok(ids(evaluateAlerts(reading('n'),[],context({events:[flood]}))).includes('UNG_RE'));
  assert.ok(!ids(evaluateAlerts(reading('n'),[],context({events:[{...flood,gardenId:'other'}]}))).includes('UNG_RE'));
  assert.ok(!ids(evaluateAlerts(reading('n'),[],context({events:[flood,{...flood,id:'ended',type:'flood_ended',occurredAt:NOW-1}]}))).includes('UNG_RE'));
});
test('xiết nước suppresses dry alert, regular stage does not',()=>{
  const r=reading('dry',{moisture:10});
  const e=evaluateAlerts(r,history(),context({stage:'xiet_nuoc'}));assert.ok(ids(e).includes('DANG_XIET_NUOC'));assert.ok(!ids(e).includes('KHO_HON_NEN'));
  assert.ok(ids(evaluateAlerts(r,history(),context())).includes('KHO_HON_NEN'));
});
test('EC spike 3 days after fertilizer is not presented as salt intrusion',()=>{
  const events:CareEvent[]=[{id:'fert',gardenId:'garden-a',type:'fertilizer',product:'NPK',occurredAt:NOW-3*DAY,createdAt:NOW}];
  const e=evaluateAlerts(reading('spike',{ec:1000}),history(),context({events}));assert.ok(ids(e).includes('EC_SAU_BON_PHAN'));assert.ok(!ids(e).includes('NGHI_NHIEM_MAN'));
});
test('water800/1600µS/cm gets the appropriate warning only with verified EC and supported probe',()=>{
  for(const ec of [800,1600]) {
    const r=reading(`water-${ec}`,{medium:'water',ec,source:'manual',moisture:undefined,ph:undefined,temperature:undefined});
    const e=evaluateAlerts(r,[],context({profile:{ecChannelVerified:true,ecVerificationReference:'test-only',waterProbeSupported:true,waterProbeReference:'test-only'}}));
    assert.deepEqual(ids(e),[ec===800?'NUOC_TUOI_MAN':'NUOC_TUOI_RAT_MAN']);assert.ok(qualityGate(r).valid);
    assert.deepEqual(evaluateAlerts(r,[],context({profile:{}})).alerts,[]);
  }
  assert.equal(approximateSalinity(800),.512);assert.equal(approximateSalinity(5000),null);
});
test('N/P/K getters cannot be read by any rule, including baseline processing',()=>{
  const r=reading('with-npk');let reads=0;
  for(const key of ['n','p','k'])Object.defineProperty(r,key,{get(){reads++;throw new Error('NPK must not drive alerts');}});
  evaluateAlerts(r,[...history(),r],context());assert.equal(reads,0);
});
test('lime20days ago keeps acid warning but removes lime action, retains waiting info',()=>{
  const e=evaluateAlerts(reading('acid',{ph:5}),history(),context({events:[{id:'lime',gardenId:'garden-a',type:'lime',occurredAt:NOW-20*DAY,createdAt:NOW}]}));
  assert.ok(ids(e).includes('PH_CHUA'));assert.ok(ids(e).includes('VOI_DANG_PHAN_UNG'));
  assert.ok(e.alerts.find(a=>a.ruleId==='PH_CHUA')!.actions.every(a=>!a.includes('Hướng xử lý đất')));
});
test('4 of 10 measured trees aggregate once, without mixing gardens',()=>{
  const seed=evaluateAlerts(reading('dry',{moisture:10}),history(),context()).alerts.find(a=>a.ruleId==='KHO_HON_NEN')!;
  const alerts=Array.from({length:4},(_,i)=>({...seed,id:`a${i}`,scope:{gardenId:'garden-a',treeId:`C${i}`}}));
  const result=aggregateGardenAlerts(alerts,Array.from({length:10},(_,i)=>`C${i}`));
  assert.equal(result.filter(a=>a.childIds).length,1);assert.equal(result.at(-1)!.affectedTreeIds!.length,4);
  assert.equal(aggregateGardenAlerts(alerts,Array.from({length:20},(_,i)=>`C${i}`)).filter(a=>a.childIds).length,0);
});
test('MAD zero, future, other garden, water and duplicate samples cannot distort baseline',()=>{
  const h=Array.from({length:12},(_,i)=>reading(`flat${i}`,{measuredAt:NOW-i*1000-1}));
  const flat=buildBaseline([...h,h[0],reading('future',{measuredAt:NOW+1000}),reading('other',{gardenId:'other'}),reading('water',{medium:'water'})],'garden-a',NOW);
  assert.equal(flat.ec.count,12);assert.equal(flat.ec.mad,0);
  assert.ok(!ids(evaluateAlerts(reading('spike',{ec:1000}),h,context())).some(x=>x.startsWith('EC_')||x==='NGHI_NHIEM_MAN'));
  assert.equal(buildBaseline([reading('old',{measuredAt:NOW-61*DAY})],'garden-a',NOW).ph.count,0);
});
test('LAP_Y_HET requires real session identity and consecutive equality of all4 values',()=>{
  const h=Array.from({length:5},(_,i)=>reading(`freeze${i}`,{sessionId:'session',measuredAt:NOW-i}));
  assert.ok(qualityGate(h[0],h).flags.includes('LAP_Y_HET'));assert.ok(qualityGate({...h[0],sessionId:undefined},h).valid);
  const other=reading(h[0].id,{gardenId:'other',sessionId:'session'});assert.ok(!qualityGate(other,[...h,other]).flags.includes('LAP_Y_HET'));
});
test('explicit EC units and legacy quality flags preserved at adapters, including real zero',()=>{
  const base={id:'r',gardenId:'garden-a',spotId:'C01',timestamp:NOW,ph:8.6,ec:.8,moisture:45,temperature:28,deviceId:'d'};
  assert.equal(toAlertReading(base,'dS/m').ec,800);assert.equal(toAlertReading({...base,ec:59},'µS/cm').ec,59);
  assert.equal(toAlertReading({...base,ec:0},'dS/m').ec,0);
  assert.ok(!qualityGate(toAlertReading(base,'dS/m')).valid);
  assert.equal(uniqueReadings([reading('r'),reading('r'),reading('r',{gardenId:'other'})],'garden-a').length,1);
});
test('two DISTINCT healthy readings close; invalid, replayed and older packets do not clear/reopen',()=>{
  const bad=evaluateAlerts(reading('acid',{ph:5}),[],context());
  let state=reconcileAlerts([], [bad], NOW);assert.equal(state.length,1);
  assert.equal(reconcileAlerts(state,[bad],NOW+1).length,1);
  const good=(id:string,offset:number)=>evaluateAlerts(reading(id,{measuredAt:NOW+offset}),[],context({now:NOW+offset}));
  const first=good('healthy1',1000);state=reconcileAlerts(state,[first],NOW+1000);assert.equal(state[0].status,'mo');
  state=reconcileAlerts(state,[first],NOW+2000);assert.equal(state[0].clearReadingIds.length,1);
  state=reconcileAlerts(state,[evaluateAlerts(reading('invalid',{ec:0,measuredAt:NOW+2000}),[],context({now:NOW+2000}))],NOW+2000);assert.equal(state[0].status,'mo');
  state=reconcileAlerts(state,[good('healthy2',3000)],NOW+3000);assert.equal(state[0].status,'da_xu_ly');
  state=reconcileAlerts(state,[bad],NOW+4000);assert.equal(state[0].status,'da_xu_ly');
});
test('rules missing a reviewed source or threshold stay disabled; new sensor data never acquires CRS',()=>{
  const pending=ALERT_CONFIG.rules.filter(r=>!ruleReady(r));assert.ok(pending.length>0);
  assert.ok(pending.some(r=>Object.values(r.params).includes(null)));
  const e=evaluateAlerts(reading('acid',{ph:4.6}),history(),context());
  assert.ok(!Object.hasOwn(e,'crs'));for(const a of e.alerts)assert.ok(a.sourceIds.every(id=>ALERT_SOURCES.find(s=>s.id===id)?.reviewed));
  assert.deepEqual(evaluateAlerts(reading('stale',{ph:5,measuredAt:NOW-61*DAY}),[],context()).alerts,[]);
});
test('conditional rules use injected UNIT-TEST settings only; unreviewed production rules stay off',()=>{
  const config=structuredClone(ALERT_CONFIG),sources=ALERT_SOURCES.map(s=>({...s,reviewed:true}));
  for(const id of ['PH_RAT_CHUA','PH_TUT_NHANH','KHO_UOT_DOT_NGOT','DAT_NONG_KHO','NGUNG_TUOI_TRUOC_THU','CD_CHUA_MAN_KCL'])config.rules.find(r=>r.id===id)!.enabled=true;
  config.rules.find(r=>r.id==='PH_RAT_CHUA')!.params.below=4.5;
  config.rules.find(r=>r.id==='PH_TUT_NHANH')!.params.drop=.5;
  const h=[...history(),reading('earlier-high',{ph:5.8,ec:1000,moisture:95,measuredAt:NOW-3*DAY})];
  const events:CareEvent[]=[{id:'kcl',gardenId:'garden-a',type:'fertilizer',product:'KCl',occurredAt:NOW-14*DAY,createdAt:NOW},{id:'flood',gardenId:'garden-a',type:'flood',occurredAt:NOW-4*DAY,createdAt:NOW}];
  const ctx=context({profile:{soilRisk:'phen',ecChannelVerified:true,ecVerificationReference:'UNIT TEST only'},events});
  const result=evaluateAlerts(reading('current',{ph:5,ec:1100,moisture:10,temperature:45}),h,ctx,config,sources);
  for(const id of ['PH_TUT_NHANH','KHO_UOT_DOT_NGOT','DAT_NONG_KHO','CD_CHUA_MAN_KCL','EC_CAO_KEO_DAI'])assert.ok(ids(result).includes(id),id);
  const severe=evaluateAlerts(reading('severe',{ph:4.4}),[],context(),config,sources);assert.ok(ids(severe).includes('PH_RAT_CHUA'));assert.ok(!ids(severe).includes('PH_CHUA'));
  const harvest=evaluateAlerts(reading('harvest'),[],context({stage:'truoc_thu_hoach',profile:{harvestAt:NOW+10*DAY}}),config,sources);assert.ok(ids(harvest).includes('NGUNG_TUOI_TRUOC_THU'));
  assert.equal(ALERT_CONFIG.rules.find(r=>r.id==='PH_RAT_CHUA')!.params.below,null);
});
