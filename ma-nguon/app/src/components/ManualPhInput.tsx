import React, {useRef,useState} from 'react';
import type {Garden,CornerIndex} from '../types';
import {moduleChatAccount} from '../services/moduleChatHistory';
import {manualPhKey,manualPhId,notifyManualPhChanged,paperPhMethod,meterPhMethod,readManualPh,syncManualPh,type ManualPh} from '../services/manualPhStorage';
import {preparePhIndex} from '../services/phIndex';
import {roomStorageService} from '../services/roomStorageService';
import {effectiveTreeGarden} from '../services/treeCareContext';

const colors=['#bb3046','#d04445','#e16146','#ed8343','#efa445','#e5bd48','#bdc848','#78af51','#4d9c64','#389884','#348c9b','#497eab','#5d71ad','#7364a8','#825a98'];

export function ManualPhInput({garden,treeId,corner,mode='paper',disabled=false,saveLabel='Lưu pH',onSaved}:{garden:Garden;treeId:string;corner:CornerIndex;mode?:'paper'|'meter';disabled?:boolean;saveLabel?:string;onSaved?:(reading:ManualPh)=>void}){
 const owner=moduleChatAccount();
 const key=manualPhKey(owner);
 const guest=owner==='guest-device';
 const [input,setInput]=useState('');
 const [halfSteps,setHalfSteps]=useState(false);
 const paper=mode==='paper';
 const method=paper?paperPhMethod:meterPhMethod;
 const raw=input.trim();
 const value=/^\d+(?:[.,]\d+)?$/.test(raw)?Number(raw.replace(',','.')):NaN;
 const ph=Number.isFinite(value)&&value>=0&&value<=14?value:null;
 const [saved,setSaved]=useState<ManualPh|null>(null);
 const [notice,setNotice]=useState('');
 const [sending,setSending]=useState(false);
 const writing=useRef(false);

 async function write(reading:ManualPh|null){
  if(writing.current||disabled||!treeId||(!reading&&ph===null))return;
  writing.current=true;setSending(true);
  let stored=reading;
  let savedLocally=!!reading;
  try{
   if(!stored&&ph!==null){
    stored={id:manualPhId(),gardenId:garden.id,treeId,corner,ph,method,timestamp:Date.now(),...(!guest?{cloud:'pending'}:{})};
    localStorage.setItem(key,JSON.stringify([stored,...readManualPh(key)]));
    notifyManualPhChanged();
    savedLocally=true;
    setSaved(stored);setInput('');
    onSaved?.(stored);
   }
   if(!stored)return;
   setNotice('Đã lưu trên máy.');
   if(guest)return;
   if(!navigator.onLine){setNotice('Đã lưu trên máy. Có mạng rồi bấm Gửi lại Firebase.');return;}
   await syncManualPh(owner,stored);
   setNotice('Đã lưu và đồng bộ Firebase.');
  }catch(error){
   const detail=error instanceof Error&&/^Firebase trả về HTTP \d+\.$/.test(error.message)?' '+error.message:'';
   setNotice(savedLocally?'Đã lưu trên máy, chưa hoàn tất đồng bộ Firebase.'+detail:'Chưa lưu được trên máy. Kiểm tra dung lượng rồi thử lại.');
  }finally{writing.current=false;setSending(false);}
 }

 let history:ManualPh[]=[];
 try{
  const own=readManualPh(key);
  const ids=new Set(own.map(row=>row.id));
  history=[...own,...readManualPh('cdguard_manual_ph_v1').filter(row=>!ids.has(row.id))]
   .filter(row=>row.gardenId===garden.id&&row.treeId===treeId&&row.corner===corner&&row.method===method);
 }catch{/* A save reports unreadable storage. */}
 const visible=history.filter((row,i)=>i<5||row.cloud==='pending');
 const currentSaved=saved?.gardenId===garden.id&&saved.treeId===treeId&&saved.corner===corner&&saved.method===method?saved:null;
 const tree=treeId?roomStorageService.getTreeLocations(garden.id).find(item=>item.id===treeId):undefined;
 const currentPh=ph??currentSaved?.ph;
 const now=Date.now();
 const measuredAt=ph===null&&currentSaved?currentSaved.timestamp:now;
 const analysis=treeId&&currentPh!=null?preparePhIndex(currentPh,effectiveTreeGarden(garden,tree),{
  gardenId:garden.id,treeId,measurementId:ph===null?currentSaved?.id??null:null,measuredAt,source:method,
 },now).analysis:undefined;
 return <section aria-label={paper?'Nhập pH bằng giấy thử':'Nhập số từ máy đo pH'} className="space-y-3 rounded-xl border border-emerald-200 p-3 text-sm">
  {paper?<><details className="cdg-disclosure">
   <summary className="font-bold">Hướng dẫn đọc và lưu pH</summary>
   <ol className="mt-2 list-decimal space-y-2 pl-5">
    <li>Chọn cây và góc lấy mẫu. Chuẩn bị mẫu và dùng giấy theo hướng dẫn của bộ thử đất.</li>
    <li>Canh thời gian theo hộp. So các vạch màu trên giấy với bảng màu in kèm.</li>
    <li>Bấm số khớp trên app rồi bấm {saveLabel}. Mở Mốc 0,5 nếu bảng trên hộp có số như 5,5 hoặc 6,5.</li>
   </ol>
   <a className="mt-3 inline-flex min-h-11 items-center font-bold text-emerald-900 underline" href="https://www.youtube.com/watch?v=cz0camw6ApA" target="_blank" rel="noopener noreferrer">Xem video đối màu giấy thử trên YouTube ↗</a>
   <p className="text-xs text-slate-600">Video minh họa đọc màu trong dung dịch. Chuẩn bị mẫu đất theo hướng dẫn của bộ thử bạn dùng.</p>
  </details>
  <fieldset className="space-y-2">
   <legend className="mb-1 font-bold">Chọn mốc pH</legend>
   <p>Màu trên app chỉ minh họa. Bấm số đọc trên bảng in của hộp.</p>
   <div role="group" aria-label="Dải mốc pH" className="grid grid-cols-2 gap-2">
    <button type="button" aria-pressed={!halfSteps} onClick={()=>setHalfSteps(false)} className="min-h-11 rounded-lg border border-slate-200 px-2 font-bold aria-pressed:border-emerald-800 aria-pressed:bg-emerald-100">Mốc nguyên</button>
    <button type="button" aria-pressed={halfSteps} onClick={()=>setHalfSteps(true)} className="min-h-11 rounded-lg border border-slate-200 px-2 font-bold aria-pressed:border-emerald-800 aria-pressed:bg-emerald-100">Mốc 0,5</button>
   </div>
   <div className="grid grid-cols-5 gap-1.5">
    {(halfSteps?colors.slice(0,-1):colors).map((color,index)=>{
     const value=halfSteps?index+0.5:index;
     const label=value.toLocaleString('vi-VN');
     const swatch=halfSteps?`linear-gradient(90deg, ${color}, ${colors[index+1]})`:color;
     return <button key={value} type="button" disabled={disabled||sending} aria-label={`Chọn pH ${label}`}
     aria-pressed={ph===value} onClick={()=>{setInput(String(value));setNotice('');}}
     className="flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-lg border border-slate-200 bg-white text-xs font-bold aria-pressed:border-emerald-800 aria-pressed:bg-emerald-100 aria-pressed:ring-1 aria-pressed:ring-emerald-800">
     <span aria-hidden="true" className="h-2 w-5 rounded-full" style={{background:swatch}}/>{label}
    </button>})}
   </div>
  </fieldset></>:<>
   <label className="block font-bold">Số đọc trên máy đo pH
    <input type="text" inputMode="decimal" value={input} disabled={disabled||sending} placeholder="Ví dụ: 5,8"
     aria-invalid={!!raw&&ph===null} onChange={e=>{setInput(e.target.value);setNotice('');}}
     className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 py-2 text-base" />
   </label>
   <p>Gõ đúng số đang hiện trên máy. Có thể dùng dấu phẩy hoặc dấu chấm.</p>
   {!!raw&&ph===null&&<p role="alert" className="text-red-800">Nhập một số pH từ 0 đến 14.</p>}
  </>}
  <button type="button" disabled={disabled||sending||!treeId||ph===null} onClick={()=>void write(null)} className="cdg-primary-button w-full disabled:opacity-50">
   {sending?'Đang lưu…':ph===null?saveLabel:`${saveLabel} ${ph.toLocaleString('vi-VN',{maximumFractionDigits:20})}`}
  </button>
  {!treeId&&<p>Chọn cây trước khi lưu.</p>}
  {guest&&<p className="text-slate-600">Chế độ khách lưu trên máy. Đăng nhập Google để gửi các lần đo mới lên Firebase.</p>}
  {notice&&<p role="status">{notice}</p>}
  {analysis&&<p className="rounded-xl bg-emerald-50 p-3" aria-live="polite">
   {ph!==null?'Xem trước':'pH đã lưu'} · pH {currentPh?.toLocaleString('vi-VN',{maximumFractionDigits:20})} · {method}
   {analysis.status==='research'&&analysis.crsDisplay!=null
    ?` · CRS (Dự đoán độ linh động Cadimi): ≈ ${analysis.crsDisplay.toLocaleString('vi-VN',{maximumFractionDigits:paper?0:2})}/100 · ${analysis.L?'pH + Vôi':'Chỉ pH'}`
    :` · ${analysis.phExtrapolated?'Ngoài miền hiệu chỉnh CRS (pH 4,445–7,565).':'Chưa có điểm hợp lệ trên thang CRS 0–100.'} Vẫn xem được việc cần làm trong Giải pháp.`}
  </p>}
  {paper&&analysis&&<p className="text-xs text-slate-600">Giấy thử dùng để sàng lọc. Nếu kết quả có thể làm đổi hướng xử lý, xác nhận pH bằng máy tại cùng góc và độ sâu.</p>}
  {visible.length>0&&<div className="space-y-1"><b>{paper?'Số đo giấy thử tại góc này':'Số từ máy đo pH tại góc này'}</b>{visible.map(row=><div key={row.id} className="flex items-center justify-between gap-2">
   <span>pH {row.ph.toLocaleString('vi-VN')} · {new Date(row.timestamp).toLocaleString('vi-VN')}{row.cloud==='synced'?' · Đã đồng bộ':''}</span>
   {row.cloud==='pending'&&<button type="button" disabled={disabled||sending} onClick={()=>void write(row)} className="min-h-11 shrink-0 font-bold text-emerald-900 underline">Gửi lại Firebase</button>}
  </div>)}</div>}
 </section>;
}
