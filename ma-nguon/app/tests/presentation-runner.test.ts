import test from 'node:test';
import assert from 'node:assert/strict';
import {ScenarioRunner,delay} from '../public/presentation/runner.mjs';
import {SCENARIOS} from '../public/presentation/scenarios.mjs';
import {findTarget} from '../public/presentation/dom-driver.mjs';
import {audienceToken,matchesAudience} from '../public/presentation/shared.mjs';
import {fullAppEntry,appEntryFromSettings} from '../public/presentation/app-entry.mjs';
import {chooseExistingTree,typeLikeUser,isMutationControl} from '../public/presentation/interaction.mjs';
const scenario={id:'test',steps:[{id:'a',hold:10000},{id:'b',hold:10000}]};
const tick=()=>new Promise(resolve=>setImmediate(resolve));

test('opening a new audience excludes a still-alive old window from pairing',()=>{
 const token='audience-new-20261025';
 assert.equal(matchesAudience({audienceId:'old',audienceToken:null},token),false);
 assert.equal(matchesAudience({audienceId:'old',audienceToken:'audience-old-20261025'},token),false);
 assert.equal(matchesAudience({audienceId:'new',audienceToken:token},token),true);
 assert.equal(matchesAudience({audienceId:'old',audienceToken:'audience-old-20261025'},token),false);
});

test('audience pairing token survives URL reload and rejects malformed tokens',()=>{
 assert.equal(audienceToken('http://localhost/presentation/controller.html?audience=audience-new-20261025'),'audience-new-20261025');
 assert.equal(audienceToken('http://localhost/presentation/controller.html?audience=x'),null);
 assert.equal(audienceToken('http://localhost/presentation/controller.html'),null);
});
test('Pause aborts the pending hold and never advances in the background',async()=>{
 const actions:string[]=[];const runner=new ScenarioRunner({perform:async s=>{actions.push(s.id);}});
 runner.load(scenario);const run=runner.run();await tick();runner.pause();await run;await tick();
 assert.deepEqual(actions,['a']);assert.equal(runner.status,'manual');assert.equal(runner.index,1);
});
test('revoked work cannot commit a delayed UI action after manual handover',async()=>{
 let release:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;});const actions:string[]=[];
 const runner=new ScenarioRunner({perform:async(s,ctx)=>{await gate;ctx.alive();actions.push(s.id);},sleep:async()=>{}});
 runner.load(scenario);const run=runner.run();runner.pause('Trusted user input');release!();await run;
 assert.equal(runner.status,'manual');assert.deepEqual(actions,[]);assert.equal(runner.index,0);
});
test('switching scripts invalidates the old run even when its promise completes later',async()=>{
 let release:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;});const actions:string[]=[];
 const runner=new ScenarioRunner({perform:async(s,ctx)=>{if(s.id==='old'){await gate;ctx.alive();}actions.push(s.id);},sleep:async()=>{}});
 runner.load({id:'old',steps:[{id:'old'}]});const oldRun=runner.run();runner.load({id:'new',steps:[{id:'new'}]});await runner.run();release!();await oldRun;
 assert.deepEqual(actions,['new']);assert.equal(runner.scenario.id,'new');assert.equal(runner.status,'complete');assert.equal(runner.index,1);
});
test('single-step stays manual and continuing requires an explicit new call',async()=>{
 const actions:string[]=[];const runner=new ScenarioRunner({perform:async s=>actions.push(s.id),sleep:async()=>{}});
 runner.load(scenario);await runner.run({single:true});await tick();assert.deepEqual(actions,['a']);assert.equal(runner.status,'manual');
 await runner.run({from:1,single:true});assert.deepEqual(actions,['a','b']);assert.equal(runner.status,'manual');
});
test('unexpected UI state blocks without retrying or clicking the following step',async()=>{
 let calls=0;const runner=new ScenarioRunner({perform:async()=>{calls++;throw Error('Missing expected control');},sleep:async()=>{}});
 runner.load(scenario);await runner.run();await tick();assert.equal(calls,1);assert.equal(runner.status,'blocked');assert.equal(runner.index,0);assert.match(runner.reason,/Missing expected/);
});
test('lost controller/hidden audience guard prevents any new action',async()=>{
 let actions=0;const runner=new ScenarioRunner({perform:async()=>actions++,guard:()=>{throw Error('Controller lease lost');}});
 runner.load(scenario);await runner.run();assert.equal(actions,0);assert.equal(runner.status,'blocked');
});
test('restart and seeking are explicit, invalid indices cannot keep an old run active',async()=>{
 const actions:string[]=[];const runner=new ScenarioRunner({perform:async s=>actions.push(s.id),sleep:async()=>{}});
 runner.load(scenario);await runner.run({from:1});assert.deepEqual(actions,['b']);await runner.run({from:0});assert.deepEqual(actions,['b','a','b']);
 await runner.run({from:9});assert.equal(runner.status,'manual');assert.equal(actions.length,3);
});
test('cancellable delay rejects already-aborted work',async()=>{
 const controller=new AbortController();controller.abort();await assert.rejects(delay(10000,controller.signal),{name:'AbortError'});
});
test('scenario library limits writes to explicit chat demos and labels reference media',()=>{
 assert.equal(new Set(SCENARIOS.map(s=>s.id)).size,SCENARIOS.length);
 for(const item of SCENARIOS)for(const step of item.steps){
  assert.ok(['open','home','chooseTree','openTree','researchGarden','gardenViews','chatAsk','tutorial','click','focus','select','details','referencePhoto','careChart','handoff'].includes(step.action));
  if(step.action==='open')assert.equal(step.url,'/','Every demo opens the full app, never a research-only page');
  if(step.action==='click')assert.equal(isMutationControl(step.target.text||step.target.selector?.match(/aria-label="([^"]+)"/)?.[1]||''),false);
  if(step.action==='chatAsk'){assert.ok(['crs','care'].includes(step.module));assert.ok(step.question.length>10&&step.question.length<200);assert.match(item.provenance,/chat|câu hỏi/i);}
 }
 assert.match(SCENARIOS.find(s=>s.id==='photo')!.provenance,/ảnh tham khảo/i);
 assert.ok(SCENARIOS.find(s=>s.id==='live')!.steps.some(s=>s.action==='handoff'));
});

test('one-click tour performs real navigation and tree selection without manual handoffs or chat writes',()=>{
 const tour=SCENARIOS.find(s=>s.id==='tour')!;
 assert.ok(tour.steps.length>35);
 for(const action of ['chooseTree','openTree','referencePhoto'])assert.ok(tour.steps.some(s=>s.action===action));
 assert.equal(tour.steps.some(s=>s.action==='handoff'||s.action==='chatAsk'),false);
 assert.ok(tour.steps.some(s=>s.action==='click'&&s.expectedDialog));
 assert.ok(tour.steps.some(s=>s.action==='researchGarden'));
});

test('automatic tree choice uses existing options and preserves an explicit selection',()=>{
 const options=[{value:'',textContent:'Toàn vườn'},{value:'tree-a',textContent:'Cây A'},{value:'tree-b',textContent:'Cây B'}];
 assert.equal(chooseExistingTree(options,'tree-b').value,'tree-b');
 assert.equal(chooseExistingTree(options).value,'tree-a');
 assert.throws(()=>chooseExistingTree(options.slice(0,1)),/chưa có cây/);
});
test('navigation cards mentioning saved readings are not mistaken for save commands',()=>{
 assert.equal(isMutationControl('CRS 20 Điểm đã lưu pH 7 Sa cấu · Vôi'),false);
 assert.equal(isMutationControl('Mở trang quản lý CRS'),false);
 for(const label of ['Lưu phân tích mới','Gửi cây & bắt đầu','Xóa bản ghi','Bắt đầu đo'])assert.equal(isMutationControl(label),true);
});

test('app origin derives the existing garden without forcing a research garden',()=>{
 assert.equal(appEntryFromSettings('http://localhost:4198/presentation/controller.html','{"currentGardenId":"garden-mine"}'),'/?garden=garden-mine');
 assert.equal(appEntryFromSettings('http://localhost:4198/presentation/controller.html','broken'),'/');
});

test('Pause during automatic typing cancels remaining characters and preserves unrelated drafts',async()=>{
 class Draft {value='';events=0;dispatchEvent(){this.events++;}}
 const controller=new AbortController(),draft=new Draft();
 Object.defineProperty(Draft.prototype,'value',{set(value){this.typed=value;},get(){return this.typed||'';},configurable:true});
 Object.assign(draft,{ownerDocument:{defaultView:{HTMLTextAreaElement:Draft,Event:class{}}}});
 await assert.rejects(typeLikeUser(draft,'Question',{signal:controller.signal,alive:()=>{if(controller.signal.aborted)throw new DOMException('stop','AbortError');},delay:async()=>{controller.abort();}}),{name:'AbortError'});
 assert.equal(draft.events,1);
 draft.value='My private draft';
 await assert.rejects(typeLikeUser(draft,'Question',{signal:new AbortController().signal,alive:()=>{},delay:async()=>{}}),/bản nháp/);
 assert.equal(draft.value,'My private draft');
});

test('presentation entry preserves the selected garden without forcing an experiment',()=>{
 assert.equal(fullAppEntry('/?garden=my-garden&tree=my-tree&workspace=care','http://localhost:4198'),'/?garden=my-garden&tree=my-tree&workspace=care');
 assert.equal(fullAppEntry('/','http://localhost:4198'),'/');
});

test('presentation refuses research-only routes or another origin as the full app',()=>{
 for(const url of ['/?fpt-research=1','/?research-demo=1','/presentation/controller.html','https://example.com/'])assert.throws(()=>fullAppEntry(url,'http://localhost:4198'));
});
test('duplicate action targets are rejected instead of choosing a random match',()=>{
 const original=globalThis.getComputedStyle;Object.assign(globalThis,{getComputedStyle:()=>({visibility:'visible'})});
 const button=()=>({isConnected:true,closest:()=>null,getClientRects:()=>[{}],textContent:'Lịch sử'});
 const doc={querySelectorAll:()=>[{isConnected:true,closest:()=>null,getClientRects:()=>[{}],querySelectorAll:()=>[button(),button()]}]};
 try{assert.throws(()=>findTarget(doc,{kind:'button',text:'Lịch sử'}),/nhiều thành phần/);}finally{Object.assign(globalThis,{getComputedStyle:original});}
});
