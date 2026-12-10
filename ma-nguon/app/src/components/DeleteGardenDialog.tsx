import React,{useEffect,useRef,useState} from 'react';
import type {Garden} from '../types';
import {downloadGardenBackup} from '../services/gardenBackup';
import {roomStorageService} from '../services/roomStorageService';
import {gardenFieldGroups,gardenFieldRows} from '../services/gardenFieldData';
export function DeleteGardenDialog({garden,onDelete,onClose}:{garden:Garden;onDelete:(id:string)=>void;onClose:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null),[backup,setBackup]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 useEffect(()=>{dialog.current?.showModal();},[]);
 const trees=Math.max(roomStorageService.getTreeLocations(garden.id).length,gardenFieldGroups(garden.id).length);
 const rows=roomStorageService.getStoredMeasurements(garden.id).filter(r=>r.gardenId===garden.id).length;
 const count=Math.max(rows,gardenFieldRows(garden.id).length);
 function remove(){setBusy(true);setError('');try{onDelete(garden.id);onClose();}catch(e){setError(e instanceof Error?e.message:'Chưa xóa được. Dữ liệu vẫn được giữ.');setBusy(false);}}
 return <dialog ref={dialog} onClose={onClose} aria-labelledby="delete-garden-title" className="fixed inset-0 m-auto w-[min(94vw,28rem)] max-h-[90dvh] overflow-y-auto rounded-3xl border bg-white p-5 text-emerald-950 shadow-xl backdrop:bg-black/40">
  <h2 id="delete-garden-title" className="text-xl font-extrabold">Bạn chắc muốn xóa vườn?</h2><p className="mt-3 font-bold break-words">{garden.name}</p><p className="mt-1 text-sm">{trees} cây · {count} số đo trên máy / nguồn có sẵn</p>
  <p className="mt-3 text-sm">Bạn có muốn lưu một bản sao trước không?</p><p className="mt-2 text-xs text-slate-600">Vườn được gỡ khỏi danh sách trên máy này. Lịch sử gốc vẫn giữ để khôi phục; không xóa dữ liệu Firebase.</p>
  <div className="mt-4 space-y-3">{!backup?<button type="button" disabled={busy} className="cdg-primary-button w-full" onClick={()=>{setError('');try{downloadGardenBackup(garden);setBackup(true);}catch(e){setError((e as Error).message);}}}>Sao lưu trước khi xóa</button>:<><p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm">Đã yêu cầu tải tệp .cdguard.json. Kiểm tra mục Tải xuống; chỉ bấm xóa khi bạn đã giữ được tệp.</p><button type="button" disabled={busy} className="min-h-12 w-full rounded-xl bg-red-700 p-3 font-bold text-white" onClick={remove}>Đã lưu tệp, xóa vườn</button></>}
   {!backup&&<button type="button" disabled={busy} className="min-h-12 w-full rounded-xl border border-red-300 p-3 font-bold text-red-800" onClick={remove}>Xóa không sao lưu</button>}
   <button type="button" disabled={busy} className="cdg-secondary-button w-full" onClick={onClose}>Hủy, giữ lại vườn</button>
  </div>{error&&<p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-900">{error}</p>}
 </dialog>;
}
