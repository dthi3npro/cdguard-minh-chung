import React,{useEffect,useState} from 'react';
import type {Garden} from '../types';
import type {DetailedMeasurement} from '../services/roomStorageService';
import {durianPhCare} from '../services/durianPhCare';
import {fieldJournal,type FieldTask} from '../services/fieldJournalService';

export function PhCareChecklist({garden,reading}:{garden:Garden;reading?:DetailedMeasurement}){
 const [tasks,setTasks]=useState<FieldTask[]>([]),[date,setDate]=useState(''),[notice,setNotice]=useState('');
 useEffect(()=>{setDate('');setNotice('');const reload=()=>{try{setTasks(fieldJournal.listTasks(garden.id));}catch{setNotice('Chưa đọc được checklist đã lưu.');}};reload();return fieldJournal.subscribe(reload);},[garden.id,reading?.id]);
 const care=durianPhCare(reading?.ph,garden.crop);if(!care||!reading||reading.gardenId!==garden.id)return null;
 const research=!!reading.researchSource||!!garden.researchDataset||reading.simulated;
 const done=(key:string)=>tasks.some(t=>t.treeId===reading.spotId&&t.sourceReadingId===reading.id&&t.recommendationKey===key&&t.status==='done');
 const complete=(key:string,title:string)=>{try{const existing=tasks.find(t=>t.treeId===reading.spotId&&t.sourceReadingId===reading.id&&t.recommendationKey===key);const task=existing||fieldJournal.addTask({gardenId:garden.id,treeId:reading.spotId,title,detail:`pH ${reading.ph} · ${care.reason}`,source:'manual',sourceReadingId:reading.id,recommendationKey:key});fieldJournal.completeTask(task.id);setNotice('Đã ghi việc kiểm tra trên máy.');}catch(e){setNotice((e as Error).message);}};
 return <section className="space-y-3 rounded-2xl border bg-white p-3" aria-label="Checklist pH của cây">
  <header className="flex items-center justify-between gap-2"><h4 className="font-extrabold">Việc nên kiểm tra</h4><span className="rounded-lg px-2 py-1 text-xs font-bold" style={{color:care.color,background:care.tint}}>pH {reading.ph.toLocaleString('vi-VN')}</span></header>
  <p className="text-sm">{care.reason}</p>
  {care.actions.map((action,i)=>{const key=`ph-${care.state}-${i}`;return <label key={key} className="flex min-h-12 items-start gap-3 rounded-xl bg-slate-50 p-3 text-sm"><input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-emerald-800" disabled={research||done(key)} checked={done(key)} onChange={()=>complete(key,action)}/><span>{action}</span></label>;})}
  {research?<p className="text-xs text-amber-900">Dữ liệu nghiên cứu · chỉ xem gợi ý, không ghi việc đã làm ngoài vườn.</p>:<details className="text-sm"><summary className="min-h-10 cursor-pointer py-2 font-bold">Hẹn đo kiểm tra lại</summary><p className="mb-2 text-xs">{care.recheck}</p><label>Ngày bạn chọn<input aria-label="Ngày đo kiểm tra lại" type="date" value={date} onChange={e=>setDate(e.target.value)} className="mt-1 min-h-11 w-full rounded-xl border p-2"/></label><button type="button" disabled={!date} className="cdg-secondary-button mt-2 w-full disabled:opacity-40" onClick={()=>{try{fieldJournal.addTask({gardenId:garden.id,treeId:reading.spotId,title:'Đo kiểm tra lại pH',detail:`Theo lần đo ${reading.id}; pH ${reading.ph}. Lịch do người dùng chọn.`,source:'manual',sourceReadingId:reading.id,dueAt:Date.parse(`${date}T09:00:00+07:00`)});setDate('');setNotice('Đã thêm lịch vào Việc cần làm.');}catch(e){setNotice((e as Error).message);}}}>Thêm vào Việc cần làm</button></details>}
  {notice&&<p role="status" className="text-xs">{notice}</p>}
 </section>;
}
