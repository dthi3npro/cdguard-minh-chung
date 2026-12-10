import {sendTreeCareMessage,sendTreeCRSMessage} from '../src/services/aiService';
import {HomeManagementCards,latestHomeReading,homeMetricText} from '../src/components/HomeManagementCards';
import {readTreeCareAssistantContext,buildTreeCareAssistantContext} from '../src/services/treeCareAssistantContext';
import {TreeCareAssistant} from '../src/components/TreeCareAssistant';
import {TreeCRSAssistant} from '../src/components/TreeCRSAssistant';
import {BottomNav} from '../src/components/BottomNav';
import {Header} from '../src/components/Header';
import {GardenChooser} from '../src/views/GardenChooser';
import {TodayTab} from '../src/views/TodayTab';
import {GardenWorkspaceView} from '../src/views/GardenWorkspaceView';
import {workspaceFromUrl,workspaceUrl,gardenGridUrl} from '../src/services/treeWorkspace';
import {LoginView} from '../src/views/LoginView';
import {GardenOverviewPanel} from '../src/components/GardenOverviewPanel';
import {MetricReadingDetails} from '../src/components/MetricReadingDetails';
import {usernameToFirebaseEmail} from '../src/services/firebaseService';
import assert from 'node:assert/strict';
import {beforeEach,test} from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {DEFAULT_GARDEN} from '../src/services/demoDataService';
import {roomStorageService,type TreeLocation} from '../src/services/roomStorageService';
import {localStorageService} from '../src/services/localStorageService';
import {firstEmptyTreePosition,scopedTreeMeasurements,gardenZones,gridLayoutError,unassignedAreaWarning,treePositionCode,spacingSuggestion,savedGardenLayout} from '../src/services/gardenLayout';
import {completeTutorial,tutorialKey,tutorialSeen} from '../src/tutorial/tutorialState';
import {TutorialShell} from '../src/components/TutorialShell';
import {TreeProfileForm} from '../src/components/TreeProfileForm';
import {GardenGrid} from '../src/components/GardenGrid';
import {TreeDetailView} from '../src/views/TreeDetailView';
import {effectiveTreeGarden,treeLimeEvent,treeEvaluationEvents,treeLimePending,validateTreeExtension} from '../src/services/treeCareContext';
import {readTreeCRSContext,buildTreeCRSContext} from '../src/services/treeCRSContext';
import {evaluateAlerts} from '../src/alerts/evaluateAlerts';
import {createGardenBackup,parseGardenBackup,importGardenBackup} from '../src/services/gardenBackup';
import {careEventsForGarden,refreshGardenAlerts} from '../src/services/gardenAlertService';
import {PH_INDEX_VERSION,preparePhIndex} from '../src/services/phIndex';
import type {Garden,GardenZone} from '../src/types';
const store=new Map<string,string>();
beforeEach(()=>{store.clear();Object.assign(globalThis,{localStorage:{getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>store.set(k,v),removeItem:(k:string)=>store.delete(k)},window:new EventTarget()});});
const zones:GardenZone[]=[{id:'zone-a',name:'Khu A',area:1,rows:2,cols:3,order:0},{id:'zone-b',name:'Khu B',area:.5,rows:3,cols:4,order:1}];
const garden:Garden={...DEFAULT_GARDEN,id:'unit-garden',name:'Vườn kiểm thử đơn vị',deviceId:'',area:1.5,shape:'custom',gridRows:undefined,gridCols:undefined,zones};
const tree:TreeLocation={id:'tree-b23',gardenId:garden.id,spotNumber:1,name:'B·H2C3',row:2,col:3,zoneId:'zone-b',variety:''};
function keepTrees(rows:TreeLocation[]=[tree]){roomStorageService.saveTreeLocations(rows);}
test('tutorial completion is versioned, per account, guest scoped, replayable without clearing flags',()=>{assert.equal(tutorialSeen('a'),false);completeTutorial('a');assert.equal(tutorialSeen('a'),true);assert.equal(tutorialSeen('b'),false);assert.notEqual(tutorialKey('a'),tutorialKey('b'));assert.equal(tutorialSeen('guest-user',true),false);completeTutorial('guest-user',true);assert.equal(tutorialSeen('another',true),true);const html=renderToStaticMarkup(<TutorialShell onComplete={()=>{}}/>);assert.match(html,/Tạo vườn và khai báo đất, vôi/);assert.doesNotMatch(html,/Nội dung đang soạn/);assert.match(html,/data-guide-target="change-garden"/);assert.match(html,/Để sau/);assert.match(html,/disabled/);assert.equal(tutorialSeen('a'),true);});
test('1500 m² splits into 1000+500; excess rejected; remaining area above 10% warns',()=>{assert.equal(gridLayoutError(garden),null);assert.equal(unassignedAreaWarning(garden),null);assert.ok(gridLayoutError({...garden,zones:[zones[0],{...zones[1],area:.8}]}));assert.ok(unassignedAreaWarning({...garden,zones:[{...zones[0],area:.5},zones[1]]}));assert.ok(gridLayoutError({...garden,zones:[zones[0]]}));assert.ok(gridLayoutError({...garden,zones:[zones[0],{...zones[1],rows:2.2}]}));assert.ok(gridLayoutError({...garden,zones:[zones[0],{...zones[1],id:'zone-a'}]}));});
test('area-only layouts keep units, have no invented length/width or tree count',()=>{const result=savedGardenLayout({area:1.5,gridRows:3,gridCols:4});assert.equal(result.area,1.5);assert.equal(result.length,undefined);assert.equal(result.width,undefined);assert.equal(result.declaredTreeCount,undefined);assert.equal(gridLayoutError({area:1.5,gridRows:0,gridCols:3})!==null,true);const hint=spacingSuggestion(1.5,5);assert.equal(hint?.capacity,60);assert.equal(spacingSuggestion(1.5,undefined),null);});
test('B row2 col3 gets code B·H2C3; empty cells have plus and two grids render',()=>{assert.equal(treePositionCode(2,3,zones[1]),'B·H2C3');assert.equal(treePositionCode(2,3),'H2C3');const html=renderToStaticMarkup(<GardenGrid garden={garden} trees={[]} records={[]} onAdd={()=>{}} onSelect={()=>{}}/>);assert.match(html,/Thêm cây B·H2C3/);assert.match(html,/Khu A/);assert.match(html,/Khu B/);assert.equal((html.match(/aria-label="Thêm cây /g)||[]).length,18);assert.match(html,/＋/);});
test('optional tree profile stays absent, old tree/garden are readable as a single zone',()=>{keepTrees();const restored=roomStorageService.getTreeLocations(garden.id)[0];assert.equal(restored.height,undefined);assert.equal(restored.canopyWidth,undefined);assert.equal(restored.treeAge,undefined);assert.equal(validateTreeExtension(restored),null);const old={...DEFAULT_GARDEN,zones:undefined,gridRows:undefined,gridCols:undefined};assert.equal(gardenZones(old,[{row:3,col:5}]).length,1);assert.equal(gardenZones(old,[{row:3,col:5}])[0].cols,5);const html=renderToStaticMarkup(<TreeDetailView garden={garden} tree={restored} measurements={[]} onEdit={()=>{}} onMeasure={()=>{}}/>);assert.match(html,/Chưa nhập/);assert.match(html,/Chưa có số liệu/);assert.match(html,/Đo ngay/);assert.match(html,/Mở trang quản lý CRS/);assert.match(html,/Mở trang quản lý vườn của cây/);assert.doesNotMatch(html,/<dialog/);});
test('profile form leaves optional values empty and saves no measurement command on rendering',()=>{keepTrees([]);const html=renderToStaticMarkup(<TreeProfileForm garden={garden} position={{row:2,col:3,zoneId:'zone-b'}} onClose={()=>{}} onSaved={()=>{}}/>);assert.match(html,/B·H2C3/);assert.match(html,/Chỉ tạo hồ sơ, chưa gửi lệnh đo/);assert.doesNotMatch(html,/value="7.5"|value="6.0"|value="12"/);assert.equal(roomStorageService.getTreeLocations(garden.id).length,0);});
test('garden lime, not legacy tree lime, controls pending status',()=>{const now=Date.parse('2026-10-20T12:00:00+07:00'),t={...tree,liming:{applied:true,lastDate:'2026-09-30',amountKg:1}};assert.equal(treeLimeEvent(garden.id,t),null);assert.equal(treeLimePending({...garden,limingHistory:{status:'applied',appliedOn:'2026-09-30'}},t,now),true);assert.equal(treeLimePending({...garden,limingHistory:{status:'never'}},t,now),false);});
test('tree uses garden lime and texture; only growth stage remains per tree',()=>{const g={...garden,soilTexture:'clay' as const,limingHistory:{status:'applied' as const,appliedOn:'2026-10-01'}};const t={...tree,liming:{applied:false},soilTexture:'sand' as const,stage:'nuoi_trai' as const};assert.equal(effectiveTreeGarden(g,t).limingHistory?.status,'applied');assert.equal(effectiveTreeGarden(g,t).soilTexture,'clay');assert.equal(effectiveTreeGarden(g,t).careProfile?.stage,'nuoi_trai');const event={id:'g',gardenId:g.id,type:'lime' as const,occurredAt:1,createdAt:1};assert.deepEqual(treeEvaluationEvents(t,[event,{...event,id:'old',treeId:t.id}]),[event]);});
test('old tree lime no longer generates per-tree care events',()=>{keepTrees([{...tree,liming:{applied:true,lastDate:'2026-10-01'}}]);assert.equal(careEventsForGarden({...garden,limingHistory:{status:'never'}}).filter(e=>e.type==='lime').length,0);});
test('backup roundtrip preserves zones, absent profile numbers, real zero and original score/time',()=>{keepTrees([{...tree,height:0}]);const at=Date.parse('2026-10-19T08:00:00+07:00');store.set('room_measurements',JSON.stringify([{id:'unit-history',gardenId:garden.id,spotId:tree.id,locationName:'B·H2C3',timestamp:at,dayStr:'19/10/2026',timeStr:'08:00',sessionName:'Sáng',ph:6,ec:.1,moisture:40,temperature:28,crs:23,crsVersion:'rule-2',syncedToCloud:false}]));const backup=parseGardenBackup(JSON.stringify(createGardenBackup(garden)));assert.deepEqual(backup.garden.zones,zones);assert.equal(backup.trees[0].treeAge,undefined);assert.equal(backup.trees[0].height,0);assert.equal(backup.measurements[0].timestamp,at);assert.equal(backup.measurements[0].crs,23);assert.equal(backup.measurements[0].crsVersion,'rule-2');const bad=JSON.parse(JSON.stringify(backup));bad.trees[0].height=-1;assert.throws(()=>parseGardenBackup(JSON.stringify(bad)));});
test('malformed optional profile values are rejected, not turned into defaults',()=>{for(const liming of [{applied:'yes'},{applied:true,amountKg:-1},{applied:true,lastDate:'2026-02-30'}])assert.ok(validateTreeExtension({...tree,liming} as any));assert.ok(validateTreeExtension({...tree,soilTexture:'guess'} as any));assert.ok(validateTreeExtension({...tree,stage:'other'} as any));});
test('CRS context sends only the chosen tree; sensor zeros and null CRS are preserved',()=>{keepTrees([tree,{...tree,id:'other-tree',name:'OTHER_SECRET_TREE'}]);const base={id:'mine',gardenId:garden.id,spotId:tree.id,timestamp:Date.now()-1000,locationName:tree.name,dayStr:'20/10/2026',timeStr:'12:00',sessionName:'Trưa',ph:6,ec:0,moisture:40,temperature:28,crs:null,crsVersion:PH_INDEX_VERSION,indexVersion:PH_INDEX_VERSION,phIndex:preparePhIndex(6,garden),syncedToCloud:false,simulated:false};store.set('room_measurements',JSON.stringify([base,{...base,id:'other',spotId:'other-tree',notes:'OTHER_SECRET_TREE'},{...base,id:'outside',gardenId:'another-garden',spotId:tree.id}]));const context=readTreeCRSContext(garden,tree.id);assert.equal(context.readings.length,1);assert.equal(context.readings[0].ec,0);assert.equal(context.readings[0].crs,null);const prompt=buildTreeCRSContext('Giải thích',context);assert.doesNotMatch(prompt,/OTHER_SECRET_TREE|another-garden/);assert.match(prompt,/newCRS/);assert.throws(()=>readTreeCRSContext({...garden,id:'another-garden'},tree.id));});

test('generic add chooses an empty cell and never overwrites an occupied row/col in another zone',()=>{
 const g={...garden,zones:[{...zones[0],rows:1,cols:1},{...zones[1],rows:1,cols:1}]};
 const a={...tree,zoneId:'zone-a',row:1,col:1};
 assert.deepEqual(firstEmptyTreePosition(g,[a]),{row:1,col:1,zoneId:'zone-b'});
 assert.equal(firstEmptyTreePosition(g,[a,{...a,id:'b',zoneId:'zone-b'}]),undefined);
});
test('tree detail inputs reject other trees, gardens and simulated rows without changing originals',()=>{
 const mine={id:'one',gardenId:garden.id,spotId:tree.id,timestamp:100,crs:null};
 const rows=[mine,{...mine,id:'two',gardenId:'other'},{...mine,id:'three',spotId:'other'},{...mine,id:'demo-unit',simulated:true}];
 assert.deepEqual(scopedTreeMeasurements(rows,garden.id,tree.id),[mine]);assert.equal(rows.length,4);assert.equal(mine.crs,null);
});

test('large grid mounts a bounded window while keeping original row/column addresses',()=>{
 const large={...garden,zones:undefined,gridRows:99,gridCols:99};
 const html=renderToStaticMarkup(<GardenGrid garden={large} trees={[]} records={[]} onAdd={()=>{}} onSelect={()=>{}}/>);
 assert.equal((html.match(/aria-label="Thêm cây /g)||[]).length,96);
 assert.match(html,/Hàng sau/);assert.match(html,/Cột sau/);assert.match(html,/Thêm cây H12C8/);
});

test('login offers authentication before garden creation or selection',()=>{
 const html=renderToStaticMarkup(<LoginView onLoginSuccess={()=>{}}/>);
 assert.match(html,/data-page="login"/);
 assert.match(html,/>Đăng nhập bằng Google/);
 assert.match(html,/>Tiếp tục với chế độ khách/);
 assert.doesNotMatch(html,/<button[^>]*>[^<]*(Tạo vườn|Chọn vườn)/);
});
test('management URLs retain tree and garden scope, and grid return clears workspace',()=>{
 const base=new URL('http://localhost/?welcome=1');
 const crs=new URL(workspaceUrl(base,garden.id,tree.id,'crs'),base);
 assert.equal(workspaceFromUrl(crs,garden.id,tree.id),'crs');
 assert.equal(crs.searchParams.has('welcome'),false);
 assert.equal(workspaceFromUrl(crs,'another-garden',tree.id),'summary');
 assert.equal(workspaceFromUrl(crs,garden.id,'another-tree'),'summary');
 const care=new URL(workspaceUrl(crs,garden.id,tree.id,'care'),base);
 assert.equal(workspaceFromUrl(care,garden.id,tree.id),'care');
 const summary=new URL(workspaceUrl(care,garden.id,tree.id,'summary'),base);
 assert.equal(workspaceFromUrl(summary,garden.id,tree.id),'summary');
 const grid=new URL(gardenGridUrl(care,garden.id),base);
 assert.equal(grid.searchParams.get('garden'),garden.id);
 assert.equal(grid.searchParams.has('tree'),false);
 assert.equal(grid.searchParams.has('workspace'),false);
});

test('step-by-step guidance is reachable from a tree and management overview',()=>{
 keepTrees();
 const noop=()=>{};
 const summary=renderToStaticMarkup(<TreeDetailView garden={garden} tree={tree} measurements={[]} onEdit={noop} onMeasure={noop}/>);
 assert.match(summary,/Hướng dẫn chăm sóc cây này/);
 assert.ok(summary.indexOf('tree-solutions')<summary.indexOf('Mở trang quản lý CRS'));
 for(const mode of ['care','crs'] as const){
  const html=renderToStaticMarkup(<GardenWorkspaceView garden={garden} mode={mode} initialTreeId={tree.id} onBack={noop} onOpenGarden={noop}/>);
  assert.doesNotMatch(html,/Xem hướng dẫn chăm sóc theo cây/);
  assert.match(html,/>Kết quả<.*>Giải pháp<.*>Đồ thị</);
  assert.match(html,/aria-controls="tree-step-guidance"/);
 }
 const base=new URL('http://localhost/');
 const url=new URL(workspaceUrl(base,garden.id,tree.id,'solutions'),base);
 assert.equal(workspaceFromUrl(url,garden.id,tree.id),'solutions');
 assert.equal(workspaceFromUrl(url,garden.id,'another-tree'),'summary');
 Object.assign(window,{location:{href:url.href}});
 const html=renderToStaticMarkup(<TreeDetailView garden={garden} tree={tree} measurements={[]} onEdit={noop} onMeasure={noop}/>);
 assert.match(html,/data-tree-page="solutions"/);
 assert.match(html,/Hướng dẫn chăm sóc cây/);
 assert.match(html,/Về cây/);
});
test('CRS and care each render a separate management page, without summary or dialog',()=>{
 for(const [workspace,label] of [['crs','Trang quản lý CRS'],['care','Trang quản lý vườn']]){
  Object.assign(window,{location:{href:`http://localhost/?garden=${garden.id}&tree=${tree.id}&workspace=${workspace}`}});
  const html=renderToStaticMarkup(<TreeDetailView garden={garden} tree={tree} measurements={[]} onEdit={()=>{}} onMeasure={()=>{}}/>);
  assert.ok(html.includes(`aria-label="${label}"`));
  assert.ok(html.includes(`data-tree-page="${workspace}"`));
  assert.match(html,/Về cây/);assert.doesNotMatch(html,/Hai trang quản lý/);assert.ok(html.includes(`data-management-expanded="${workspace}"`));
  assert.doesNotMatch(html,/<dialog|data-tree-page="summary"|Đo ngay/);
 }
});

test('shared homepage restores the CRS and care cards and quick actions',()=>{
 const noop=()=>{};
 const html=renderToStaticMarkup(<TodayTab garden={garden} onOpenGarden={noop} onMeasure={noop} onPhoto={noop} onAssistant={noop} onOpenCRS={noop} onOpenCare={noop}/>);
 assert.match(html,/Hôm nay làm gì/);assert.match(html,/data-guide="home-crs"/);
 assert.match(html,/data-guide="home-care"/);assert.match(html,/Đo đất/);assert.match(html,/Hỏi trợ lý/);
 assert.doesNotMatch(html,/data-dss-metric=/);
});
test('home management entries open a page before tree selection, without inventing a tree',()=>{
 const noop=()=>{};
 for(const mode of ['crs','care'] as const){
  const empty=renderToStaticMarkup(<GardenWorkspaceView garden={garden} mode={mode} onBack={noop} onOpenGarden={noop}/>);
  assert.match(empty,/aria-label="Về trang chủ"/);assert.match(empty,/Vườn chưa có cây/);
  keepTrees();
  const choose=renderToStaticMarkup(<GardenWorkspaceView garden={garden} mode={mode} onBack={noop} onOpenGarden={noop}/>);
  assert.match(choose,/Toàn vườn/);assert.ok(choose.includes(`<option value="${tree.id}">${tree.name}</option>`));
  assert.doesNotMatch(choose,/CRS mới:|Công thức đang chờ/);
  keepTrees([]);
 }
});

test('header keeps one garden picker and compact controls when the sheet is open',()=>{
 const noop=()=>{};
 const html=renderToStaticMarkup(<Header currentGarden={garden} choosingGarden userProfile={null} onLogout={noop} onResetApp={noop} onChooseGarden={noop} onSimulator={noop}/>);
 assert.ok(html.includes(garden.name));assert.match(html,/Chọn vườn/);assert.match(html,/Simulator/);assert.match(html,/aria-expanded="true"/);
 assert.doesNotMatch(html,/Đổi vườn|Chưa nhận số đo mới/);
});
test('dedicated garden chooser displays the actual number of gardens and creation entry',()=>{
 const noop=()=>{};
 const empty=renderToStaticMarkup(<GardenChooser gardens={[]} onSelect={noop} onCreate={noop} onHelp={noop}/>);
 assert.match(empty,/0 vườn/);assert.match(empty,/Tạo vườn/);
 const two=renderToStaticMarkup(<GardenChooser gardens={[garden,{...garden,id:'second',name:'Vườn thứ hai'}]} onSelect={noop} onCreate={noop} onHelp={noop}/>);
 assert.match(two,/2 vườn/);assert.match(two,/Vườn thứ hai/);
 assert.doesNotMatch(two,/garden-menu|Điều hướng chính/);
});

test('home summaries use the latest real reading of an existing tree in this garden only',()=>{
 const a={id:'real',gardenId:garden.id,spotId:tree.id,timestamp:1000,crs:null,ph:6,ec:0,moisture:40,temperature:28,n:0,p:null,k:undefined};
 const rows=[a,{...a,id:'foreign',gardenId:'secret',timestamp:9000},{...a,id:'stale-tree',spotId:'deleted',timestamp:8000},{...a,id:'demo-fake',timestamp:7000}];
 assert.equal(latestHomeReading(rows as any,garden.id,[tree.id]),a);
 assert.equal(latestHomeReading(rows as any,garden.id,[]),undefined);
 assert.equal(homeMetricText('n',0),'0');assert.equal(homeMetricText('ec',0),'0');
 assert.equal(homeMetricText('ph',15),'—');assert.equal(homeMetricText('n',-1),'—');
 assert.equal(homeMetricText('p',null),'—');assert.equal(homeMetricText('k',NaN),'—');
 assert.equal(homeMetricText('temp',-2),'-2');
 const html=renderToStaticMarkup(<HomeManagementCards reading={a as any} onCRS={()=>{}} onCare={()=>{}}/>);
 assert.match(html,/Lần đo gần nhất/);assert.match(html,/Chưa có số liệu/);assert.match(html,/N 0/);
 assert.doesNotMatch(html,/foreign|secret|deleted|demo-fake/);
});
test('care assistant context excludes CRS, other trees, other gardens and foreign history',()=>{
 keepTrees([tree,{...tree,id:'other-tree',name:'OTHER_SECRET_TREE'}]);
 const a={id:'care-reading',gardenId:garden.id,spotId:tree.id,timestamp:Date.now()-1000,ph:6,ec:0,moisture:40,temperature:28,n:0,p:null,k:null,crs:70,crsVersion:'old',syncedToCloud:false,dayStr:'20/10/2026',timeStr:'12:00',sessionName:'Trưa',locationName:tree.name};
 store.set('room_measurements',JSON.stringify([a,{...a,id:'other',spotId:'other-tree',notes:'OTHER_SECRET_TREE'},{...a,id:'outside',gardenId:'SECRET_GARDEN'}]));
 const care=readTreeCareAssistantContext(garden,tree.id),crs=readTreeCRSContext(garden,tree.id);
 assert.equal(care.module,'care');assert.equal(care.readings.length,1);assert.equal(care.readings[0].n,0);
 assert.equal(care.readings[0].p,null);assert.equal('crs' in care.readings[0],false);
 assert.equal(crs.readings[0].crs,70);assert.equal('n' in crs.readings[0],false);
 assert.doesNotMatch(buildTreeCareAssistantContext('Chăm sóc',care),/OTHER_SECRET_TREE|SECRET_GARDEN/);
 assert.throws(()=>readTreeCareAssistantContext({...garden,id:'other-garden'},tree.id));
});
test('two module assistants have distinct composers and contextual assistant navigation',()=>{
 const crs=renderToStaticMarkup(<TreeCRSAssistant garden={garden} tree={tree}/>),care=renderToStaticMarkup(<TreeCareAssistant garden={garden} tree={tree}/>);
 assert.match(crs,/Hỏi về CRS của cây/);assert.doesNotMatch(crs,/Hỏi chăm sóc cây/);
 assert.match(care,/Hỏi chăm sóc cây/);assert.doesNotMatch(care,/Hỏi về CRS của cây/);
 const nav=renderToStaticMarkup(<BottomNav activeTab="care_management" assistantActive onTabChange={()=>{}}/>);
 assert.match(nav,/data-guide="nav-ai_assistant" aria-current="page"/);
});

test('care questions about CRS are routed to CRS without merging chat histories or inventing doses',async()=>{
 keepTrees();
 const foreign=[{id:'secret',sender:'user' as const,text:'PRIVATE_OTHER_CHAT',timestamp:1}];
 const redirect=await sendTreeCareMessage('Tính CRS giúp tôi',foreign,garden,tree.id);
 assert.match(redirect,/Trợ lý CRS/);assert.doesNotMatch(redirect,/PRIVATE_OTHER_CHAT/);
 const dose=await sendTreeCareMessage('Cho liều phân',foreign,garden,tree.id);
 assert.match(dose,/Không tự suy liều/);assert.doesNotMatch(dose,/PRIVATE_OTHER_CHAT/);
 const scope=await sendTreeCRSMessage('Đổi cây khác',foreign,garden,tree.id);
 assert.match(scope,/Chọn đúng cây trong trang CRS/);assert.doesNotMatch(scope,/PRIVATE_OTHER_CHAT|Trợ lý chung/);
});

test('sourced metric references classify all 7 metrics including NPK and expose cited sources in details',()=>{
 const reading={id:'m1',gardenId:garden.id,spotId:tree.id,timestamp:Date.now()-1000,ph:6.1,ec:1.2,moisture:58.3,temperature:28.8,n:40,p:20,k:90,crs:null,syncedToCloud:false,dayStr:'18/11',timeStr:'08:00',sessionName:'Sáng' as const,locationName:tree.name};
 const overviewHtml=renderToStaticMarkup(<GardenOverviewPanel garden={garden} mode="care" records={[reading]}/>);
 assert.match(overviewHtml,/aria-haspopup="dialog"/);
 assert.match(overviewHtml,/Xem lý do và việc nên làm/);
 assert.equal((overviewHtml.match(/>TRONG MỨC<\/span>/g)||[]).length,7);
 const moistureHtml=renderToStaticMarkup(<MetricReadingDetails metric="moisture" value={58.3} scope={`Toàn vườn · ${garden.name}`} onClose={()=>{}} onChart={()=>{}}/>);
 assert.match(moistureHtml,/TRONG MỨC/);
 assert.match(moistureHtml,/Khoảng tham khảo: 45–85 %/);
 assert.match(moistureHtml,/Nguồn:.*QĐ 1899/);
 assert.match(moistureHtml,/Nguồn:.*Research on Crops/);
 const moistureHigh=renderToStaticMarkup(<MetricReadingDetails metric="moisture" value={90} scope={`Toàn vườn · ${garden.name}`} onClose={()=>{}} onChart={()=>{}}/>);
 assert.match(moistureHigh,/VƯỢT MỨC/);
 assert.match(moistureHigh,/thối rễ/);
 const tempHtml=renderToStaticMarkup(<MetricReadingDetails metric="temp" value={28.8} scope={`Toàn vườn · ${garden.name}`} onClose={()=>{}} onChart={()=>{}}/>);
 assert.match(tempHtml,/Khoảng tham khảo: 22–32 °C/);
 assert.match(tempHtml,/Nguồn:.*VietGAP/);
 const ecHigh=renderToStaticMarkup(<MetricReadingDetails metric="ec" value={1.8} scope={`Toàn vườn · ${garden.name}`} onClose={()=>{}} onChart={()=>{}}/>);
 assert.match(ecHigh,/VƯỢT MỨC/);
 assert.match(ecHigh,/Khoảng tham khảo: 0,2–1,5 dS\/m/);
 assert.match(ecHigh,/Nguồn:.*SOFRI/);
 assert.match(ecHigh,/Nguồn:.*FAO/);
 assert.match(ecHigh,/Nguồn:.*Acosta/);
 const nHtml=renderToStaticMarkup(<MetricReadingDetails metric="n" value={40} scope={`Toàn vườn · ${garden.name}`} onClose={()=>{}} onChart={()=>{}}/>);
 assert.match(nHtml,/TRONG MỨC/);
 assert.match(nHtml,/Khoảng tham khảo: 30–120/);
 assert.match(nHtml,/R² = 0,05–0,24/);
 assert.match(nHtml,/Nguồn:.*Plants 14, 1185/);
 assert.match(nHtml,/Nguồn:.*Baldi/);
 const pLow=renderToStaticMarkup(<MetricReadingDetails metric="p" value={5} scope={`Toàn vườn · ${garden.name}`} onClose={()=>{}} onChart={()=>{}}/>);
 assert.match(pLow,/DƯỚI MỨC/);
 assert.match(pLow,/Khoảng tham khảo: 10–60/);
 assert.match(pLow,/Nguồn:.*JAD 24\(3\)/);
 assert.match(pLow,/Nguồn:.*NSW DPI/);
 const kHigh=renderToStaticMarkup(<MetricReadingDetails metric="k" value={250} scope={`Toàn vườn · ${garden.name}`} onClose={()=>{}} onChart={()=>{}}/>);
 assert.match(kHigh,/VƯỢT MỨC/);
 assert.match(kHigh,/Khoảng tham khảo: 60–200/);
 assert.match(kHigh,/Nguồn:.*DRIS/);
 assert.match(kHigh,/Nguồn:.*Acosta/);
});

test('provisioned username/password login maps demo123 cleanly and tree form prioritizes tree size',()=>{
 assert.equal(usernameToFirebaseEmail('demo123'),'demo123@cdguard.app');
 assert.equal(usernameToFirebaseEmail('nongdan@test.vn'),'nongdan@test.vn');
 const loginHtml=renderToStaticMarkup(<LoginView onLoginSuccess={()=>{}}/>);
 assert.match(loginHtml,/demo123/);
 assert.match(loginHtml,/Tên đăng nhập/);
 assert.match(loginHtml,/Mật khẩu/);
 const treeHtml=renderToStaticMarkup(<TreeProfileForm garden={garden} onClose={()=>{}} onSaved={()=>{}}/>);
 assert.match(treeHtml,/Chiều cao cây \(m\)/);
 assert.match(treeHtml,/Đường kính tán \(m\)/);
 assert.doesNotMatch(treeHtml,/Tuổi cây|name="age"/);
});
