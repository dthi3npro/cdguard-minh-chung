export function chooseExistingTree(options,preferred=''){
 const candidates=Array.from(options).filter(o=>o.value&&!o.disabled);
 const found=candidates.find(o=>o.value===preferred)||candidates[0];
 if(!found)throw new Error('Vườn chưa có cây để trình diễn. Không tự tạo cây hoặc số đo.');
 return {value:found.value,label:found.textContent};
}
export const isMutationControl=label=>/^(lưu|gửi|xóa|nhập 16|bắt đầu đo)(?:\s|$)/i.test((label||'').replace(/\s+/g,' ').trim());
export async function typeLikeUser(element,text,{signal,alive,delay}){
 const initial=element.value;
 if(initial&&!text.startsWith(initial))throw new Error('Ô chat đang có bản nháp của bạn. Đã dừng để không ghi đè.');
 const win=element.ownerDocument.defaultView;
 const setter=Object.getOwnPropertyDescriptor(win.HTMLTextAreaElement.prototype,'value').set;
 for(let i=initial.length;i<text.length;i++){
  alive();setter.call(element,text.slice(0,i+1));element.dispatchEvent(new win.Event('input',{bubbles:true}));
  await delay(28,signal);
 }
 alive();
}
