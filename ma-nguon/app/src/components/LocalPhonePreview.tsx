import React,{useEffect,useRef,useState} from 'react';
import {Camera,Copy,LoaderCircle,MonitorSmartphone} from 'lucide-react';
import {captureAppScreenshot} from '../services/appScreenshot';

export function shouldShowLocalPhonePreview(host:string,native:boolean,embedded:boolean,width:number,touchDevice=false){
 const local=['localhost','127.0.0.1','[::1]'].includes(host)&&width>=480;
 const publicDesktop=['cdguard-vuon.thenpc47.chatgpt.site','cdguard-vuon.elatedeel35.chatgpt.site'].includes(host)&&width>=700;
 return !native&&!embedded&&!touchDevice&&(local||publicDesktop);
}
/** Run the app in a same-origin phone viewport without wrapping native or embedded views. */
export function LocalPhonePreview({appUrl,showCaptureTools=true}:{appUrl:string;showCaptureTools?:boolean}){
 const iframe=useRef<HTMLIFrameElement>(null),stage=useRef<HTMLDivElement>(null);
 const [scale,setScale]=useState(1),[withFrame,setWithFrame]=useState(true),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const [lastImage,setLastImage]=useState<{url:string;framed:boolean}|null>(null),imageUrl=useRef('');
 useEffect(()=>()=>{if(imageUrl.current)URL.revokeObjectURL(imageUrl.current);},[]);
 const [clock,setClock]=useState(()=>new Date().toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Ho_Chi_Minh'}));
 useEffect(()=>{const timer=setInterval(()=>setClock(new Date().toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Ho_Chi_Minh'})),60000);return()=>clearInterval(timer);},[]);
 useEffect(()=>{
  const element=stage.current;if(!element)return;
  const fit=()=>setScale(Math.min(1,Math.max(.1,Math.min((element.clientWidth-24)/406,(element.clientHeight-20)/860))));
  fit();const observer=new ResizeObserver(fit);observer.observe(element);return()=>observer.disconnect();
 },[]);
 async function capture(){
  if(busy)return;setBusy(true);setNotice('');
  try{
   const doc=iframe.current?.contentDocument;if(!doc)throw new Error('Chưa truy cập được màn hình app. Hãy tải lại trang.');
   const image=await captureAppScreenshot(doc,withFrame,clock),url=URL.createObjectURL(image);
   if(imageUrl.current)URL.revokeObjectURL(imageUrl.current);imageUrl.current=url;setLastImage({url,framed:withFrame});
   const link=document.createElement('a');link.download=withFrame?'CDGuard-Samsung.png':'CDGuard-man-hinh.png';link.href=url;link.click();
   setNotice('Đã yêu cầu tải ảnh PNG. Nếu chưa thấy tệp, bấm Tải lại ảnh vừa chụp.');
  }catch(error){setNotice((error as Error).message);}finally{setBusy(false);}
 }
 async function copyScreenshot(){
  if(busy)return;
  if(!navigator.clipboard?.write||typeof ClipboardItem==='undefined'){
   setNotice('Trình duyệt chưa hỗ trợ sao chép ảnh. Hãy tải ảnh PNG rồi chèn vào slide.');return;
  }
  const doc=iframe.current?.contentDocument;
  if(!doc){setNotice('Chưa truy cập được màn hình app. Hãy tải lại trang.');return;}
  setBusy(true);setNotice('');
  try{
   const image=captureAppScreenshot(doc,withFrame,clock);
   await navigator.clipboard.write([new ClipboardItem({'image/png':image})]);
   setNotice('Đã sao chép ảnh. Bạn có thể dán vào slide bằng Ctrl + V.');
  }catch{
   setNotice('Chưa sao chép được ảnh. Hãy cho phép quyền clipboard hoặc tải ảnh PNG rồi chèn vào slide.');
  }finally{setBusy(false);}
 }
 return <div className="cdg-local-preview">
  {showCaptureTools&&<><header className="cdg-preview-toolbar"><div><strong><MonitorSmartphone size={19}/> Samsung · CDGuard</strong><span>Khung xem trước · chụp giao diện đang mở</span></div>
   <label><input type="checkbox" checked={withFrame} onChange={e=>setWithFrame(e.target.checked)} disabled={busy}/>Kèm khung Samsung</label>
   <button type="button" onClick={capture} disabled={busy}>{busy?<LoaderCircle size={18} className="animate-spin"/>:<Camera size={18}/>} {busy?'Đang tạo ảnh…':'Chụp màn hình app'}</button>
   <button type="button" onClick={copyScreenshot} disabled={busy}><Copy size={18}/> Sao chép ảnh</button>
  </header>
  <div className="cdg-preview-notice" role="status">{notice}{lastImage&&<a href={lastImage.url} download={lastImage.framed?'CDGuard-Samsung.png':'CDGuard-man-hinh.png'}>Tải lại ảnh vừa chụp</a>}</div></>}
  <div className="cdg-preview-stage" ref={stage}><div style={{width:406*scale,height:860*scale}}><div className="cdg-samsung-device" style={{transform:`scale(${scale})`}}>
   <div className="cdg-samsung-screen"><div className="cdg-samsung-status" aria-hidden="true"><span>{clock}</span><i/><b/></div>
    <iframe ref={iframe} title="CDGuard trên điện thoại" src={appUrl} width="390" height="800"/>
    <div className="cdg-samsung-gesture" aria-hidden="true"><span/></div>
   </div>
  </div></div></div>
 </div>;
}
