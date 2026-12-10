import {SCENARIOS,SLIDES} from './scenarios.mjs';
import {sessionId,channel,message,STATUS,audienceToken,matchesAudience} from './shared.mjs';
import {appEntryFromSettings} from './app-entry.mjs';
import {StartGate,STAGE_LEASE_MS} from './start-gate.mjs';
const $=id=>document.getElementById(id);let id=sessionId();
if(!id){id=crypto.randomUUID();const url=new URL(location.href);url.searchParams.set('session',id);history.replaceState(null,'',url);}
const bus=channel(id),controllerId=crypto.randomUUID();
let audienceId=null,paired=false,audienceWindow,lastAudience=0,sequence=0,state={status:'idle',index:0},scenario=null,slideIndex=0,lastLog='',startedAt=0,chosenStep=null,peer={},awaiting=null;
let expectedAudience=audienceToken(location.href);
const appEntry=appEntryFromSettings(location.href,localStorage.getItem('cdguard_settings'));
const autorun=new URL(location.href).searchParams.get('autorun');
if(autorun){const clean=new URL(location.href);clean.searchParams.delete('autorun');history.replaceState(null,'',clean);}
const log=text=>{if(lastLog===text)return;lastLog=text;const li=document.createElement('li');li.textContent=`${new Date().toLocaleTimeString('vi-VN')} · ${text}`;$('log').prepend(li);while($('log').children.length>30)$('log').lastElementChild.remove();};
function command(command,data={}){const seq=++sequence;message(bus,'command',{command,sequence:seq,audienceId,controllerId,...data});return seq;}
function connected(){return paired&&Date.now()-lastAudience<STAGE_LEASE_MS;}
const gate=new StartGate({report:text=>{$('reason').textContent=text;$('preview-status').textContent=text;transport();},send:(kind,data)=>{
 awaiting={sequence:command(kind,{...data,pace:Number($('pace').value)}),at:Date.now()};transport();log('Đã gửi lệnh '+kind+'; chờ app xác nhận.');
}});
function transport(){
 const busy=state.status==='running'||!!gate.pending||!!awaiting;
 for(const key of ['resume','next','restart'])$(key).disabled=!scenario||busy;
 $('connection').textContent=connected()?'● Màn hình demo đã kết nối':'○ Chưa kết nối màn hình demo';
 $('connection').dataset.connected=String(connected());
 const label=gate.pending?'Đang chuẩn bị app':awaiting?'Đang gửi lệnh…':STATUS[state.status]||state.status;
 $('status').textContent=label;$('status').dataset.status=state.status;
 if(!gate.pending)$('preview-status').textContent=label;
}
function steps(){
 if(!scenario){$('step-list').replaceChildren();$('step-select').replaceChildren(new Option('Chưa chọn kịch bản','0'));return;}
 $('step-select').replaceChildren(...scenario.steps.map((step,i)=>{const opt=document.createElement('option');opt.value=String(i);opt.textContent=`${i+1}. ${step.caption}`;return opt;}));
 $('step-select').value=String(Math.min(chosenStep??state.index,scenario.steps.length-1));
 $('step-list').replaceChildren(...scenario.steps.map((step,i)=>{const p=document.createElement('p');p.textContent=`${i<state.index?'✓':i===state.index?'●':'○'} ${i+1}. ${step.caption}`;if(i===state.index)p.className='active';return p;}));
 const step=scenario.steps[state.index];$('step-title').textContent=step?`Bước ${state.index+1} / ${scenario.steps.length}`:'Đã hết kịch bản';
 $('speaker-note').textContent=step?.caption||scenario.note;
 $('preview-title').textContent=scenario.title+' · '+$('step-title').textContent;
}
function audienceURL(mode){
 const url=new URL('audience.html',location.href);url.searchParams.set('session',id);url.searchParams.set('audience',expectedAudience);url.searchParams.set('view','app');url.searchParams.set('app',appEntry);
 if(mode==='inline')url.searchParams.set('embedded','1');return url;
}
function reveal(){if($('demo-display').value==='inline'){$('inline-preview').hidden=false;$('inline-preview').scrollIntoView({block:'start',behavior:'instant'});}else{try{audienceWindow?.focus();}catch{}}}
function openAudience(mode=$('demo-display').value){
 command('pause');expectedAudience=crypto.randomUUID();audienceId=null;paired=false;lastAudience=0;peer={};awaiting=null;
 const page=new URL(location.href);page.searchParams.set('audience',expectedAudience);history.replaceState(null,'',page);
 const url=audienceURL(mode);
 if(mode==='inline'){
  $('audience-link').hidden=true;$('inline-audience').src=url.href;audienceWindow=$('inline-audience').contentWindow;reveal();
 }else{
  $('inline-preview').hidden=true;$('inline-audience').src='about:blank';
  $('audience-link').href=url.href;$('audience-link').target='cdguard-audience-'+id;$('audience-link').hidden=false;
  audienceWindow=window.open(url,'cdguard-audience-'+id,'popup,width=1440,height=900');
  if(!audienceWindow){gate.cancel();$('reason').textContent='Cửa sổ mới bị chặn. Chọn Demo ngay tại đây để chạy trong trang này.';log('Popup chưa mở được.');}
  reveal();
 }
 state={...state,status:'manual'};transport();
}
function queueRun(kind,data={}){
 gate.cancel();awaiting=null;
 if(connected())command(kind==='start'?'prepare':'pause');
 if(kind==='start'){
  scenario=SCENARIOS.find(s=>s.id===data.scenarioId);if(!scenario)return;chosenStep=null;
  state={status:'manual',index:0,scenarioId:scenario.id};$('current-title').textContent=scenario.title;steps();
 }
 gate.arm(kind,data);awaiting=null;
 if(!connected()||!audienceWindow||audienceWindow.closed)openAudience();else reveal();
 gate.update({...peer,connected:connected()});transport();
}
function runScenario(item){
 if(location.port==='4200'&&new URL(location.href).searchParams.get('standalone')!=='1'){
  const next=new URL(location.href);next.port='4198';next.searchParams.set('autorun',item.id);next.searchParams.delete('audience');location.assign(next);return;
 }
 queueRun('start',{scenarioId:item.id});
}
function cards(){
 const query=$('search').value.trim().toLocaleLowerCase('vi');
 $('scenario-list').replaceChildren(...SCENARIOS.filter(s=>[s.title,s.note,s.provenance].join(' ').toLocaleLowerCase('vi').includes(query)).map(item=>{
  const article=document.createElement('article');article.className='scenario';
  const badge=document.createElement('span');badge.className='eyebrow';badge.textContent=item.kind==='auto'?'TỰ ĐỘNG CÓ KIỂM TRA':'CÓ ĐOẠN NHƯỜNG QUYỀN';
  const h=document.createElement('h3');h.textContent=item.title;const p=document.createElement('p');p.textContent=item.note;
  const meta=document.createElement('small');meta.textContent=`${item.duration} · ${item.provenance}`;
  const button=document.createElement('button');button.className='primary';button.textContent='Chạy demo: '+item.title;button.onclick=()=>runScenario(item);
  article.append(badge,h,p,meta,button);return article;
 }));
}
function cancelPending(){gate.cancel();awaiting=null;}
$('open-audience').onclick=()=>{cancelPending();$('demo-display').value='popup';openAudience('popup');};
$('demo-display').onchange=()=>{cancelPending();openAudience();};
$('pause').onclick=()=>{cancelPending();command('pause');state={...state,status:'manual'};$('reason').textContent='Đã Pause. Bạn tự thao tác; hệ thống không tự chạy lại.';transport();};
$('preview-pause').onclick=()=>$('pause').click();
$('run-tour').onclick=()=>runScenario(SCENARIOS.find(s=>s.id==='tour'));
const index=()=>Number($('step-select').value);
// Regaining control must originate from a real presenter action, never .click().
$('resume').onclick=event=>{if(!event.isTrusted){log('Đã chặn yêu cầu tiếp tục không phải thao tác trực tiếp.');return;}chosenStep=null;queueRun('resume',{index:index()});};
$('next').onclick=event=>{if(!event.isTrusted)return;chosenStep=null;queueRun('next',{index:index()});};
$('restart').onclick=event=>{if(!event.isTrusted)return;queueRun('start',{scenarioId:scenario?.id});};
$('step-select').onchange=()=>{chosenStep=index();};
$('pace').onchange=()=>command('pace',{pace:Number($('pace').value)});
$('manual-main').onclick=$('show-phone').onclick=()=>{cancelPending();if(!connected())openAudience();else{command('phone');reveal();}};
$('search').oninput=cards;
function renderSlide(){$('slide-title').textContent=`${slideIndex+1}/${SLIDES.length} · ${SLIDES[slideIndex].title}`;$('speaker-note').textContent=SLIDES[slideIndex].note;}
function showSlide(){cancelPending();command('slide',{index:slideIndex});renderSlide();}
$('previous-slide').onclick=()=>{slideIndex=Math.max(0,slideIndex-1);showSlide();};
$('next-slide').onclick=()=>{slideIndex=Math.min(SLIDES.length-1,slideIndex+1);showSlide();};
$('show-slide').onclick=showSlide;
$('timer').onclick=()=>{startedAt=Date.now();};
bus.onmessage=event=>{
 const msg=event.data;if(!msg||typeof msg.sentAt!=='number'||Date.now()-msg.sentAt>STAGE_LEASE_MS)return;
 if(!['audience','state'].includes(msg.type)||!matchesAudience(msg,expectedAudience))return;
 if(!audienceId||Date.now()-lastAudience>STAGE_LEASE_MS){audienceId=msg.audienceId;paired=false;}
 if(msg.audienceId!==audienceId)return;
 lastAudience=Date.now();paired=msg.controllerId===controllerId;if(!paired){transport();return;}
 peer=msg;
 if(awaiting&&msg.lastCommand>=awaiting.sequence)awaiting=null;
 if(msg.state&&!gate.pending&&!awaiting){state=msg.state;scenario=SCENARIOS.find(s=>s.id===state.scenarioId)||null;
  $('reason').textContent=state.reason||scenario?.note||'Chọn demo để tự chạy.';
  if(state.reason&&state.status!=='running')log(STATUS[state.status]+': '+state.reason);steps();
 }
 gate.update({...peer,connected:connected()});transport();
};
setInterval(()=>{
 message(bus,'ping',{audienceId,controllerId});gate.update({...peer,connected:connected()});transport();
 if(awaiting&&Date.now()-awaiting.at>STAGE_LEASE_MS){awaiting=null;state={...state,status:'blocked'};command('pause');$('reason').textContent='App chưa xác nhận lệnh chạy. Bấm Chạy lại; không tự gửi lặp thao tác.';transport();}
 if(startedAt){const sec=Math.floor((Date.now()-startedAt)/1000);$('clock').textContent=`${String(Math.floor(sec/60)).padStart(2,'0')}:${String(sec%60).padStart(2,'0')} / 15:00`;$('clock').dataset.overtime=String(sec>900);}
 if(!connected()&&state.status==='running'){cancelPending();state={...state,status:'blocked'};command('pause');$('reason').textContent='Mất kết nối màn demo. Đã dừng, không tự chạy lại.';transport();}
},650);
window.addEventListener('keydown',e=>{if(['F8','Escape'].includes(e.key))$('pause').click();});
window.addEventListener('beforeunload',()=>{cancelPending();command('pause');bus.close();});
cards();renderSlide();transport();
if(autorun){const item=SCENARIOS.find(s=>s.id===autorun);if(item)runScenario(item);}
