import React from 'react';
import {durianPhCare} from '../services/durianPhCare';
import {CHART_PH_DOMAIN} from '../config/phRanges';

export function DurianPhSummary({ph,crop='sầu riêng',details=false}:{ph:number|null|undefined;crop?:string;details?:boolean}){
 const care=durianPhCare(ph,crop);if(!care)return null;
 const [min,max]=CHART_PH_DOMAIN, span=max-min;
 const visualPh=Math.max(min,Math.min(max,care.ph)), outside=care.ph<min||care.ph>max;
 const position=(visualPh-min)/span*100;
 return <section className="rounded-2xl border p-3" aria-label="pH phù hợp với cây" style={{background:care.tint,borderColor:care.color}}>
  <div className="flex items-center justify-between gap-2"><span className="text-sm font-bold">pH của cây</span><strong style={{color:care.color}}>{care.symbol} {care.label}</strong></div>
  <div className="relative mb-5 mt-4 h-3 rounded-full bg-slate-200" role="meter" aria-label="pH đã đo; mục tiêu sầu riêng 5,5 đến 6,5" aria-valuemin={min} aria-valuemax={max} aria-valuenow={visualPh} aria-valuetext={outside?`pH đã đo ${care.ph}; ngoài thang hiển thị ${min}–${max}`:undefined}>
   <span className="absolute h-full bg-emerald-600" style={{left:`${(care.target.min-min)/span*100}%`,width:`${(care.target.max-care.target.min)/span*100}%`}}/>
   <span className="absolute -top-1 h-5 w-1 rounded bg-slate-900" style={{left:`${position}%`}}/>
   <span className="absolute top-4 text-[11px]">{min}</span><span className="absolute right-0 top-4 text-[11px]">{max}</span>
  </div>
  <p className="text-sm"><b>{care.ph.toLocaleString('vi-VN',{maximumFractionDigits:2})}</b> · Mục tiêu <b>5,5–6,5</b></p>
  {outside&&<p className="text-xs">pH ngoài thang hiển thị {min}–{max}; giữ nguyên số đo, kiểm tra lại đầu dò và điều kiện đo.</p>}
  {care.state==='above'&&<p className="mt-1 text-sm font-bold text-amber-950">Không bón thêm vôi để nâng pH.</p>}
  {details&&<details className="mt-2 text-sm"><summary className="min-h-10 cursor-pointer py-2 font-bold">Vì sao &amp; việc nên làm</summary><p>{care.reason}</p><ul className="list-disc space-y-2 py-2 pl-5">{care.actions.map(a=><li key={a}>{a}</li>)}</ul><p className="text-xs">Khoảng quản lý tham khảo, không phải ngưỡng gây hại tuyệt đối. Đánh giá pH độc lập với CRS.</p>{care.target.sources.map(s=><a className="mt-2 block text-xs underline" key={s.id} href={s.url!} target="_blank" rel="noreferrer">Nguồn: {s.name}</a>)}</details>}
 </section>;
}
