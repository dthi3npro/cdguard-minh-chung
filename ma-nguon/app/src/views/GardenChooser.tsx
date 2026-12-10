import {downloadGardenBackup} from '../services/gardenBackup';
import {DeleteGardenDialog} from '../components/DeleteGardenDialog';
import {removedGardens,permanentlyRemoveGarden,isProtectedGarden} from '../services/gardenRemoval';
import {gardenFieldRows,gardenFieldGroups,gardenFieldCrsSummary,NGUYEN_KHOI_ID,NGUYEN_KHOI_ESTIMATED_AREA} from '../services/gardenFieldData';
import {currentGardenCrs} from '../services/currentGardenCrs';
import React,{useEffect,useState} from 'react';
import {Plus,Trees,ArrowRight,ArrowLeft,Check,Trash2} from 'lucide-react';
import type {Garden} from '../types';
import {roomStorageService} from '../services/roomStorageService';
export function GardenChooser({gardens,onSelect,onCreate,onHelp,currentGardenId,onBack,onDelete,onRestore,onOpenGardenC,showPreset=false}:{gardens:Garden[];onSelect:(id:string)=>void;onCreate:()=>void;onHelp:()=>void;currentGardenId?:string;onBack?:()=>void;onDelete?:(id:string)=>void;onRestore?:(id:string)=>void;onOpenGardenC?:()=>void;showPreset?:boolean}){
 const [deleting,setDeleting]=useState<Garden|null>(null),[permanent,setPermanent]=useState<Garden|null>(null),[error,setError]=useState('');
 const archived=(()=>{try{return removedGardens().filter(item=>!gardens.some(g=>g.id===item.garden.id));}catch{return [];}})();
 const [,refresh]=useState(0);useEffect(()=>{const update=()=>refresh(v=>v+1);const unsub=roomStorageService.subscribeTreeLocations(update);window.addEventListener('cdguard:measurements-changed',update);return()=>{unsub();window.removeEventListener('cdguard:measurements-changed',update);};},[]);
 return <section aria-label="Danh sách vườn" className="cdg-garden-chooser min-h-full bg-[#f5f7f5] p-3 pb-4 text-emerald-950">
  <header className="flex items-center gap-3">{onBack&&<button type="button" onClick={onBack} className="cdg-compact-back" aria-label="Quay lại Hôm nay"><ArrowLeft size={21}/></button>}<h1 className="pt-4 text-3xl font-extrabold">{onBack?'Vườn đã lưu':'Vườn của bạn'}</h1></header>
  <p className="mb-5 mt-2 text-slate-600">{gardens.length} vườn · chọn một vườn để mở</p>
  <button data-guide="create-garden" type="button" onClick={onCreate} className="mb-5 flex min-h-28 w-full items-center justify-center gap-3 rounded-3xl bg-emerald-900 p-5 text-2xl font-extrabold text-white"><Plus size={32}/>Tạo vườn</button>
  {showPreset&&<p className="mb-3 text-sm text-emerald-900">Tạo vườn với tên và số cây. Có thể dùng mẫu điền nhanh, rồi bổ sung sa cấu và lịch sử vôi.</p>}
  {!gardens.length&&<p className="rounded-2xl bg-white p-5">Tạo hồ sơ vườn, rồi thêm cây tại từng ô.</p>}
  <div className="space-y-3">{gardens.map(g=>{
   const trees=roomStorageService.getTreeLocations(g.id),ids=new Set(trees.map(t=>t.id)),records=roomStorageService.getMeasurements(g.id).filter(r=>ids.has(r.spotId)&&!r.simulated&&!/^demo[-_]/i.test(r.id)&&!/mô phỏng/i.test(r.notes||'')).sort((a,b)=>b.timestamp-a.timestamp),crs=records.find(r=>r.crs!=null&&Number.isFinite(r.crs));
   const current=g.id===currentGardenId,source=gardenFieldRows(g.id),currentCrs=currentGardenCrs(g.id,trees.map(t=>t.id),records),fieldCrs=gardenFieldCrsSummary(g.id);
   const treeCount=Math.max(trees.length,gardenFieldGroups(g.id).length);
   const estimatedArea=g.areaEstimated===true&&g.area>0||g.id===NGUYEN_KHOI_ID&&g.area===NGUYEN_KHOI_ESTIMATED_AREA;
   const area=estimatedArea?`Khoảng ${Math.round(g.area*1000).toLocaleString('vi-VN')} m² (ước tính)`:Number.isFinite(g.area)&&g.area>0
    ?`${(g.area*1000).toLocaleString('vi-VN')} m²`
    :treeCount?`Khoảng ${Math.round(treeCount*3500/15).toLocaleString('vi-VN')} m² (ước tính)`:'Diện tích chưa nhập';
   const raw=roomStorageService.getRawMeasurements(g.id).filter(r=>!r.simulated&&!/^demo[-_]/i.test(r.id)&&!/mô phỏng/i.test(r.notes||''));
   const imported=[...new Map(raw.filter(r=>r.id.startsWith('firebase-history-')&&r.dayStr==='2026-11-20').map(r=>[r.id,r])).values()];
   const sourceIds=new Set(source.map(r=>r.id));
   const recent=[...new Map(raw.filter(r=>!sourceIds.has(r.id)).map(r=>[r.id,r])).values()];
   const recentCount=recent.length;
   const readingCount=new Set([...raw,...source].map(r=>r.id)).size;
   const perTree=new Map<string,number>();
   for(const record of recent)if(ids.has(record.spotId))perTree.set(record.spotId,(perTree.get(record.spotId)??0)+1);
   const counts=[...perTree.values()],min=Math.min(...counts),max=Math.max(...counts);
   const samplesPerTree=perTree.size&&min===max?`${min} số đo / cây`
    :perTree.size?`${min}–${max} số đo / cây`:'';
   return <article key={g.id}><button type="button" data-garden-entry={g.id} onClick={()=>onSelect(g.id)} aria-current={current?'true':undefined} className={`w-full rounded-2xl border p-4 text-left ${current?'border-emerald-700 bg-emerald-50':'border-emerald-200 bg-white'}`}>
    <span className="flex items-center gap-3"><Trees size={30} className="shrink-0"/><strong className="min-w-0 flex-1 break-words text-xl">{g.name}</strong>{current?<Check size={22} className="shrink-0"/>:<ArrowRight size={22} className="shrink-0"/>}</span>
    {current&&<span className="mt-2 inline-block rounded-full bg-emerald-900 px-2 py-1 text-xs font-bold text-white">Đang mở</span>}
    <span className="mt-3 block text-sm">{area} · {treeCount} cây{!source.length&&!imported.length&&<> · {new Set(records.map(r=>r.spotId)).size} đã đo</>}</span>
    {readingCount>0&&<span className="mt-2 block font-bold text-emerald-800">{imported.length?recentCount:readingCount} số đo{samplesPerTree&&` · ${samplesPerTree}`}</span>}
    {imported.length>0&&(recentCount!==imported.length||readingCount!==recentCount)&&<span className="block text-xs text-slate-600">{imported.length} số đo ngày 20/11/2026{readingCount!==recentCount&&` · ${readingCount} số đo gồm cả lịch sử cũ`}</span>}
    <span className="mt-2 block text-sm text-slate-600">{currentCrs.mean!==null?`CRS trung bình từ số đo đã lưu: ${currentCrs.mean.toLocaleString('vi-VN',{maximumFractionDigits:2})} · ${currentCrs.count} cây`:fieldCrs.mean!==null?`CRS trung bình lịch sử: ${fieldCrs.mean.toLocaleString('vi-VN',{maximumFractionDigits:2})} · ${fieldCrs.count}/${fieldCrs.total} cây đủ số đo`:crs?`CRS đã lưu: ${crs.crs} · ${new Date(crs.timestamp).toLocaleDateString('vi-VN')}`:'CRS: chưa có số liệu'}</span>
   </button>{onDelete&&<div className="flex justify-end px-2"><button type="button" aria-label={`Xóa vườn ${g.name}`} onClick={()=>setDeleting(g)} className="flex min-h-11 items-center gap-1 rounded-lg px-3 text-sm font-semibold text-red-800"><Trash2 size={16}/>Xóa vườn</button></div>}</article>;
  })}</div>
  {onOpenGardenC&&!gardens.some(g=>g.id==='demo-vuon-c')&&<button type="button" data-garden-entry="demo-vuon-c" onClick={onOpenGardenC} className="mt-3 w-full rounded-2xl border border-emerald-200 bg-white p-4 text-left">
   <span className="flex items-center gap-3"><Trees size={30} aria-hidden="true"/><strong className="flex-1 text-xl">Vườn C</strong><ArrowRight size={22} aria-hidden="true"/></span>
   <span className="mt-2 inline-block rounded-full bg-amber-100 px-2 py-1 text-xs font-bold text-amber-950">Dữ liệu giả lập</span>
   <span className="mt-2 block text-sm">9 cây · 7 ngày đo · Xem giải pháp từng cây</span>
  </button>}
  {archived.length>0&&onRestore&&<details className="cdg-disclosure mt-4"><summary>Vườn đã xóa · Khôi phục ({archived.length})</summary>{archived.map(item=><div key={item.garden.id} className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3"><span className="break-words text-sm">{item.garden.name}</span><div className="flex gap-2"><button type="button" className="cdg-secondary-button shrink-0 text-sm" onClick={()=>{try{onRestore(item.garden.id);setError('');}catch(e){setError((e as Error).message);}}}>Khôi phục</button>{!isProtectedGarden(item.garden.id)&&<button type="button" aria-label={`Xóa hẳn ${item.garden.name}`} className="min-h-11 rounded-xl border border-red-300 px-3 text-sm font-bold text-red-800" onClick={()=>setPermanent(item.garden)}>Xóa hẳn</button>}</div></div>)}</details>}
  {error&&<p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
  {deleting&&onDelete&&<DeleteGardenDialog garden={deleting} onClose={()=>setDeleting(null)} onDelete={onDelete}/>}
  {permanent&&<div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"><div role="dialog" aria-modal="true" aria-labelledby="permanent-garden-title" className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl"><h2 id="permanent-garden-title" className="text-xl font-bold">Xóa hẳn {permanent.name}?</h2><p className="mt-3 text-sm">Hồ sơ, cây, số đo và lịch sử liên quan trên máy sẽ bị xóa và không thể khôi phục từ đây. Bản sao đã tải và dữ liệu trên Firebase không bị xóa.</p><button type="button" className="cdg-secondary-button mt-4 w-full" onClick={()=>{try{downloadGardenBackup(permanent);setError('Đã yêu cầu tải bản sao. Kiểm tra tệp trước khi xóa.');}catch(e){setError((e as Error).message);}}}>Sao lưu trước khi xóa hẳn</button>{error&&<p role="status" className="mt-2 text-sm">{error}</p>}<div className="mt-4 flex gap-2"><button type="button" className="cdg-secondary-button flex-1" onClick={()=>setPermanent(null)}>Hủy</button><button type="button" className="min-h-12 flex-1 rounded-xl bg-red-700 px-3 font-bold text-white" onClick={()=>{try{permanentlyRemoveGarden(permanent.id);setPermanent(null);setError('');refresh(v=>v+1);}catch(e){setError((e as Error).message);setPermanent(null);}}}>Xác nhận xóa hẳn</button></div></div></div>}
  <button type="button" onClick={onHelp} className="cdg-secondary-button mt-5 w-full">Xem lại hướng dẫn</button>
 </section>;
}
