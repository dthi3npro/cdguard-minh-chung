import {delay} from './runner.mjs';
import {fullAppEntry} from './app-entry.mjs';
import {chooseExistingTree,typeLikeUser,isMutationControl} from './interaction.mjs';
export const visible=element=>!!element&&element.isConnected&&!element.closest('[hidden]')&&element.getClientRects().length>0&&getComputedStyle(element).visibility!=='hidden';
const normalize=text=>(text||'').replace(/\s+/g,' ').trim();
const TOUR_DIALOGS='section[aria-labelledby="tutorial-invitation-title"],[role="dialog"][aria-labelledby="tour-step-title"]';
export function findTarget(doc,target,contains){
 const scopes=[...doc.querySelectorAll(target.scope||'body')].filter(visible);let list=[];
 for(const scope of scopes){
  const candidates=target.kind==='selector'?[...scope.querySelectorAll(target.selector)]:target.kind==='text'?[...scope.querySelectorAll('p,b,h1,h2,h3,h4,button,span')]:[...scope.querySelectorAll(target.kind==='summary'?'summary':'button')];
  list.push(...candidates.filter(el=>visible(el)&&(target.kind==='selector'||(target.kind==='text'?normalize(el.textContent).includes(target.text):normalize(el.textContent)===target.text))));
 }
 list=[...new Set(list)].filter(el=>!contains||normalize(el.textContent).includes(contains));
 if(target.kind==='text')return list[0]||null; // Observation only. Never used for a click.
 if(list.length>1)throw new Error('Có nhiều thành phần trùng tên. Đã dừng để bạn chọn thủ công.');
 return list[0]||null;
}
export class AppFrameDriver {
 constructor({frame,entry='/',onCaption=()=>{},onManual=()=>{},highlight=()=>{}}){
  Object.assign(this,{frame,entry,onCaption,onManual,highlight,expectedNavigation:false,bound:new WeakSet(),chatAttempts:new WeakMap(),allowedDialog:null});
  frame.addEventListener('load',()=>{
   const expected=this.expectedNavigation;this.expectedNavigation=false;this.bindManual();
   if(!expected)this.onManual('Khung app đã tải lại hoặc đổi trang ngoài kịch bản.');
  });
 }
 document(){
  try{const doc=this.frame.contentDocument;if(!doc?.body||this.frame.contentWindow.location.href==='about:blank')return null;if(this.frame.contentWindow.location.origin!==location.origin)throw Error('origin');return doc;}
  catch{throw new Error('App đã ra ngoài địa chỉ cục bộ được phép. Hãy điều khiển thủ công.');}
 }
 bindManual(){
  let doc;try{doc=this.document();}catch{return;}if(!doc||this.bound.has(doc))return;this.bound.add(doc);
  for(const event of ['pointerdown','keydown','wheel','touchstart'])doc.addEventListener(event,e=>{if(e.isTrusted)this.onManual('Bạn vừa thao tác trên app. Tự động đã dừng, không tự chạy lại.');},{capture:true,passive:true});
 }
 stopScroll(){try{const doc=this.document();for(const el of [doc?.scrollingElement,...(doc?.querySelectorAll('main,[data-chat="messages"]')||[])])el?.scrollTo({left:el.scrollLeft,top:el.scrollTop,behavior:'instant'});}catch{/* A detached frame has no pending UI action. */}}
 readiness(){
  try{
   const doc=this.document();if(!doc)return {ready:false,readinessReason:'App đang tải…'};
   const any=css=>[...doc.querySelectorAll(css)].some(visible);
   const dialogs=[...doc.querySelectorAll('dialog[open],[aria-modal="true"],[role="alertdialog"]')].filter(visible);
   if(dialogs.some(d=>!this.allowedDialog||!d.matches(this.allowedDialog)))return {ready:false,readinessReason:'Đóng hộp thoại đang mở trong app, rồi bấm Chạy lại.'};
   if(any('nav[aria-label="Điều hướng chính"],.cdg-workspace-heading button[aria-label="Về trang chủ"]'))return {ready:true};
   if(any('[aria-label="Danh sách vườn"]'))return {ready:false,readinessReason:'Chọn một vườn trong app rồi bấm Chạy lại.'};
   if(any('[aria-label="Cách đăng nhập"]'))return {ready:false,readinessReason:'Đăng nhập hoặc chọn chế độ khách trong app rồi bấm Chạy lại.'};
   if(any('[aria-label="Làm quen CDGuard"]'))return {ready:false,readinessReason:'Hoàn tất hướng dẫn sử dụng rồi bấm Chạy lại.'};
   return {ready:false,readinessReason:'App đang mở chức năng…'};
  }catch(error){return {ready:false,readinessReason:error.message};}
 }
 closeOwnedDialog(){
  this.tutorialDoneFor=null;
  if(!['dialog[aria-labelledby="metric-detail-title"]',TOUR_DIALOGS].includes(this.allowedDialog))return;
  const dialog=this.document()?.querySelector(this.allowedDialog);
  const close=dialog&&visible(dialog)&&dialog.querySelector('button[aria-label="Đóng chi tiết chỉ số"],button[aria-label="Đóng tutorial"],button[aria-label="Đóng lời mời tutorial"]');
  if(close){close.click();this.allowedDialog=null;this.dialogSeen=false;}
 }
 stopOwnedPlayback(){
  if(this.allowedDialog!==TOUR_DIALOGS)return;
  const root=this.document()?.querySelector('[role="dialog"][aria-labelledby="tour-step-title"]');
  const pause=root&&[...root.querySelectorAll('button')].find(b=>normalize(b.textContent)==='Tạm dừng');
  if(pause&&visible(pause))pause.click();
 }
 guardUI(){
  const doc=this.document();if(!doc)throw new Error('App chưa sẵn sàng.');
  const dialogs=[...doc.querySelectorAll('dialog[open],[aria-modal="true"],[role="alertdialog"]')].filter(visible);
  if(!dialogs.length&&this.dialogSeen){this.allowedDialog=null;this.dialogSeen=false;}
  if(dialogs.length&&this.allowedDialog)this.dialogSeen=true;
  if(dialogs.some(dialog=>!this.allowedDialog||!dialog.matches(this.allowedDialog)))throw new Error('App có hộp thoại ngoài kịch bản. Đã dừng để bạn xử lý.');
  return doc;
 }
 async wait(check,ctx,timeout=14000){
  const end=Date.now()+timeout;
  while(Date.now()<end){ctx.alive();const result=check();if(result)return result;await delay(100,ctx.signal);}
  throw new Error('App chưa tới trạng thái cần thiết sau 14 giây. Đã dừng, không bấm tiếp.');
 }
 async locate(target,ctx,contains){return this.wait(()=>findTarget(this.guardUI(),target,contains),ctx);}
 async after(target,ctx){
  if(!target)return;
  await this.wait(()=>{const element=findTarget(this.guardUI(),target);return element&&(target.kind!=='pressed'||element.getAttribute('aria-pressed')==='true');},ctx);
 }
 async perform(step,ctx){
  ctx.alive();this.onCaption(step.caption);
  if(step.action==='handoff'){this.onManual(step.caption);return;}
  if(step.action==='tutorial'){
   const doc=this.guardUI();if(this.tutorialDoneFor===doc)return;
   let root=doc.querySelector('[role="dialog"][aria-labelledby="tour-step-title"]');
   let invitation=doc.querySelector('section[aria-labelledby="tutorial-invitation-title"]');
   if(!root&&!invitation){
    const button=await this.locate({kind:'selector',selector:'button[aria-label="Hướng dẫn Hôm nay"]'},ctx);
    this.allowedDialog=TOUR_DIALOGS;this.dialogSeen=false;ctx.alive();button.click();
    invitation=await this.locate({kind:'selector',selector:'section[aria-labelledby="tutorial-invitation-title"]'},ctx);
   }
   if(invitation){
    const start=[...invitation.querySelectorAll('button')].find(b=>normalize(b.textContent)==='Xem hướng dẫn');
    if(!start)throw new Error('Thiếu nút mở tutorial.');ctx.alive();start.click();
   }
   root=await this.locate({kind:'selector',selector:'[role="dialog"][aria-labelledby="tour-step-title"]'},ctx);
   this.stopOwnedPlayback();
   for(let n=0;n<40;n++){
    ctx.alive();this.guardUI();const title=root.querySelector('#tour-step-title')?.textContent;
    this.onCaption(`Tutorial trong app: ${title||'hướng dẫn sử dụng'}`);this.highlight(root);
    await delay(1800*1,ctx.signal);ctx.alive();this.guardUI();
    const buttons=[...root.querySelectorAll('button')].filter(visible),finish=buttons.find(b=>normalize(b.textContent)==='Hoàn tất');
    const next=finish||buttons.find(b=>normalize(b.textContent)==='Tiếp');
    if(!next||next.disabled)throw new Error('Tutorial chưa sẵn sàng chuyển bước.');
    this.highlight(next);await delay(350,ctx.signal);ctx.alive();next.click();
    if(finish){this.tutorialDoneFor=doc;await this.wait(()=>!root.isConnected,ctx);this.allowedDialog=null;this.dialogSeen=false;return;}
    await this.wait(()=>root.querySelector('#tour-step-title')?.textContent!==title,ctx);
   }
   throw new Error('Tutorial vượt số bước dự kiến. Đã dừng.');
  }
  if(step.action==='researchGarden'){
   const doc=this.guardUI(),choices=[...doc.querySelectorAll('[aria-label="Danh sách vườn"] button')].filter(visible);
   const matches=choices.filter(button=>button.querySelector('strong')?.textContent.trim()==='Vườn thực nghiệm CDGuard');
   if(matches.length!==1)throw new Error('Chưa có vườn thực nghiệm trong app. Vào Tiện ích → 16 lượt & kết quả thực nghiệm để thêm bộ nguồn một lần. Không tự thay bằng dữ liệu khác.');
   const button=matches[0];button.scrollIntoView({block:'center',behavior:'smooth'});await delay(350,ctx.signal);ctx.alive();this.highlight(button);await delay(450,ctx.signal);ctx.alive();this.guardUI();button.click();
   await this.locate({kind:'selector',selector:'[data-guide="today-home"]'},ctx);return;
  }
  if(step.action==='gardenViews'){
   const doc=this.guardUI(),group=doc.querySelector('[aria-label="Chế độ xem cây"]');
   if(!group||!visible(group)){
    const heading=doc.querySelector('.cdg-field-garden-heading');
    if(heading?.textContent.includes('8 nhóm A/B')&&[...doc.querySelectorAll('.cdg-garden-tree-list')].some(visible)){
     this.onCaption('16 cây đại diện không có tọa độ thực địa; app dùng danh sách, không dựng sơ đồ giả.');return;
    }
    throw new Error('Chưa nhận diện được chế độ xem cây.');
   }
   for(const label of ['Sơ đồ','Danh sách']){
    const button=findTarget(this.guardUI(),{kind:'button',text:label,scope:'[aria-label="Chế độ xem cây"]'});
    if(!button)throw new Error('Thiếu nút đổi chế độ cây.');
    button.scrollIntoView({block:'center',behavior:'smooth'});await delay(350,ctx.signal);ctx.alive();this.highlight(button);await delay(450,ctx.signal);ctx.alive();this.guardUI();button.click();await this.after({kind:'pressed',text:label,scope:'[aria-label="Chế độ xem cây"]'},ctx);await delay(1000,ctx.signal);
   }
   await this.locate({kind:'selector',selector:'.cdg-garden-tree-list'},ctx);return;
  }
  if(step.action==='chooseTree'){
   const select=await this.locate({kind:'selector',selector:'select[aria-label="Cây đang xem trên trang chủ"]'},ctx);
   const picked=chooseExistingTree(select.options,select.value||this.demoTree);
   select.scrollIntoView({block:'center',behavior:'smooth'});await delay(350,ctx.signal);ctx.alive();this.highlight(select);
   await delay(450,ctx.signal);ctx.alive();this.guardUI();
   if(select.value!==picked.value){select.value=picked.value;select.dispatchEvent(new select.ownerDocument.defaultView.Event('change',{bubbles:true}));}
   this.demoTree=picked.value;this.demoTreeName=picked.label;this.onCaption(`Đang thao tác với ${picked.label}, một cây đã có trong vườn.`);return;
  }
  if(step.action==='openTree'){
   const doc=this.guardUI(),rows=[...doc.querySelectorAll('.cdg-garden-tree-list button')].filter(visible);
   const matches=rows.filter(b=>b.getAttribute('aria-label')?.startsWith(this.demoTreeName+','));
   if(matches.length!==1)throw new Error('Không xác định duy nhất cây vừa chọn trong danh sách. Đã dừng.');
   const button=matches[0];button.scrollIntoView({block:'center',behavior:'smooth'});await delay(350,ctx.signal);ctx.alive();this.highlight(button);await delay(450,ctx.signal);ctx.alive();this.guardUI();if(!button.isConnected)throw new Error('Danh sách cây đã đổi.');button.click();
   await this.locate({kind:'selector',selector:'[data-tree-page="summary"]'},ctx);return;
  }
  if(step.action==='chatAsk'){
   const root=await this.locate({kind:'selector',selector:`[data-module-chat="${step.module}"]`},ctx);
   const log=root.querySelector('[data-chat="messages"]'),draft=root.querySelector('textarea');
   let attempt=this.chatAttempts.get(root);
   if(!attempt||attempt.question!==step.question){attempt={question:step.question,before:root.querySelectorAll('[data-chat-bubble="assistant"]').length,sent:false};this.chatAttempts.set(root,attempt);}
   if(!attempt.sent){
    draft.scrollIntoView({block:'center',behavior:'smooth'});this.highlight(draft);draft.focus();
    await typeLikeUser(draft,step.question,{...ctx,delay,alive:()=>{ctx.alive();this.guardUI();if(!draft.isConnected)throw new Error('Ô chat đã thay đổi.');}});
    const send=await this.wait(()=>{this.guardUI();const button=root.querySelector('[data-guide="module-send"]');return button&&!button.disabled?button:null;},ctx);
    this.highlight(send);await delay(450,ctx.signal);ctx.alive();this.guardUI();if(!send.isConnected||send.disabled)throw new Error('Chat chưa sẵn sàng gửi.');attempt.sent=true;send.click();
   }
   await this.wait(()=>{this.guardUI();if(!root.isConnected)throw new Error('Chat đã đổi phạm vi.');return log.getAttribute('aria-busy')!=='true'&&root.querySelectorAll('[data-chat-bubble="assistant"]').length>attempt.before;},ctx,35000);
   const replies=root.querySelectorAll('[data-chat-bubble="assistant"]');this.highlight(replies[replies.length-1]);return;
  }
  if(step.action==='open'){
   if(step.url!=='/')throw new Error('Kịch bản phải dùng app CDGuard chính.');
   let doc=this.document();
   const current=doc&&new URL(this.frame.contentWindow.location.href);
   if(!current||current.pathname!=='/'||current.searchParams.has('fpt-research')||current.searchParams.has('research-demo')){
    this.expectedNavigation=true;ctx.alive();this.frame.src=fullAppEntry(this.entry,location.origin);
   }
   await this.wait(()=>{doc=this.document();if(!doc)return false;
    return [...doc.querySelectorAll('nav[aria-label="Điều hướng chính"],.cdg-workspace-heading button[aria-label="Về trang chủ"]')].some(visible);
   },ctx).catch(error=>{if(error.name==='AbortError')throw error;throw new Error('Hãy đăng nhập, hoàn tất hướng dẫn và chọn vườn ngay trong app, rồi bấm chạy lại. Không tự bỏ qua các bước này.');});
   this.bindManual();return;
  }
  if(step.action==='home'){
   const doc=this.guardUI();if([...doc.querySelectorAll('[data-guide="today-home"]')].some(visible))return;
   const button=[...doc.querySelectorAll('button[data-guide="nav-overview"],.cdg-workspace-heading button[aria-label="Về trang chủ"]')].find(visible);
   if(!button)throw new Error('Chưa có đường về Hôm nay. Xử lý màn hình hiện tại bằng tay trước.');
   ctx.alive();button.click();await this.locate({kind:'selector',selector:'[data-guide="today-home"]'},ctx);return;
  }
  if(step.action==='careChart'){
   const doc=this.guardUI(),tree=doc.querySelector('[data-module="tree-care"]'),overview=doc.querySelector('[data-overview-chart]');
   if(tree&&visible(tree)){const button=findTarget(doc,{kind:'button',text:'Biểu đồ',scope:'[data-module="tree-care"]'});if(!button)throw new Error('Chưa có tab biểu đồ của cây.');ctx.alive();button.click();await this.locate({kind:'selector',selector:'[data-module="tree-care"] nav[aria-label="Chọn chỉ số biểu đồ"]'},ctx);}
   else if(!overview||!visible(overview))throw new Error('Chưa xác định được biểu đồ chăm sóc.');
   const chart=tree||overview;ctx.alive();chart.scrollIntoView({block:'center',behavior:'smooth'});this.highlight(chart);return;
  }
  // An already-achieved destination makes Resume idempotent after a previous click.
  if(step.after){const doc=this.guardUI(),existing=findTarget(doc,step.after);if(existing&&(step.after.kind!=='pressed'||existing.getAttribute('aria-pressed')==='true'))return;}
  let target=step.action==='referencePhoto'?await this.wait(()=>this.guardUI().querySelector('input[aria-label="Chọn ảnh lá từ thư viện"]'),ctx):await this.locate(step.target,ctx,step.contains);ctx.alive();
  if((step.action!=='referencePhoto'&&!visible(target))||target.disabled)throw new Error('Thành phần cần thao tác chưa sẵn sàng.');
  if(step.action!=='referencePhoto')target.scrollIntoView({block:'center',behavior:'smooth'});
  await delay(350,ctx.signal);ctx.alive();
  this.guardUI();if(!target.isConnected)throw new Error('App đã đổi thành phần trong lúc chờ. Đã dừng.');
  if(step.action!=='referencePhoto'){this.highlight(target);await delay(450,ctx.signal);ctx.alive();this.guardUI();if(!target.isConnected)throw new Error('Thành phần đã thay đổi trước khi chạm.');}
  const modal=this.allowedDialog&&this.guardUI().querySelector(this.allowedDialog);
  if(modal&&visible(modal)&&!modal.contains(target))throw new Error('Kịch bản chưa đóng hộp thoại trước khi thao tác bên ngoài.');
  if(step.action==='focus')return;
  if(step.action==='select'){
   if(target.tagName!=='SELECT'||![...target.options].some(o=>o.value===step.value))throw new Error('Không tìm thấy đúng cây theo kịch bản.');
   ctx.alive();if(target.value!==step.value){target.value=step.value;target.dispatchEvent(new Event('change',{bubbles:true}));}
   await this.wait(()=>{const doc=this.guardUI(),current=doc.querySelector('[data-research-panel] select');return current?.selectedOptions[0]?.textContent.includes(step.value.split('-').at(-1));},ctx);return;
  }
  if(step.action==='details'){
   if(target.tagName!=='SUMMARY')throw new Error('Không đúng khung chi tiết.');
   if(!target.parentElement.open){ctx.alive();target.click();}return;
  }
  if(step.action==='referencePhoto'){
   if(target.tagName!=='INPUT'||target.type!=='file')throw new Error('Không đúng chức năng chọn ảnh.');
   if(target.files?.length)throw new Error('App đã có ảnh được chọn. Không ghi đè ảnh của bạn; hãy chạy lại kịch bản nếu muốn dùng ảnh tham khảo.');
   const response=await fetch('/leaf-reference/Leaf_Healthy.jpg',{signal:ctx.signal});
   if(!response.ok)throw new Error('Ảnh tham khảo chưa có trong bản cục bộ.');
   const blob=await response.blob();ctx.alive();
   const transfer=new DataTransfer();transfer.items.add(new File([blob],'Leaf_Healthy.jpg',{type:'image/jpeg'}));
   target.files=transfer.files;target.dispatchEvent(new Event('change',{bubbles:true}));return;
  }
  if(step.action!=='click'||target.tagName!=='BUTTON')throw new Error('Thao tác chưa được cho phép.');
  // Scenarios cannot click controls that save, send, delete, start sensing or pay.
  if(isMutationControl(target.getAttribute('aria-label'))||isMutationControl(target.textContent))throw new Error('Nút ghi/gửi dữ liệu cần người trình bày tự thao tác.');
  if(step.expectedDialog){if(step.expectedDialog!=='dialog[aria-labelledby="metric-detail-title"]')throw new Error('Hộp thoại chưa được duyệt.');this.allowedDialog=step.expectedDialog;this.dialogSeen=false;}
  ctx.alive();target.click();await this.after(step.after,ctx);
 }
}
