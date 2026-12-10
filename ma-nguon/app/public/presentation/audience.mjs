import {ScenarioRunner} from './runner.mjs';
import {AppFrameDriver} from './dom-driver.mjs';
import {SCENARIOS,SLIDES} from './scenarios.mjs';
import {appEntryFromSettings} from './app-entry.mjs';
import {sessionId,channel,message,STATUS,audienceToken} from './shared.mjs';
import {STAGE_LEASE_MS} from './start-gate.mjs';
const $=id=>document.getElementById(id),id=sessionId();
const bus=id?channel(id):null,audienceId=crypto.randomUUID();let controllerId=null,lastController=0,sequence=0,view='slide',currentSlide=0;
const token=audienceToken(location.href);let lastCommand=0;
const entry=appEntryFromSettings(location.href,localStorage.getItem('cdguard_settings'));let lastManualInput=0;
const frame=$('app-frame'),ring=$('focus-ring');
const embedded=new URL(location.href).searchParams.get('embedded')==='1';
document.body.classList.toggle('embedded',embedded);
function stageVisible(){
 if(document.hidden)return false;
 if(embedded&&window.frameElement){const r=window.frameElement.getBoundingClientRect();return r.bottom>80&&r.top<parent.innerHeight-80;}
 return true;
}
function peerState(){return {visible:stageVisible(),...driver.readiness(),manualAt:lastManualInput,lastCommand};}
const finger=document.createElement('div');finger.id='demo-finger';finger.hidden=true;finger.setAttribute('aria-hidden','true');frame.parentElement.append(finger);
// Keep the app's mobile layout stable while scaling it to the projector height.
function sizePhone(){const width=frame.parentElement.clientWidth;frame.style.width='390px';frame.style.height='844px';frame.style.transform=`scale(${width/390})`;frame.style.transformOrigin='top left';}
new ResizeObserver(sizePhone).observe(frame.parentElement);
function highlight(element){
 if(!element){ring.hidden=true;finger.hidden=true;return;}
 const rect=element.getBoundingClientRect(),area=frame.getBoundingClientRect(),scale=area.width/390;
 ring.hidden=false;Object.assign(ring.style,{left:`${Math.max(0,rect.left*scale-3)}px`,top:`${Math.max(0,rect.top*scale-3)}px`,width:`${Math.min(rect.width*scale+6,area.width)}px`,height:`${Math.min(rect.height*scale+6,area.height)}px`});
 finger.hidden=false;finger.style.left=`${Math.max(12,Math.min(area.width-12,(rect.left+rect.width/2)*scale))}px`;finger.style.top=`${Math.max(12,Math.min(area.height-12,(rect.top+Math.min(rect.height/2,90))*scale))}px`;
}
function slide(index){
 currentSlide=Math.max(0,Math.min(SLIDES.length-1,index));const item=SLIDES[currentSlide];view='slide';
 $('slide-view').hidden=false;$('app-view').hidden=true;
 $('slide-eyebrow').textContent=item.eyebrow;$('slide-heading').textContent=item.title;$('slide-body').textContent=item.body;
 $('slide-points').replaceChildren(...item.points.map(text=>{const li=document.createElement('li');li.textContent=text;return li;}));
 $('slide-index').textContent=`${currentSlide+1} / ${SLIDES.length}`;
}
function app(){view='app';$('slide-view').hidden=true;$('app-view').hidden=false;}
function manual(reason){if(reason.startsWith('Bạn vừa'))lastManualInput=Date.now();if(runner.status==='running'){runner.pause(reason);highlight(null);}}
const driver=new AppFrameDriver({frame,entry,highlight,onManual:manual,onCaption:text=>{
 $('caption').textContent=text;
 if(text.startsWith('Nạp ảnh tham khảo'))$('provenance').textContent='Ảnh tham khảo Leaf_Healthy.jpg · không phải ảnh vừa chụp · app chạy mô hình thật';
 else if(text.startsWith('Mở app CDGuard'))$('provenance').textContent=runner.scenario?.provenance||'App đầy đủ · dữ liệu đang có';
}});
const runner=new ScenarioRunner({perform:(step,ctx)=>driver.perform(step,ctx),guard:()=>{
 if(Date.now()-lastController>STAGE_LEASE_MS)throw new Error('Mất liên lạc với bảng điều khiển. Đã nhường quyền thủ công.');
 if(!stageVisible())throw new Error('Màn hình demo đang ẩn. Đưa cửa sổ ra trước hoặc dùng Demo ngay tại đây, rồi bấm Tiếp tục.');
 if(view!=='app')throw new Error('Khung app không còn ở trước màn hình.');
},onState:state=>{
 $('stage-status').textContent=STATUS[state.status];$('stage-status').dataset.status=state.status;
 if(state.status!=='running'){highlight(null);driver.stopOwnedPlayback();driver.stopScroll();}
 if(state.reason)$('caption').textContent=state.reason;
 if(bus)message(bus,'state',{state,audienceId,controllerId,audienceToken:token,...peerState()});
}});
function control(msg){
 if(!msg||typeof msg.sentAt!=='number'||Date.now()-msg.sentAt>STAGE_LEASE_MS)return;
 if(msg.audienceId!==audienceId)return;
 if(msg.type==='ping'){
  if(controllerId!==msg.controllerId){
   if(Date.now()-lastController<STAGE_LEASE_MS)return;
   runner.pause('Đã ghép lại bảng điều khiển. Chọn kịch bản hoặc bước, không tự chạy tiếp.');controllerId=msg.controllerId;sequence=0;
  }
  lastController=msg.sentAt;return;
 }
 if(msg.controllerId!==controllerId)return;
 if(msg.type!=='command'||!Number.isInteger(msg.sequence)||msg.sequence<=sequence)return;
 sequence=msg.sequence;lastCommand=msg.sequence;lastController=msg.sentAt;
 if([0.75,1,1.35].includes(msg.pace))runner.pace=msg.pace;
 if(msg.command==='pause'){runner.pause();highlight(null);return;}
 if(msg.command==='prepare'){runner.pause('Đang chuẩn bị kịch bản mới.');driver.closeOwnedDialog();app();return;}
 if(msg.command==='phone'){showPhone();return;}
 if(msg.command==='manual-main'){
  runner.pause('App chính đang ở chế độ thủ công. Có thể cần đăng nhập/chọn hồ sơ trong kho trình diễn.');app();
  $('demo-title').textContent='Toàn bộ app · thủ công';$('provenance').textContent='Ứng dụng web thật · không gửi lệnh tự động';
  if(frame.getAttribute('src')==='about:blank'){driver.expectedNavigation=true;frame.src=entry;}return;
 }
 if(msg.command==='slide'){runner.pause('Đã chuyển sang slide. App không tự chạy tiếp.');slide(msg.index);return;}
 if(msg.command==='pace'){runner.pace=[0.75,1,1.35].includes(msg.pace)?msg.pace:1;return;}
 if(msg.command==='start'){
  const scenario=SCENARIOS.find(s=>s.id===msg.scenarioId);if(!scenario)return;
  runner.load(scenario);app();$('demo-title').textContent=scenario.title;$('provenance').textContent=scenario.provenance;
  runner.run({from:0});return;
 }
 if(['resume','next','restart'].includes(msg.command)){
  if(!runner.scenario)return;app();
  runner.run({from:msg.command==='restart'?0:msg.index,single:msg.command==='next'});
 }
}
function showPhone(){
 runner.pause('Màn hình app đang ở chế độ thủ công. Chọn demo ở laptop để chạy tự động.');app();
 $('demo-title').textContent='CDGuard · ứng dụng đầy đủ';$('provenance').textContent='Vườn và cây bạn chọn trong app · không tự tạo số đo';
 if(frame.getAttribute('src')==='about:blank'){driver.expectedNavigation=true;frame.src=entry;}
}
if(bus)bus.onmessage=event=>control(event.data);
$('audience-pause').onclick=()=>{runner.pause();highlight(null);};
$('fullscreen').onclick=()=>document.documentElement.requestFullscreen().catch(()=>{$('channel-state').textContent='Dùng F11 hoặc nút toàn màn hình của trình duyệt.';});
window.addEventListener('keydown',e=>{if(['F8','Escape'].includes(e.key)){runner.pause('Đã Pause bằng bàn phím.');highlight(null);}});
document.addEventListener('visibilitychange',()=>{if(document.hidden)manual('Màn hình giám khảo vừa bị ẩn. Đã dừng tự động.');});
setInterval(()=>{
 const connected=Date.now()-lastController<STAGE_LEASE_MS;
 $('channel-state').textContent=connected?'Kết nối bảng điều khiển':'Chế độ thủ công · chưa có bảng điều khiển';
 if(!connected)manual('Mất liên lạc bảng điều khiển. Không tự tiếp tục khi kết nối trở lại.');
 if(bus)message(bus,'audience',{state:runner.snapshot(),slide:currentSlide,view,audienceId,controllerId,audienceToken:token,...peerState()});
},500);
slide(0);if(new URL(location.href).searchParams.get('view')==='app')showPhone();
if(!id)$('channel-state').textContent='Hãy mở màn hình này từ bảng điều khiển để ghép phiên.';
window.addEventListener('beforeunload',()=>{runner.pause('Màn hình giám khảo đã đóng.');bus?.close();});
