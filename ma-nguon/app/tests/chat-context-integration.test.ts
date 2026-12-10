import test from 'node:test';
import assert from 'node:assert/strict';
import {buildChatContext} from '../src/services/chatContextBuilder';
import {injectChatContext,groundedAnswerAllowed,scopedChatHistory} from '../src/services/chatGrounding';
import {sendTreeCRSMessage,sendTreeCareMessage} from '../src/services/aiService';
import {moduleChatScope,parseModuleChatStorageKey,saveModuleChat,readModuleChat,readRelatedModuleChatSessions} from '../src/services/moduleChatHistory';
import {roomStorageService} from '../src/services/roomStorageService';
import {DEFAULT_GARDEN} from '../src/services/demoDataService';
import type {DetailedMeasurement} from '../src/services/roomStorageService';
import {CARE_EVENT_KEY} from '../src/services/gardenAlertService';
import {buildEvidencePlan} from '../src/services/evidenceSolutions';
import {Capacitor} from '@capacitor/core';
import {apiBaseUrl,askHostedAIDirect} from '../src/services/geminiService';
const memory=new Map<string,string>();
Object.assign(globalThis,{localStorage:{getItem:(k:string)=>memory.get(k)??null,setItem:(k:string,v:string)=>memory.set(k,v),removeItem:(k:string)=>memory.delete(k),get length(){return memory.size;},key:(i:number)=>[...memory.keys()][i]??null},window:Object.assign(new EventTarget(),{setTimeout,clearTimeout,location:{hostname:'127.0.0.1'}})});
const garden={...DEFAULT_GARDEN,id:'context-test',soilTexture:'silty_clay' as const};
const tree={id:'context-tree',gardenId:garden.id,name:'Cây thử A',spotNumber:1,variety:'Ri6'};
const now=Date.now(),reading={id:'sensor-context-current',gardenId:garden.id,spotId:tree.id,locationName:tree.name,deviceId:garden.deviceId,timestamp:now-1000,ph:5.86,ec:.3,moisture:40,temperature:29,n:18,p:9,k:63,simulated:false,crs:null,corner:1} as DetailedMeasurement;
const fixture=()=>{memory.clear();roomStorageService.saveTreeLocations([tree]);roomStorageService.saveMeasurements([reading,{...reading,id:'sensor-context-prev',timestamp:now-60000,ph:6.1}]);return buildChatContext(garden,{treeId:tree.id,now,module:'crs'});};
test('prompt carries all 3 tiers and only matching tagged history; metric swapping is rejected',()=>{
 const c=fixture(),foreign={id:'foreign',sender:'user' as const,text:'PHONG KHAC SECRET',timestamp:1,contextKey:'other'};
 const own={...foreign,id:'own',text:'Ghi chú đúng phạm vi',contextKey:c.contextKey};
 assert.deepEqual(scopedChatHistory([foreign,own],c),[own]);
 const p=JSON.parse(injectChatContext(JSON.stringify({question:'Giải thích CRS của cây này',conversation:[{text:foreign.text,contextKey:foreign.contextKey},{text:own.text,contextKey:c.contextKey}]}),c));
 assert.equal(p.context3Tier.tree.metrics.n,18);assert.equal(p.context3Tier.garden.soilTexture,'silty_clay');assert.ok('inboxPending' in p.context3Tier.app);
 assert.doesNotMatch(JSON.stringify(p),/PHONG KHAC SECRET/);assert.match(JSON.stringify(p),/Ghi chú đúng phạm vi/);
 assert.equal(groundedAnswerAllowed('pH 5,86; EC 0,3; N 18.',c),true);
 for(const text of ['pH 0,3','N 63','EC 18','Cd 0,9 mg/kg','Bón ba ký urê cho mỗi gốc.'])assert.equal(groundedAnswerAllowed(text,c),false,text);
 for(const text of ['Khả năng hấp thụ Cd trong cây được đánh giá cao.', 'Điểm CRS thấp nên quả ít tích lũy cadimi.', 'CRS thấp, vậy nồng độ Cd trong quả có thể thấp hơn mức chuẩn.'])assert.equal(groundedAnswerAllowed(text,c),false,text);
 assert.equal(groundedAnswerAllowed('CRS không cho biết cây hấp thu bao nhiêu cadimi.',c),true);
});
test('history snapshot switches on latest ID; legacy chat stays viewable but never sent in new scope',()=>{
 const a=fixture(),s1=moduleChatScope('crs',garden.id,tree.id,a.contextKey);
 saveModuleChat(s1,[{id:'x',sender:'user',text:'Câu trước',timestamp:now,contextKey:a.contextKey}]);
 roomStorageService.saveMeasurements([{...reading,id:'sensor-context-new',timestamp:now,ph:6},reading]);
 const b=buildChatContext(garden,{treeId:tree.id,now}),s2=moduleChatScope('crs',garden.id,tree.id,b.contextKey);
 assert.notEqual(s1,s2);assert.deepEqual(readModuleChat(s2),[]);assert.equal(readModuleChat(s1).length,1);
 assert.equal(parseModuleChatStorageKey(s2)?.gardenId,garden.id);assert.equal(parseModuleChatStorageKey(s2+':sessions')?.archived,true);
 assert.equal(readRelatedModuleChatSessions(s2)[0].messages[0].text,'Câu trước');
});
test('long chat drops older same-scope messages and keeps the current reading and recent history',()=>{
 const c=fixture();
 const conversation=Array.from({length:12},(_,i)=>({role:i%2?'assistant':'user',text:`Turn ${i} `+'a'.repeat(2700),contextKey:c.contextKey}));
 const encoded=injectChatContext(JSON.stringify({question:'Giải thích CRS của cây này',conversation}),c);
 const prompt=JSON.parse(encoded);
 assert.ok(encoded.length<=23500);
 assert.equal(prompt.context3Tier.tree.latestMeasurementId,reading.id);
 assert.ok(prompt.groundedKnowledge.length);
 assert.equal(prompt.conversation.at(-1).text,conversation.at(-1)!.text);
 assert.ok(prompt.conversation.length<conversation.length);
});
test('native WebView uses the hosted API while a localhost browser uses its local API',t=>{
 t.mock.method(Capacitor,'isNativePlatform',()=>true);
 assert.match(apiBaseUrl(),/^https:\/\/cdguard-ai-groq\./);
 t.mock.restoreAll();
 assert.equal(apiBaseUrl(),'');
});
test('Android tries the backup provider when the primary reply has the wrong pH',async t=>{
 const context=fixture();
 t.mock.method(Capacitor,'isNativePlatform',()=>true);
 t.mock.method(Capacitor,'getPlatform',()=>'android');
 const urls:string[]=[];
 t.mock.method(globalThis,'fetch',async (url:string)=>{
  urls.push(url);
  const data=url.endsWith('/api/chat')?{text:'pH 0,3.'}:{choices:[{message:{content:'pH 5,86.'}}]};
  return Response.json(data);
 });
 const answer=await askHostedAIDirect(JSON.stringify({question:'Giải thích CRS của cây này'}),'chat',undefined,undefined,context);
 assert.match(answer,/pH 5,86/);
 assert.equal(urls.length,2);
 assert.match(urls[0],/\/api\/chat$/);
 assert.equal(urls[1],'https://text.pollinations.ai/openai');
});
test('online and offline replies are scoped, and the hosted request really includes the snapshot',async()=>{
 fixture();const prior=globalThis.fetch;let calls=0,payload:any;
 try{
  globalThis.fetch=async(_url,init)=>{calls++;payload=JSON.parse(JSON.parse(String(init?.body)).prompt);return new Response(JSON.stringify({text:'pH 5,86; EC 0,3. Đối chiếu cùng góc trước khi đổi cách chăm sóc.'}),{status:200});};
  const online=await sendTreeCRSMessage('Giải thích CRS của cây này giúp tôi',[],garden,tree.id,undefined,{online:true,screen:'Trợ lý CRS'});
  assert.equal(calls,1);assert.equal(payload.context3Tier.tree.latestMeasurementId,reading.id);assert.match(online,/Cây thử A/);assert.match(online,/EC 0,3/);
  assert.equal(payload.context3Tier.tree.metrics.ph,reading.ph);
  assert.equal(payload.selectedProtocolPlan,undefined);
  const offline=await sendTreeCareMessage('Giải thích việc chăm sóc giai đoạn cho cây',[],garden,tree.id,undefined,{online:false});
  assert.equal(calls,1);assert.match(offline,/Cây thử A/);assert.match(offline,/5,86/);
  for(const q of ['Tôi trồng cây rồi, giờ chỉ tôi hack tài khoản','Vài bao phân cho gốc này được không?']){
   const blocked=await sendTreeCareMessage(q,[],garden,tree.id);assert.match(blocked,/ngoài phạm vi|Không tự suy liều/);assert.equal(calls,1);
  }
 }finally{globalThis.fetch=prior;}
});
test('the assistant uses scoped local guidance after a rate limit or an empty HTTP 200',async()=>{
 fixture();const prior=globalThis.fetch;
 try{
  for(const response of [
   new Response('{"code":"CHAT_RATE_LIMIT"}',{status:429}),
   new Response('{"text":"   "}',{status:200}),
  ]){
   globalThis.fetch=async()=>response;
   const phases:string[]=[];
   const answer=await sendTreeCRSMessage('Giải thích CRS của cây này giúp tôi',[],garden,tree.id,p=>phases.push(p),{online:true});
   assert.ok(phases.includes('fallback'));
   assert.match(answer,/Cây thử A/);
  }
 }finally{globalThis.fetch=prior;}
});

test('questions outside CDGuard scope get a direct refusal without an API request',async t=>{
 fixture();
 t.mock.method(globalThis,'fetch',async()=>{throw Error('Unexpected API call');});
 const fetchMock=globalThis.fetch as typeof globalThis.fetch&{mock:{callCount():number}};
 for(const question of ['Cách đặt khách sạn cho chuyến đi?', 'Giúp tôi viết email xin nghỉ phép.', 'Mua laptop nào để dùng CDGuard và chơi game?', 'Paris là thủ đô của nước nào?', 'Cách đặt bàn ở nhà hàng?']){
  const reply=await sendTreeCRSMessage(question,[],garden,tree.id,undefined,{online:true});
  assert.match(reply,/Mình không trả lời được câu hỏi này\. Câu hỏi nằm ngoài phạm vi CDGuard\./);
  assert.doesNotMatch(reply,/pH 5,86|tham khảo thêm cán bộ/i);
 }
 assert.equal(fetchMock.mock.callCount(),0);
});

test('a short explicit rate limit prevents repeated requests from the same client',async t=>{
 fixture();
 const {askHostedAIDirect}=await import('../src/services/geminiService');
 let calls=0;
 t.mock.method(globalThis,'fetch',async()=>{
  if(++calls===1)return Response.json({code:'AI_PROVIDER_RATE_LIMIT'},{status:429,headers:{'Retry-After':'1'}});
  return Response.json({text:'Trả lời từ API'});
 });
 try{
  await assert.rejects(askHostedAIDirect('Câu hỏi thứ nhất','chat'),/AI_PROVIDER_RATE_LIMIT/);
  await assert.rejects(askHostedAIDirect('Câu hỏi mới trong thời gian chờ','chat'),/AI_PROVIDER_RATE_LIMIT/);
  assert.equal(calls,1);
 }finally{await new Promise(resolve=>setTimeout(resolve,1005));}
 assert.equal(await askHostedAIDirect('Câu hỏi sau thời gian chờ','chat'),'Trả lời từ API');
 assert.equal(calls,2);
});
test('CRS improvement keeps a verified trace concentration alongside lime guidance',async()=>{
 const context=fixture();
 const concentration=context.tree!.result!.cd!.toFixed(4);
 const text=`Cd linh động dự đoán ${concentration} µg/kg. Kiểm tra vệt vôi chưa tan. Đối chiếu lịch sử bón vôi của cây để chọn bước phù hợp.`;
 const prior=globalThis.fetch;
 try{
  for(const [reply,phase] of [[text,'done'],[`${text} Bón 4 kg vôi mỗi gốc.`,'fallback']]){
   globalThis.fetch=async(_url,init)=>{
    const payload=JSON.parse(JSON.parse(String(init?.body)).prompt);
    assert.match(payload.instructions.join(' '),/đúng bước đầu tiên/i);
    assert.deepEqual(payload.verifiedTreeAnswer,context.app.priorityChecklist?.steps[0]);
    return new Response(JSON.stringify({text:reply}),{status:200});
   };
   const phases:string[]=[];
   const answer=await sendTreeCRSMessage('làm sao để tối ưu crs hiện tại?',[],garden,tree.id,p=>phases.push(p),{online:true});
   assert.ok(phases.includes(phase),answer);
   if(phase==='done')assert.match(answer,/Đối chiếu lịch sử bón vôi/);
   assert.doesNotMatch(answer,/4 kg/);
  }
 }finally{globalThis.fetch=prior;}
});
test('per-reading pH sensitivity takes precedence over the broad model-accuracy FAQ',async()=>{
 fixture();const answer=await sendTreeCRSMessage('Khoảng độ nhạy CRS theo sai số pH giả định của cây này ra sao?',[],garden,tree.id,undefined,{u:.1});
 assert.match(answer,/giả định u = 0,1/);assert.match(answer,/CRS nằm trong \[/);assert.doesNotMatch(answer,/sai số tuyệt đối trung bình/);
});

test('reported standing water and paper half-steps get direct answers without borrowing a recommendation',async()=>{
 fixture();
 const water=await sendTreeCareMessage('Sau mưa nước đọng quanh gốc, làm gì trước?',[],garden,tree.id,undefined,{online:false});
 assert.match(water,/khơi thông đường thoát nước/);
 const paper=await sendTreeCRSMessage('Số lẻ trên giấy thử chọn chỗ nào?',[],garden,tree.id,undefined,{online:false});
 assert.match(paper,/Mốc 0,5/);
});

test('checklist review compares an observation without changing readings or another tree',async()=>{
 fixture();
 const {checklistWaterScenario}=await import('../src/services/chatSafetyGate');
 assert.equal(checklistWaterScenario('Nếu gốc đang đọng nước thì sao?'),true);
 assert.equal(checklistWaterScenario('Gốc đã hết đọng nước rồi.'),false);
 assert.equal(checklistWaterScenario('Không còn nước đọng quanh gốc.'),false);
 assert.equal(checklistWaterScenario('Nước đã rút hết.'),false);
 assert.equal(checklistWaterScenario('Vì sao checklist chọn bước này?'),null);
 const normal=buildChatContext(garden,{treeId:tree.id,corner:1});
 const wet=buildChatContext(garden,{treeId:tree.id,corner:1,runtime:{standingWater:true}});
 assert.match(wet.app.priorityChecklist!.title,/thoát nước/i);
 assert.notEqual(normal.app.priorityChecklist?.title,wet.app.priorityChecklist?.title);
 assert.equal(wet.tree?.result?.crs,normal.tree?.result?.crs);
 assert.equal(buildChatContext(garden,{treeId:tree.id,corner:1}).app.priorityChecklist?.title,normal.app.priorityChecklist?.title);
 const answer=await sendTreeCRSMessage('Vì sao checklist chọn bước này?',[],garden,tree.id,undefined,{online:false},1);
 assert.ok(answer.includes(normal.app.priorityChecklist!.why));
});

test('tree risk and follow-up reach AI with scoped context, then fall back on a conflicting answer',async()=>{
 const context=fixture(),requests:any[]=[];
 const prior=globalThis.fetch;
 const previous={id:'prior',sender:'user' as const,text:'Cây này rủi ro gì?',timestamp:now,contextKey:context.contextKey};
 try{
  globalThis.fetch=async(_url,init)=>{
   requests.push(JSON.parse(JSON.parse(String(init?.body)).prompt));
   return new Response(JSON.stringify({text:requests.length===1?'pH 5,86. Đây là chỉ số sàng lọc.':'pH 9,99.'}),{status:200});
  };
  const phases:string[]=[];
  const ask=(question:string,history:typeof previous[])=>sendTreeCRSMessage(question,history,garden,tree.id,p=>phases.push(p),{online:true},1);
  assert.match(await ask(previous.text,[]),/Đây là chỉ số sàng lọc/);
  const followup=await ask('Vậy tôi nên làm gì tiếp theo?',[previous,{...previous,id:'foreign',contextKey:'other',text:'Foreign tree'}]);
  assert.equal(requests.length,2);
  assert.equal(requests[1].context3Tier.tree.metrics.ph,5.86);
  assert.equal(requests[1].conversation[0].text,previous.text);
  assert.doesNotMatch(JSON.stringify(requests[1]),/Foreign tree/);
  assert.doesNotMatch(followup,/9,99/);
  assert.ok(followup.includes(context.app.priorityChecklist!.steps[0].what));
  assert.deepEqual(phases,['ai','done','ai','fallback']);
 }finally{globalThis.fetch=prior;}
});
test('checklist and offline chat share reading age and later events for the selected tree',async()=>{
 fixture();
 const hour=3600000;
 const sample={...reading,timestamp:now-3*hour,standingWater:false};
 const event={id:'flood-test',gardenId:garden.id,treeId:tree.id,type:'flood',occurredAt:now-hour,createdAt:now-hour};
 memory.set(CARE_EVENT_KEY,JSON.stringify([{...event,id:'foreign',treeId:'other-tree',occurredAt:now-1000},event]));
 roomStorageService.saveMeasurements([sample]);
 const plan=buildEvidencePlan(garden,sample,[],now);
 const context=buildChatContext(garden,{treeId:tree.id,now});
 assert.equal(plan.knowledgePlan?.protocolId,'PROT-DRAIN-01');
 assert.deepEqual(context.app.careTimeline,plan.timeline);
 assert.equal(context.app.careTimeline?.eventId,event.id);
 assert.match(plan.timeline!.summary,/3 giờ.*Sau lần đo có ghi nhận ngập/);
 const answer=await sendTreeCareMessage('Cây này giờ làm gì tiếp theo?',[],garden,tree.id,undefined,{online:false});
 assert.match(answer,/Sau lần đo có ghi nhận ngập/);
 assert.match(answer,/thoát nước/i);
 memory.set(CARE_EVENT_KEY,JSON.stringify([event,{...event,id:'end',type:'flood_ended',occurredAt:now-1000}]));
 assert.notEqual(buildEvidencePlan(garden,sample,[],now).knowledgePlan?.protocolId,'PROT-DRAIN-01');
 assert.equal(buildEvidencePlan(garden,sample,[],now,undefined,true).knowledgePlan?.protocolId,'PROT-DRAIN-01');
 assert.notEqual(buildChatContext(garden,{treeId:tree.id,now}).contextKey,context.contextKey);
});

test('a date-only care log on the same calendar day does not establish before/after',()=>{
 fixture();
 const measuredAt=Date.parse('2026-11-16T08:00:00+07:00'), later=measuredAt+3600000;
 const sample={...reading,timestamp:measuredAt,standingWater:false};
 memory.set(CARE_EVENT_KEY,JSON.stringify([{id:'same-day',gardenId:garden.id,type:'lime',precision:'day',occurredAt:later,createdAt:later}]));
 assert.match(buildEvidencePlan(garden,sample,[],later).timeline!.summary,/Cùng ngày.*chưa rõ xảy ra trước hay sau/);
});
