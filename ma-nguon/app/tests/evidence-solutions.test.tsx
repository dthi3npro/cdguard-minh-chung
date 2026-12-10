import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import type {Garden} from '../src/types';
import type {DetailedMeasurement,TreeLocation} from '../src/services/roomStorageService';
import {buildActionableCrsRemediation,buildEvidencePlan,evidenceReadingPoints,evidenceTaskSources,priorityEvidencePoints,RESEARCH_EVIDENCE,crsAfterCareStep} from '../src/services/evidenceSolutions';
import {fieldJournal,type FieldNote} from '../src/services/fieldJournalService';
import {meterPhMethod,paperPhMethod} from '../src/services/manualPhStorage';
import {buildChatContext,contextualFollowupReply} from '../src/services/chatContextBuilder';
import {EvidenceSolutionsPanel,solutionFollowUp} from '../src/components/EvidenceSolutionsPanel';
import {TreeSoilCareChecklist} from '../src/components/TreeSoilCareChecklist';
import {RecheckResultCard} from '../src/components/RecheckResultCard';
import {SOLUTION_FORBIDDEN} from '../src/services/solutionDecision';
import {CD_MODEL,crsFromPH} from '../src/utils/cdResearchModel';
import {KB_SOURCES} from '../src/services/knowledgeProtocolSelector';

const now=Date.UTC(2026,10,10,8);
const garden={id:'fixture-garden',name:'Vườn kiểm thử',crop:'sầu riêng',soilType:'Đất phèn',soilTexture:'silty_clay',limingHistory:{status:'unknown'}} as Garden;
const reading={id:'sensor-fixture',gardenId:garden.id,spotId:'tree-1',locationName:'Cây kiểm thử',deviceId:'fixture-01',timestamp:now-1000,ph:5,ec:0.4,moisture:32,temperature:29,n:20,p:15,k:80,nutrientSources:{n:'sensor',p:'sensor',k:'sensor'},simulated:false,crs:81,crsVersion:'legacy'} as DetailedMeasurement;
const previous={...reading,id:'sensor-previous',timestamp:now-2000,ec:0.2,moisture:40,temperature:28,n:22,p:15,k:70};

test('the recheck card shows pH and CRS from the previous comparable measurement and the recheck (Kết quả CRS)',()=>{
 const tree={id:reading.spotId,name:'Cây 09'} as TreeLocation;
 const orchard={...garden,limingHistory:{status:'never' as const}};
 const after={...reading,corner:2 as const,ph:6.5};
 const before={...previous,corner:2 as const,ph:5.2};
 const wrongCorner={...before,id:'other-corner',timestamp:now-1500,corner:3 as const,ph:7};
 const wrongMethod={...before,id:'paper',timestamp:now-1600,manualMethod:paperPhMethod,ph:6};
 const render=(prior:DetailedMeasurement)=>renderToStaticMarkup(<RecheckResultCard garden={orchard} tree={tree} records={[after,wrongCorner,wrongMethod,prior]} now={now}/>);
 assert.match(render(before),/Kết quả đo lại.*5,2.*6,5.*32,61.*14,75.*Giảm 17,86 điểm/s);
 assert.doesNotMatch(render({...before,ph:4}),/Giảm \d.* điểm CRS/);
 const solution=renderToStaticMarkup(<EvidenceSolutionsPanel garden={orchard} tree={tree} reading={after} records={[after,wrongCorner,wrongMethod,before]} preferredCorner={2} now={now}/>);
 assert.doesNotMatch(solution,/Kết quả đo lại/);
});

test('month comparison uses the same point and method, preserves neutral and worsening outcomes',()=>{
 const orchard={...garden,limingHistory:{status:'never' as const}};
 const day=86_400_000, elapsed=now-day;
 const tree={id:reading.spotId,name:'Cây thử'} as TreeLocation;
 const baseline={...reading,id:'day-0',corner:2 as const,ph:5.2,timestamp:elapsed-30*day};
 const weekly={...baseline,id:'day-23',ph:5.3,timestamp:elapsed-7*day};
 const wrongPoint={...baseline,id:'wrong-point',ph:6.7,corner:3 as const};
 const wrongMethod={...baseline,id:'wrong-method',ph:6.7,manualMethod:paperPhMethod};
 const synthetic={...baseline,id:'synthetic',ph:6.7,synthetic:true};
 const history=[weekly,wrongPoint,wrongMethod,synthetic,baseline];
 for(const [ph,direction] of [[5.8,'Giảm'],[5.2,'CRS giữ nguyên'],[5.0,'Tăng']] as const){
  const after={...baseline,id:'day-30',ph,timestamp:elapsed};
  const result=buildActionableCrsRemediation(orchard,tree,after,history,now,[],true)?.recheck;
  assert.equal(result?.days,30);
  assert.equal(result?.beforePh,5.2);
  assert.equal(result?.deltaCrs,Number((crsFromPH(ph)!-crsFromPH(5.2)!).toFixed(2)));
  const html=renderToStaticMarkup(<RecheckResultCard garden={orchard} tree={tree} records={[after,...history]} now={now}/>);
  assert.match(html,new RegExp(`30 ngày.*${direction}`,'s'));
 }
});

test('recorded care anchors the recheck and provides the next action only for the same point',t=>{
 const tree={id:reading.spotId,name:'Cây 09'} as TreeLocation;
 const after={...reading,corner:2 as const,ph:4.8};
 const baseline={...previous,corner:2 as const,ph:4.6,timestamp:now-5000};
 const intermediate={...baseline,id:'intermediate',ph:4.7,timestamp:now-2000};
 const note:FieldNote={id:'care',treeId:tree.id,gardenId:garden.id,text:'Đã bón vôi',createdAt:now-4000,
  solutionAction:{readingId:baseline.id,kind:'lime'}};
 const otherCorner={...baseline,id:'other',corner:3 as const};
 const ignored={...note,id:'ignore',solutionAction:{...note.solutionAction!,readingId:otherCorner.id}};
 const plan=buildActionableCrsRemediation(garden,tree,after,[baseline,intermediate,otherCorner],now,[ignored,note])!;
 assert.equal(plan.loggedCare?.solutionAction?.kind,'lime');
 assert.equal(plan.recheck?.beforePh,4.6);
 assert.match(crsAfterCareStep('lime',false,plan.recheck?.afterCrs??null,false),/Khoan bón thêm/);
 const unmatched=buildActionableCrsRemediation(garden,tree,after,[baseline,intermediate,otherCorner],now,[ignored])!;
 assert.equal(unmatched.loggedCare,undefined);
 t.mock.method(fieldJournal,'listNotes',()=>[note]);
 const next=renderToStaticMarkup(<EvidenceSolutionsPanel garden={garden} tree={tree} reading={after} records={[after,baseline,intermediate]} preferredCorner={2} now={now}/>);
 assert.match(next,/Theo dõi đợt vôi đã bón.*Đã ghi:.*Bón vôi/s);
 assert.doesNotMatch(next,/Rải [\d,]+ kg|Chuẩn bị cải tạo/);
});

test('the three-step timeline uses fresh scoped readings and a calculated pH target',()=>{
 const tree={id:reading.spotId,stage:'sau_thu_hoach',canopyWidth:4} as TreeLocation;
 const orchard={...garden,limingHistory:{status:'never' as const}};
 const row={...reading,corner:2 as const,ph:5.2};
 const prior={...previous,corner:2 as const,ph:4.7};
 const plan=buildActionableCrsRemediation(orchard,tree,row,[prior,{...prior,corner:1,ph:5.1}],now)!;
 assert.equal(plan.stale,false);
 assert.equal(plan.candidate,false);
 assert.equal(buildActionableCrsRemediation(orchard,tree,{...row,ph:4.8},[],now)?.candidate,true);
 assert.equal(plan.reviewDays,35);
 assert.ok(plan.targetCrs!==null&&plan.targetCrs<25);
 assert.equal(plan.targetCrs,crsFromPH(plan.targetPh!));
 assert.match(plan.comparison!,/4,7 → 5,2/);
 assert.equal(buildActionableCrsRemediation(orchard,tree,{...row,spotId:'other'},[],now),null);
 assert.equal(buildActionableCrsRemediation(orchard,tree,{...row,ec:0},[],now),null);
 const after=buildActionableCrsRemediation({...orchard,limingHistory:{status:'applied',appliedOn:'2026-11-10'}},tree,row,[],now)!;
 assert.equal(after.stale,true);
 assert.equal(after.candidate,false);
 assert.equal(buildActionableCrsRemediation(orchard,tree,{...row,timestamp:now-8*86400000},[],now)?.stale,true);
 const oldHigher={...prior,corner:1 as const,timestamp:now-8*86400000};
 assert.equal(priorityEvidencePoints(evidenceReadingPoints(orchard,tree.id,[row,oldHigher],now,[]),now)[0].reading.id,row.id);
});

test('the solution screen picks one action from pH, stage and moisture',()=>{
 const tree={id:reading.spotId,name:'Cây 09',stage:'nuoi_trai'} as TreeLocation;
 const render=(ph:number,ec:number,moisture:number)=>renderToStaticMarkup(
  <EvidenceSolutionsPanel garden={garden} tree={tree} reading={{...reading,corner:2,ph,ec,moisture}} now={now}/>);
 const acid=render(4.28,0.4,50);
 assert.match(acid,/Bảo vệ rễ khi cây đang nuôi trái.*pH 4,28/s);
 assert.doesNotMatch(acid,/Lưu lịch hẹn đo lại|Ngày 0–3/);
 const balanced=render(5.81,0.78,35.6);
 assert.match(balanced,/pH phù hợp · duy trì.*Không bón thêm vôi/s);
 assert.doesNotMatch(balanced,/Chăm sóc đất tối ưu cho cây này/);
 const saline=render(5.81,1.78,35.6);
 assert.match(saline,/data-solution-case="salinity"/);
 assert.doesNotMatch(saline,/data-solution-dose|Lượng vôi dự kiến/);
 assert.match(saline,/data-solution-step/);
 assert.doesNotMatch(saline,/<dialog\b|aria-haspopup="dialog"/);
 const alkaline=render(7.25,0.4,55);
 assert.match(alkaline,/pH cao · ngừng bón vôi.*Ngừng bón vôi và dolomite/s);
 for(const html of [acid,balanced,alkaline]){
  const text=html.replace(/<[^>]+>/g,' ');
  assert.doesNotMatch(text.slice(0,text.indexOf('Căn cứ')),SOLUTION_FORBIDDEN);
  assert.equal((html.match(/aria-label="Việc ưu tiên"/g)||[]).length,1);
 }
});

test('remediation selects different actions from garden lime history and keeps tree context',()=>{
 const plans=(['never','applied','unknown'] as const).map(status=>buildEvidencePlan({...garden,limingHistory:{status,product:'Dolomite',appliedOn:'2026-11-01'}},{...reading,ph:4.55,corner:2},[],now));
 const acid=plans.map(p=>p.tasks.find(t=>t.id==='acid-soil'||t.id==='ph-recent-lime')!);
 assert.equal(new Set(acid.map(t=>t.title)).size,3);
 for(const task of acid){
  assert.match(task.reason,/Cây kiểm thử/);assert.match(task.reason,/4,55/);
  assert.match(task.reason,/góc 2/i);assert.ok(task.references?.every(s=>s.url.startsWith('https://')));
 }
 for(const task of [acid[0],acid[2]]){assert.ok(task.outcome);assert.ok(task.protocolVersion);}
 assert.match(acid[1].steps.join(' '),/vùng đã rải vôi.*Khoan bón thêm/s);
 assert.match(acid[2].steps.join(' '),/Không cộng thêm/);
 assert.ok(plans[0].tasks.some(t=>t.id==='cd-input-control'&&t.period==='today'));
 assert.ok(plans[0].tasks.some(t=>t.id==='cd-organic-soil'&&t.period==='week'));
 const other=buildEvidencePlan(garden,{...reading,spotId:'tree-2',locationName:'Cây B',ph:4.55},[],now);
 assert.match(other.tasks.find(t=>t.id==='acid-soil')!.reason,/Cây B/);
 assert.doesNotMatch(other.tasks.find(t=>t.id==='acid-soil')!.reason,/Cây kiểm thử/);
});

test('current CRS uses the existing model; plan is read-only and keeps saved scores',()=>{
 const before=JSON.stringify({garden,reading});
 const p=buildEvidencePlan(garden,reading,[],now);
 assert.equal(p.modelVersion,CD_MODEL.version);assert.equal(p.crs,crsFromPH(reading.ph));
 assert.equal(p.state,'ready');assert.ok(p.tasks.some(t=>t.id==='acid-soil'));
 assert.equal(JSON.stringify({garden,reading}),before);assert.equal(reading.crs,81);
});
test('all seven inputs contribute as observations without changing CRS or inventing NPK thresholds',()=>{
 const p=buildEvidencePlan(garden,reading,[previous],now);
 assert.ok(p.tasks.some(t=>t.id==='ec-change'));assert.ok(p.tasks.some(t=>t.id==='water-check'));
 assert.ok(p.tasks.some(t=>t.id==='temperature-check'));assert.ok(p.tasks.some(t=>t.id==='nutrients-check'));
 assert.equal(p.crs,buildEvidencePlan(garden,{...reading,ec:2,n:900,p:800,k:700},[],now).crs);
 assert.doesNotMatch(p.tasks.map(t=>t.reason).join(' '),/thiếu đạm|thừa lân|thiếu kali/);
});
test('lime and texture are read from garden only; missing/never/applied differ',()=>{
 const legacyTreeFields={...reading,liming:{applied:true,amountKg:500},soilTexture:'sand'};
 const unknown=buildEvidencePlan(garden,legacyTreeFields,[],now);
 const applied=buildEvidencePlan({...garden,limingHistory:{status:'applied',product:'Vôi đã ghi',amountPerTreeKg:1.5}},reading,[],now);
 const never=buildEvidencePlan({...garden,limingHistory:{status:'never'}},reading,[],now);
 assert.equal(unknown.soilTexture,'silty_clay');assert.equal(unknown.liming.status,'unknown');
 assert.ok(unknown.tasks.some(t=>t.id==='lime-history'));assert.ok(applied.tasks.some(t=>t.id==='lime-response'));
 assert.equal(never.liming.status,'never');assert.equal(applied.crs,unknown.crs);
 assert.equal(applied.liming.amount,null);assert.equal(applied.liming.unit,undefined);
});
test('high pH stops further liming to raise pH, using the existing sourced target',()=>{
 const p=buildEvidencePlan(garden,{...reading,ph:7},[],now);
 assert.ok(p.tasks.some(t=>t.id==='high-ph'&&/Không bón thêm vôi/.test(t.title)));
 assert.ok(!p.tasks.some(t=>t.id==='acid-soil'));
});
test('missing, simulated, foreign-tree, future, lab and out-of-domain measurements do not create a Cd treatment plan',()=>{
 assert.equal(buildEvidencePlan(garden,undefined,[],now).state,'no_reading');
 for(const r of [{...reading,simulated:true},{...reading,gardenId:'other'},{...reading,timestamp:now+100000},{...reading,researchSource:{datasetId:'lab'} as any}]){
  const p=buildEvidencePlan(garden,r,[],now);assert.equal(p.state,'check_reading');assert.equal(p.crs,null);
 }
 const outside=buildEvidencePlan(garden,{...reading,ph:3.94},[],now);
 assert.equal(outside.state,'check_reading');assert.equal(outside.crs,null);
 assert.ok(!outside.tasks.some(t=>t.id==='cd-confirmation'));
});
test('manual pH with null channels stays blank; no garden cache or zero fills missing channels',()=>{
 const p=buildEvidencePlan({...garden,ec:99,moisture:99,temperature:99},{...reading,ec:null,moisture:null,temperature:null,n:null,p:null,k:null} as any,[],now);
 assert.equal(p.metrics.ec,null);assert.equal(p.metrics.moisture,null);assert.equal(p.metrics.n,null);
 assert.equal(p.crs,crsFromPH(reading.ph));
});
test('comparison never crosses garden/tree/device, future/undated or simulated sources',()=>{
 for(const r of [{...previous,gardenId:'foreign'},{...previous,spotId:'tree-2'},{...previous,deviceId:'other'},{...previous,simulated:true},{...previous,timestamp:0},{...previous,timestamp:now+1000}]){
  const p=buildEvidencePlan(garden,reading,[r],now);assert.equal(p.comparedReadingId,null);assert.ok(!p.tasks.some(t=>t.id==='ec-change'));
 }
});
test('each selected task has reviewed sources; reference rates cannot become automatic doses',()=>{
 const p=buildEvidencePlan(garden,reading,[previous],now);
 assert.ok(RESEARCH_EVIDENCE.length>=10);
 for(const t of p.tasks){assert.ok(t.sourceIds.length);for(const id of t.sourceIds)assert.ok(RESEARCH_EVIDENCE.some(e=>e.id===id&&e.review!=='awaiting_review')||KB_SOURCES.some(s=>s.sourceId===id));}
 for(const e of RESEARCH_EVIDENCE)assert.equal(e.automaticRate,null);
 assert.ok(RESEARCH_EVIDENCE.some(e=>e.id==='fertilizer-practices-2025'&&/10.52997/.test(e.url)));
 assert.ok(!p.tasks.some(t=>t.sourceIds.includes('ri6-lime-organic-2026')));
 assert.doesNotMatch(p.tasks.map(t=>t.title+' '+t.reason).join(' '),/\d\s*(kg|tấn|lít)|giảm\s+(Cd|cadimi)\s+\d/i);
});
test('rendered solution screen shows its steps and sources directly, without pretending efficacy',()=>{
 const html=renderToStaticMarkup(<EvidenceSolutionsPanel garden={garden} reading={{...reading,ph:6.1}} records={[previous]} now={now}/>);
 for(const text of ['Giải pháp','Việc ưu tiên','Xong khi:','Việc tiếp theo:','aria-label="Căn cứ"'])assert.ok(html.includes(text),text);
 assert.doesNotMatch(html,/<dialog\b|aria-haspopup="dialog"/);
 assert.doesNotMatch(html,/thông báo đã bật|dự báo pH|giảm Cd sau|Hôm nay<\/button>/);
});

test('high CRS on acid soil without lime opens a soil improvement action, not a lab or re-measure task',()=>{
 const high={...reading,ph:4.7,corner:1 as const};
 const task=buildEvidencePlan(garden,high,[],now).tasks[0];
 assert.equal(task.id,'cd-confirmation');
 const html=renderToStaticMarkup(<EvidenceSolutionsPanel garden={{...garden,limingHistory:{status:'never'}}} reading={high} now={now}/>);
 const card=html.match(/<article\b.*?<\/article>/s)?.[0]??'';
 assert.match(card,/Cải tạo đất chua/);
 assert.match(card,/Nhập phiếu đất và vùng rải thực tế.*Chờ xác định lượng/);
 assert.equal((card.match(/aria-label="Đã xong bước \d"/g)||[]).length,3);
 assert.match(card,/Cào nhẹ và tưới ẩm/);
 assert.match(card,/aria-label="Đã xong bước 3"[^>]*disabled/);
 assert.doesNotMatch(card,/Ghi đã xử lý|Đang chờ:/);
 assert.equal((card.match(/aria-label="Các bước"/g)||[]).length,1);
 assert.doesNotMatch(card.replace(/<[^>]+>/g,' ').split('Căn cứ')[0],SOLUTION_FORBIDDEN);
});

test('field guidance shows recorded depth and separates sourced procedures from the selected tasks',()=>{
 const withDepth={...reading,corner:2 as const,quality:{depthCm:12} as DetailedMeasurement['quality']};
 const plan=buildEvidencePlan(garden,withDepth,[],now);
 assert.match(plan.tasks.find(task=>task.id==='acid-soil')!.steps.join(' '),/góc 2.*12 cm/);
 const html=renderToStaticMarkup(<EvidenceSolutionsPanel garden={garden} reading={withDepth} now={now}/>);
 assert.doesNotMatch(plan.tasks.flatMap(task=>task.steps).join(' '),/1–5 kg|1–3 cm|1–1,5 m/);
 const noDepth=buildEvidencePlan(garden,reading,[],now);
 assert.doesNotMatch(noDepth.tasks.find(task=>task.id==='acid-soil')!.steps.join(' '),/Ghi độ sâu|\d+ cm/);
 const applied={...garden,limingHistory:{status:'applied' as const,ringInnerM:1,ringOuterM:2}};
 const limeTask=buildEvidencePlan(applied,withDepth,[],now).tasks.find(task=>task.id==='lime-response')!;
 assert.match(limeTask.steps.join(' '),/1–2 m.*9,42 m²/);
});

test('the plan keeps its actions and sources visible without a detail dialog',()=>{
 const tree={id:reading.spotId,name:'Cây 77',stage:'nuoi_trai'} as TreeLocation;
 const row={...reading,corner:4 as const,ph:6.02,moisture:28.6,ec:0.201};
 const plan=buildEvidencePlan(garden,row,[],now,tree.stage);
 assert.match(plan.tasks.find(t=>t.id==='maintain-soil')!.title,/Cấp ẩm/);
 const html=renderToStaticMarkup(<EvidenceSolutionsPanel garden={garden} tree={tree} reading={row} now={now}/>);
 const primary=html.split('aria-label="Căn cứ"')[0];
 assert.match(primary,/pH phù hợp · duy trì cho cả cây.*Độ ẩm 28,6%.*Tưới nhẹ · góc 4.*Không bón thêm vôi/s);
 assert.match(primary,/Nếu đất vẫn khô/);
 assert.doesNotMatch(primary,/Lưu lịch hẹn đo lại|Checklist chăm sóc|Ma trận đất sầu riêng/);
 assert.match(html,/aria-label="Căn cứ".*Sổ tay VietGAP sầu riêng/s);
});

test('chăm sóc shows its per-metric instructions and source links without a dialog',()=>{
 const html=renderToStaticMarkup(<TreeSoilCareChecklist garden={garden} treeId={reading.spotId} records={[{...reading,corner:2,moisture:28}]} now={now}/>);
 assert.match(html,/data-soil-metric="moisture".*data-soil-action.*Tưới.*data-soil-sources.*<a[^>]*href="https?:/s);
 assert.doesNotMatch(html,/<dialog\b|aria-haspopup="dialog"/);
});

test('solution keeps actions and sources without secondary task controls',()=>{
 const tree={id:reading.spotId,name:'Cây 06'} as TreeLocation;
 const html=renderToStaticMarkup(<EvidenceSolutionsPanel garden={garden} tree={tree} reading={{...reading,ph:6.1}} now={now}/>);
 const [checklist,details]=html.split('aria-label="Căn cứ"');
 assert.match(checklist,/data-solution-step.*Đã xong bước 1/s);
 assert.doesNotMatch(checklist,/Xong khi:|Việc tiếp theo:/);
 assert.match(details,/Chi tiết và nguồn tham khảo.*Xong khi:/s);
 assert.doesNotMatch(html,/Lưu vào Việc cần làm|Xem việc đã lưu|Ghi nhật ký sau khi làm|Số đo và mục tiêu|data-crs-goal|data-solution-dose/);
});

test('one-click dates use Vietnam calendar days and never save a date before today',()=>{
 const today=Date.parse('2026-11-22T04:00:00Z');
 const recent=solutionFollowUp(today,Date.parse('2026-11-20T23:00:00+07:00'),true,false,null);
 assert.equal(new Date(recent.dueAt).toISOString(),'2026-12-20T02:00:00.000Z');
 const overdue=solutionFollowUp(today,Date.parse('2026-10-10T12:00:00+07:00'),true,false,null);
 assert.equal(overdue.overdue,true);
 assert.equal(new Date(overdue.dueAt).toISOString(),'2026-11-22T02:00:00.000Z');
 const lime=solutionFollowUp(today,today,false,true,Date.parse('2026-11-15T17:00:00+07:00'));
 assert.equal(lime.recentLime,true);
 assert.equal(new Date(lime.dueAt).toISOString(),'2026-12-20T02:00:00.000Z');
});
test('tree guidance puts the actual readings and saved lime handling in the visible plan',()=>{
 const tree={id:reading.spotId,name:'Cây 09',stage:'nuoi_trai'} as TreeLocation;
 const applied={...garden,limingHistory:{status:'applied' as const,product:'Vôi Dolomite',amountPerTreeKg:1.5,appliedOn:'2026-11-01'}};
 const html=renderToStaticMarkup(<EvidenceSolutionsPanel garden={applied} tree={tree} reading={reading} records={[previous]} now={now}/>);
 assert.match(html,/Cây 09.*Nuôi trái/s);
 assert.match(html,/Theo dõi đợt vôi đã bón.*Hoãn bón thêm vôi/s);
 assert.match(html,/Đợt vôi 01\/11\/2026 còn trong kỳ theo dõi/);
 assert.doesNotMatch(html,/Lượng vôi dự kiến<\/summary>/);
 const foreign=renderToStaticMarkup(<EvidenceSolutionsPanel garden={applied} tree={tree} reading={{...reading,spotId:'other'}} now={now}/>);
 assert.doesNotMatch(foreign,/Theo dõi đợt vôi đã bón · Góc/);
 assert.ok(buildEvidencePlan(garden,reading,[],now,'nuoi_trai').tasks.some(task=>task.id==='stage-nutrition'));
 assert.ok(buildEvidencePlan(garden,reading,[],now,'sau_thu_hoach').tasks.some(task=>task.id==='organic-review'));
 assert.ok(!buildEvidencePlan(garden,reading,[],now,'ra_dot').tasks.some(task=>task.id==='stage-nutrition'||task.id==='organic-review'));
});

test('tree guidance uses the latest reading per corner and prioritizes the highest eligible CRS',()=>{
 const tree={id:reading.spotId,name:'Cây 09'} as TreeLocation;
 const corner1={...reading,id:'sensor-corner1',corner:1 as const,ph:6.5};
 const corner2={...reading,id:'sensor-corner2',corner:2 as const,ph:4.8,timestamp:now-5000};
 const old={...corner1,id:'sensor-old',ph:4.6,timestamp:now-10000};
 const foreign={...corner2,id:'sensor-foreign',spotId:'another-tree',corner:3 as const,ph:4.5};
 const html=renderToStaticMarkup(<EvidenceSolutionsPanel garden={garden} tree={tree} reading={corner1} records={[old,foreign,corner2]} now={now}/>);
 assert.match(html,/Cây 09 · Cả cây/);
 assert.match(html,/CRS cả cây/);
 assert.match(html,/pH 5,65.*2 góc/s);
 assert.doesNotMatch(html,/pH 4,5|pH 4,6/);
});

test('the assistant gives the selected tree the same concrete steps and clickable sources',()=>{
 const high={...reading,ph:4.7,corner:1 as const};
 const tree={id:high.spotId,name:high.locationName,gardenId:garden.id} as TreeLocation;
 const context=buildChatContext(garden,{now,treeId:tree.id,trees:[tree],readings:[high]});
 const answer=contextualFollowupReply('Cây này cần kiểm tra gì?',context)??'';
 assert.match(answer,/^\*\*Ưu tiên đo xác nhận lại tại cùng góc\*\*/);
 assert.match(answer,/\n5\. Đo lại đúng góc này/);
 assert.match(answer,/\[[^\]]+\]\(https:\/\/www\.ppd\.gov\.vn\//);
 assert.doesNotMatch(answer,/durian-ph-guidance|cd-extraction-2012/);
});
test('an EC comparison across corners does not trigger an action',()=>{
 const current={...reading,corner:1 as const};
 const wrongCorner={...previous,corner:2 as const};
 assert.equal(buildEvidencePlan(garden,current,[wrongCorner],now).comparedReadingId,null);
 assert.ok(!buildEvidencePlan(garden,current,[wrongCorner],now).tasks.some(task=>task.id==='ec-change'));
});
test('manual pH (paper and meter) activates checklist for exact tree and corner without filling missing channels',()=>{
 const manualRows=[
  {id:'manual-paper-1',gardenId:garden.id,treeId:'tree-manual',corner:2 as const,ph:4.5,method:paperPhMethod,timestamp:now-500},
  {id:'manual-meter-1',gardenId:garden.id,treeId:'tree-manual',corner:3 as const,ph:5.8,method:meterPhMethod,timestamp:now-400},
 ];
 const points=evidenceReadingPoints(garden,'tree-manual',[],now,manualRows,'Cây 12');
 assert.equal(points.length,2);
 const p2=points.find(p=>p.corner===2)!;
 const p3=points.find(p=>p.corner===3)!;
 assert.equal(p2.source,paperPhMethod);
 assert.equal(p3.source,meterPhMethod);
 const planPaper=buildEvidencePlan(garden,p2.reading,[],now);
 assert.equal(planPaper.state,'ready');
 assert.equal(planPaper.metrics.ec,null);
 assert.equal(planPaper.metrics.moisture,null);
 assert.equal(planPaper.metrics.n,null);
 assert.match(planPaper.tasks[0].steps.join(' '),/Giấy thử pH.*Xác nhận pH bằng máy/);
 assert.ok(planPaper.tasks.every(t=>t.id!=='PROT-LIME-NEW-01'&&t.id!=='fertilizer-crs-adjustment'));
 const planMeter=buildEvidencePlan(garden,p3.reading,[],now);
 assert.equal(planMeter.state,'ready');
 assert.ok(planMeter.tasks.some(t=>t.id==='soil-humic-maintenance'&&t.period==='week'));
 assert.doesNotMatch(planMeter.tasks.find(t=>t.id==='maintain-soil')!.steps.join(' '),/giấy thử pH/);
});

test('main tree guidance stays scoped to the selected tree and stage',()=>{
 const tree={id:reading.spotId,name:'Cây 09',stage:'nuoi_trai'} as TreeLocation;
 const verified={...garden,careProfile:{ecChannelVerified:true,ecVerificationReference:'fixture'}};
 const soil={...reading,ph:5.8,ecMethod:'bulk_probe' as const};
 const html=renderToStaticMarkup(<EvidenceSolutionsPanel garden={verified} tree={tree} reading={soil} now={now}/>);
 assert.match(html,/pH phù hợp · duy trì/);
 const sensitive=renderToStaticMarkup(<EvidenceSolutionsPanel garden={verified} tree={tree} reading={{...soil,ph:5}} now={now}/>);
 assert.match(sensitive,/Bảo vệ rễ khi cây đang nuôi trái/);
 assert.doesNotMatch(sensitive,/Lượng vôi dự kiến<\/summary>/);
 const foreign=renderToStaticMarkup(<EvidenceSolutionsPanel garden={verified} tree={tree} reading={{...soil,spotId:'other'}} now={now}/>);
 assert.doesNotMatch(foreign,/Ở đâu:/);
});

test('acid plan shows model target and reason before the visible checklist even without a soil sheet',()=>{
 const tree={id:reading.spotId,gardenId:garden.id,name:'Cây 09',stage:'sau_thu_hoach'} as TreeLocation;
 const row={...reading,corner:1 as const,ph:4.52};
 const html=renderToStaticMarkup(<EvidenceSolutionsPanel garden={garden} tree={tree} reading={row} now={now}/>);
 assert.match(html,/Mốc CRS theo mô hình.*dưới 75/);
 assert.match(html,/Căn cứ chọn việc/);
 assert.match(html,/Phác đồ theo pH và giai đoạn|Đất chua · Sau thu hoạch/i);
 assert.match(html,/10\/11/);
 assert.ok(html.indexOf('Căn cứ chọn việc') < html.indexOf('aria-label="Các bước"'));
 assert.doesNotMatch(html,/CRS sẽ giảm/);
});
