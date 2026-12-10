export const PHONE_SCREEN={width:390,height:800,status:28,gesture:16,bezel:8} as const;
export function screenshotSize(withFrame:boolean){
 const p=PHONE_SCREEN;
 return withFrame?{width:p.width+p.bezel*2,height:p.height+p.status+p.gesture+p.bezel*2}:{width:p.width,height:p.height};
}
/** Capture real same-origin app DOM; no screenshot or content is uploaded. */
export async function captureAppScreenshot(doc:Document,withFrame:boolean,clock:string):Promise<Blob>{
 const shell=doc.querySelector('.cdg-phone-shell');
 if(!shell||shell.textContent?.trim()==='Đang mở CDGuard…')throw new Error('App đang tải. Đợi màn hình mở xong rồi chụp lại.');
 const {toSvg}=await import('html-to-image');
 await doc.fonts.ready;
 const root=doc.documentElement;
 const scrolls=Array.from(root.querySelectorAll<HTMLElement>('*')).filter(node=>node.scrollTop||node.scrollLeft)
  .map((node,index)=>({node,id:String(index),top:node.scrollTop,left:node.scrollLeft,old:node.getAttribute('data-cdg-shot-scroll')}));
 // Restore scrolling in the cloned SVG only; do not scroll or rearrange the live app.
 let uri:string;
 try{
  scrolls.forEach(item=>item.node.setAttribute('data-cdg-shot-scroll',item.id));
  uri=await toSvg(root,{width:PHONE_SCREEN.width,height:PHONE_SCREEN.height,pixelRatio:2,skipFonts:true,
   backgroundColor:'#f5f7f5',filter:node=>!['SCRIPT','NOSCRIPT'].includes(node.nodeName)});
 }finally{
  scrolls.forEach(item=>item.old===null?item.node.removeAttribute('data-cdg-shot-scroll'):item.node.setAttribute('data-cdg-shot-scroll',item.old));
 }
 const svg=new DOMParser().parseFromString(decodeURIComponent(uri.slice(uri.indexOf(',')+1)),'image/svg+xml');
 for(const item of scrolls){
  const clone=svg.querySelector(`[data-cdg-shot-scroll="${item.id}"]`);
  if(!clone)continue;
  for(const child of Array.from(clone.children) as HTMLElement[]){
   if(!child.style||child.style.position==='fixed')continue;
   const transform=child.style.transform==='none'?'':child.style.transform;
   child.style.transform=`translate(${-item.left}px, ${-item.top}px) ${transform}`;
  }
 }
 const image=new Image();
 await new Promise<void>((resolve,reject)=>{image.onload=()=>resolve();image.onerror=()=>reject(new Error('Chưa tạo được ảnh giao diện. Đợi các ảnh trong app tải xong rồi thử lại.'));image.src=`data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;});
 const size=screenshotSize(withFrame),canvas=document.createElement('canvas');canvas.width=size.width*2;canvas.height=size.height*2;
 const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Trình duyệt chưa tạo được ảnh PNG.');ctx.scale(2,2);
 if(withFrame){
  const p=PHONE_SCREEN,b=p.bezel;
  ctx.fillStyle='#171b20';ctx.beginPath();ctx.roundRect(0,0,size.width,size.height,34);ctx.fill();
  ctx.save();ctx.beginPath();ctx.roundRect(b,b,p.width,size.height-b*2,27);ctx.clip();
  ctx.fillStyle='#f5f7f5';ctx.fillRect(b,b,p.width,size.height-b*2);
  ctx.fillStyle='#203a31';ctx.font='600 11px system-ui';ctx.fillText(clock,b+16,b+18);
  ctx.beginPath();ctx.arc(size.width/2,b+14,4.5,0,Math.PI*2);ctx.fillStyle='#141920';ctx.fill();
  ctx.strokeStyle='#203a31';ctx.lineWidth=1;ctx.strokeRect(size.width-b-31,b+9,17,8);ctx.fillRect(size.width-b-13,b+11,2,4);
  ctx.drawImage(image,b,b+p.status,p.width,p.height);
  ctx.fillStyle='#203a31';ctx.beginPath();ctx.roundRect(size.width/2-44,size.height-b-8,88,3,2);ctx.fill();ctx.restore();
 }else ctx.drawImage(image,0,0,size.width,size.height);
 return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Chưa tạo được tệp PNG.')),'image/png'));
}
