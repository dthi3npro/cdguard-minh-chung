import React,{useEffect,useRef,useState} from 'react';
import type {Garden} from '../types';
import {SoilTextureField} from './SoilTextureField';
import {GardenLimingField} from './GardenLimingField';
import {soilTextureLabel,normalizeSoilTexture} from '../config/soilParams';
import {limingSummary} from '../services/gardenLiming';
import {saveGardenSoilProfile} from '../services/gardenSoilProfile';
import {roomStorageService} from '../services/roomStorageService';

export function GardenSoilProfile({garden,onSaved,step=false}:{garden:Garden;onSaved:(garden:Garden)=>void;step?:boolean}){
 const [open,setOpen]=useState(false),[notice,setNotice]=useState('');
 return <section className="rounded-2xl border border-emerald-200 bg-white p-3" data-guide="garden-soil-profile">
  <div className="flex flex-wrap items-center justify-between gap-2"><div className="min-w-0"><h2 className="font-bold text-emerald-950">{step&&`${normalizeSoilTexture(garden.soilTexture)!=='unknown'&&garden.limingHistory?.status&&garden.limingHistory.status!=='unknown'?'✓ ':''}1. `}Sa cấu &amp; vôi của vườn</h2><p className="text-xs text-slate-600">{soilTextureLabel(garden.soilTexture)} · dùng chung mọi cây</p></div><button type="button" onClick={()=>{setNotice('');setOpen(true);}} className="min-h-12 rounded-xl bg-emerald-900 px-3 py-2 text-sm font-bold text-white">Nhập / cập nhật</button></div>
  <p className="mt-2 break-words text-sm text-slate-700">{limingSummary(garden.limingHistory)}</p>
  {notice&&<p role="status" className="mt-2 text-sm font-semibold text-emerald-800">{notice}</p>}
  {open&&<SoilEditor garden={garden} onClose={()=>setOpen(false)} onSaved={next=>{onSaved(next);setNotice('Đã lưu sa cấu và vôi của vườn trên thiết bị này.');setOpen(false);}}/>}
 </section>;
}
function SoilEditor({garden,onClose,onSaved}:{garden:Garden;onClose:()=>void;onSaved:(garden:Garden)=>void}){
 const dialog=useRef<HTMLDialogElement>(null);
 const [texture,setTexture]=useState(garden.soilTexture),[lime,setLime]=useState(garden.limingHistory),[error,setError]=useState('');
 useEffect(()=>{const prior=document.activeElement as HTMLElement|null;dialog.current?.showModal();return()=>prior?.focus();},[]);
 const logs=roomStorageService.getConfigHistory(garden.id,'garden').filter(row=>row.changes?.some(c=>c.field==='limingHistory'||c.field==='soilTexture'));
 return <dialog ref={dialog} onCancel={e=>{e.preventDefault();onClose();}} aria-label="Sa cấu và vôi chung của vườn" className="fixed inset-0 m-auto max-h-[92dvh] w-[calc(100%_-_20px)] max-w-md overflow-y-auto rounded-3xl border bg-white p-4 text-emerald-950 backdrop:bg-black/40">
  <form className="space-y-4" onSubmit={e=>{e.preventDefault();try{const saved=saveGardenSoilProfile(garden.id,{soilTexture:texture,limingHistory:lime});onSaved(saved);}catch(cause){setError((cause as Error).message);}}}>
   <header className="flex items-center justify-between gap-2"><div><h1 className="text-xl font-extrabold">Sa cấu &amp; vôi của vườn</h1><p className="text-sm">{garden.name}</p></div><button type="button" aria-label="Đóng sa cấu và vôi" className="min-h-11 min-w-11 rounded-full bg-slate-100" onClick={onClose}>✕</button></header>
   <p className="rounded-xl bg-emerald-50 p-3 text-sm">{garden.id==='demo-vuon-c'?'Vườn C dùng thử: bạn tự chọn sa cấu và nhập lịch sử vôi cho cả 9 cây. Các lần sửa được lưu trong nhật ký.':'Nhập một lần cho cả vườn. Sa cấu đã xác định được giữ cố định; vôi có thể cập nhật sau mỗi lần bón.'}</p>
   <SoilTextureField value={texture} fixed={garden.id!=='demo-vuon-c'&&normalizeSoilTexture(garden.soilTexture)!=='unknown'} onChange={setTexture} address={[garden.address,garden.ward,garden.province].filter(Boolean).join(', ')}/>
   <GardenLimingField province={garden.province} ward={garden.ward} value={lime} onChange={setLime}/>
   <details className="cdg-disclosure"><summary>Lịch sử thay đổi sa cấu / vôi ({logs.length})</summary><div className="space-y-3">{logs.length?logs.map(log=><article key={log.id} className="rounded-xl border p-3 text-sm"><b>{log.dateStr}</b>{log.changes?.filter(c=>c.field==='limingHistory').map((c,i)=><div key={i}><p>Trước: {limingSummary(c.oldVal)}</p><p>Sau: {limingSummary(c.newVal)}</p></div>)}{log.changes?.filter(c=>c.field==='soilTexture').map((c,i)=><p key={i}>Sa cấu: {soilTextureLabel(c.oldVal)} → {soilTextureLabel(c.newVal)}</p>)}</article>):<p className="text-sm">Chưa có thay đổi nào được ghi ở đây. Hồ sơ cũ vẫn được giữ.</p>}</div></details>
   {error&&<p role="alert" className="text-sm font-semibold text-red-800">{error}</p>}
   <p className="text-xs text-slate-600">Lưu trên thiết bị này và đi theo bản sao lưu vườn. Không thay đổi CRS hay lịch sử số đo.</p>
   <button type="submit" className="cdg-primary-button w-full">Lưu sa cấu &amp; vôi của vườn</button>
  </form>
 </dialog>;
}
