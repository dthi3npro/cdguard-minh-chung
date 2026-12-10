import test from 'node:test';
import assert from 'node:assert/strict';
import {saveGardenSoilProfile} from '../src/services/gardenSoilProfile';
import {limingSummary} from '../src/services/gardenLiming';
import {DEFAULT_GARDEN} from '../src/services/demoDataService';
import {localStorageService} from '../src/services/localStorageService';
import {roomStorageService} from '../src/services/roomStorageService';
import {createGardenBackup,parseGardenBackup} from '../src/services/gardenBackup';
import {GARDEN_C} from '../src/data/gardenCSimulation';
import {TUAN_TUONG_GARDEN} from '../src/services/gardenFieldData';

test('starter garden textures migrate once without changing other profiles or liming',()=>{
 const store=new Map<string,string>();
 Object.assign(globalThis,{localStorage:{getItem:(key:string)=>store.get(key)??null,setItem:(key:string,value:string)=>store.set(key,value)},window:new EventTarget()});
 const starters=[DEFAULT_GARDEN,TUAN_TUONG_GARDEN,GARDEN_C,{...TUAN_TUONG_GARDEN,id:'nguyen-khoi-2026-11-20'}];
 assert.ok(starters.every(g=>g.soilTexture==='silty_clay'));
 const limingHistory={status:'applied' as const,amountPerTreeKg:1.5,appliedOn:'2026-11-01'};
 localStorageService.saveGardens([...starters.map(g=>({...g,soilTexture:'clay_loam' as const,limingHistory})),{...GARDEN_C,id:'garden-custom',soilTexture:'sand'}]);
 const updated=localStorageService.getGardens();
 assert.deepEqual(updated.map(g=>g.soilTexture),['silty_clay','silty_clay','silty_clay','silty_clay','sand']);
 assert.deepEqual(updated.slice(0,4).map(g=>g.limingHistory),starters.map(()=>limingHistory));
 assert.ok(JSON.parse(store.get('cdguard_gardens')!).slice(0,4).every((g:{soilTexture:string})=>g.soilTexture==='silty_clay'));
 localStorageService.saveGardens(updated.map(g=>g.id===GARDEN_C.id?{...g,soilTexture:'sandy_loam'}:g));
 assert.equal(localStorageService.getGardens().find(g=>g.id===GARDEN_C.id)?.soilTexture,'sandy_loam');
});
test('garden soil editor updates lime without other required forms, locks identified texture and preserves old/new history',()=>{
 const store=new Map<string,string>();Object.assign(globalThis,{localStorage:{getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>store.set(k,v),removeItem:(k:string)=>store.delete(k)},window:new EventTarget()});
 const garden={...DEFAULT_GARDEN,id:'soil-access',soilTexture:'unknown' as const,limingHistory:{status:'unknown' as const}};localStorageService.saveGardens([garden]);
 const lime={status:'applied' as const,product:'CaCO3',amountPerTreeKg:1.5,ringInnerM:0.5,ringOuterM:1,mixDepthM:0.2,bulkDensityTPerM3:1};
 const first=saveGardenSoilProfile(garden.id,{soilTexture:'silty_clay',limingHistory:lime});assert.doesNotMatch(limingSummary(first.limingHistory),/chưa ghi lượng/);assert.equal(first.soilTexture,'silty_clay');assert.equal(first.limingHistory?.amountPerTreeKg,1.5);
 const next=saveGardenSoilProfile(garden.id,{soilTexture:'sand',limingHistory:{...lime,amountPerTreeKg:2,mixDepthM:null}});assert.equal(next.soilTexture,'silty_clay');assert.equal(next.limingHistory?.amountPerTreeKg,2);assert.equal(next.address,garden.address);
 const logs=roomStorageService.getConfigHistory(garden.id,'garden');assert.equal(logs.length,2);assert.equal(logs[0].changes?.find(c=>c.field==='limingHistory')?.oldVal.amountPerTreeKg,1.5);assert.equal(logs[0].changes?.find(c=>c.field==='limingHistory')?.newVal.amountPerTreeKg,2);
 const backup=parseGardenBackup(JSON.stringify(createGardenBackup(next)));assert.equal(backup.garden.limingHistory?.mixDepthM,null);assert.equal(backup.configHistory.length,2);
 const before=JSON.stringify(localStorageService.getGardens());assert.throws(()=>saveGardenSoilProfile(garden.id,{soilTexture:'silty_clay',limingHistory:{...lime,ringOuterM:0.2}}));assert.equal(JSON.stringify(localStorageService.getGardens()),before);
 assert.throws(()=>saveGardenSoilProfile('other',{limingHistory:lime,soilTexture:'unknown'}));
});

test('soil entry is visible and guide describes handling without prescribing a dose',async()=>{
 const React=await import('react');const {renderToStaticMarkup}=await import('react-dom/server');
 const {GardenSoilProfile}=await import('../src/components/GardenSoilProfile');const {LimingUseGuide}=await import('../src/components/LimingUseGuide');
 const html=renderToStaticMarkup(React.createElement(GardenSoilProfile,{garden:{...DEFAULT_GARDEN,id:'guide'},onSaved:()=>{}}));
 assert.match(html,/Nhập \/ cập nhật/);assert.match(html,/Sa cấu &amp; vôi của vườn/);
 const guide=renderToStaticMarkup(React.createElement(LimingUseGuide));assert.match(guide,/không trộn chung/);assert.match(guide,/khuyennongvn.gov.vn/);assert.doesNotMatch(guide,/\d+[,.]?\d*\s*kg\/cây/);
});
test('farmer utilities hide experimental results in the default screen',async()=>{
 const React=await import('react');const {renderToStaticMarkup}=await import('react-dom/server');const {DemoToolsTab}=await import('../src/views/DemoToolsTab');
 const {setDisplayMode}=await import('../src/services/displayMode');
 const props={garden:{...DEFAULT_GARDEN,id:'guide'},showFloatingGuideButton:false,onToggleFloatingGuideButton:()=>{},onOpenUsageGuide:()=>{},onNavigate:()=>{}};
 setDisplayMode('farmer');const html=renderToStaticMarkup(React.createElement(DemoToolsTab,props));assert.doesNotMatch(html,/16 lượt &amp; kết quả thực nghiệm/);

});


test('Vườn C cho tự nhập lại sa cấu và vôi, không ghi đè hồ sơ vườn khác',()=>{
 const store=new Map<string,string>();Object.assign(globalThis,{localStorage:{getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>store.set(k,v),removeItem:(k:string)=>store.delete(k)},window:new EventTarget()});
 const other={...DEFAULT_GARDEN,id:'other-garden',soilTexture:'clay_loam' as const};
 const garden={...other,id:'demo-vuon-c'};localStorageService.saveGardens([garden,other]);
 const beforeOther=localStorageService.getGardens().find(g=>g.id===other.id);
 const saved=saveGardenSoilProfile(garden.id,{soilTexture:'sandy_loam',limingHistory:{status:'never'}});
 assert.equal(saved.soilTexture,'sandy_loam');assert.equal(saved.limingHistory?.status,'never');
 assert.deepEqual(localStorageService.getGardens().find(g=>g.id===other.id),beforeOther);
 assert.equal(roomStorageService.getConfigHistory(garden.id,'garden').length,1);
});
