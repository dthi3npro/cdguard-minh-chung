import React,{useState} from 'react';
import type {Garden} from '../types';
import {saveWaterReading,listWaterReadings} from '../services/waterReadingService';
import {approximateSalinity,evaluateAlerts} from '../alerts/evaluateAlerts';
import {ALERT_SOURCES} from '../alerts/config';
export function WaterReadingPanel({garden}:{garden:Garden}) {
  const [ec,setEC]=useState(''),[at,setAt]=useState(''),[notice,setNotice]=useState(''),[revision,refresh]=useState(0);
  void revision;
  const p=garden.careProfile,enabled=p?.ecChannelVerified&&p.ecVerificationReference?.trim()&&p.waterProbeSupported&&p.waterProbeReference?.trim();
  let rows:ReturnType<typeof listWaterReadings>=[];
  try {rows=listWaterReadings(garden.id);} catch {return <p role="alert">Không đọc được lịch sử nước trên máy; chưa ghi đè dữ liệu.</p>;}
  return <section className="space-y-3 rounded-2xl border bg-white p-4"><h3 className="text-xl font-bold">Đo nước tưới · lưu riêng</h3><p>Ghi kết quả từ máy đo nước phù hợp, EC theo µS/cm. Không lấy số đo đất đổi tên thành nước.</p>
    {!enabled&&<p className="rounded-xl bg-amber-50 p-3">Chưa bật: cần xác nhận đầu dò hỗ trợ đo nước và tài liệu kiểm định EC trong hồ sơ vườn.</p>}
    <form className="space-y-3" onSubmit={e=>{e.preventDefault();try{if(!ec.trim()||!at)throw new Error('Hãy nhập EC và giờ đo thật.');saveWaterReading(garden,{ec:Number(ec),measuredAt:Date.parse(at),source:'manual'});refresh(n=>n+1);setNotice('Đã lưu trên máy, tách riêng với số đo đất. Chưa xác nhận lưu trực tuyến.');}catch(err){setNotice((err as Error).message);}}}>
      <label className="block">EC nước (µS/cm)<input required disabled={!enabled} type="number" min="0" step="any" className="min-h-12 w-full rounded-xl border p-3" value={ec} onChange={e=>setEC(e.target.value)}/></label>
      <label className="block">Thời gian đo<input required disabled={!enabled} type="datetime-local" className="min-h-12 w-full rounded-xl border p-3" value={at} onChange={e=>setAt(e.target.value)}/></label>
      <button disabled={!enabled} className="min-h-12 w-full rounded-xl bg-emerald-900 p-3 font-bold text-white disabled:opacity-40">Lưu số đo nước</button>
    </form>{notice&&<p role="status">{notice}</p>}
    {rows.slice(0,10).map(r=>{const salinity=approximateSalinity(r.ec!),evaluation=evaluateAlerts(r,[],{gardenId:garden.id,profile:p||{},events:[],now:Date.now()});return <article key={r.id} className="space-y-2 border-t pt-3"><b>{r.ec} µS/cm</b><p>{new Date(r.measuredAt).toLocaleString('vi-VN')} · nhập tay từ máy đo nước</p><p>{salinity===null?'Chưa quy đổi: ngoài phạm vi phương pháp.':`Khoảng ${salinity.toFixed(3)} g/L (xấp xỉ ‰ với nước loãng) — giá trị quy đổi gần đúng, không phải phép đo riêng NaCl.`}</p>{evaluation.alerts.map(a=><div key={a.id} className="rounded-xl bg-red-50 p-3"><b>{a.message}</b>{a.actions.map(s=><p key={s}>{s}</p>)}</div>)}{evaluation.quality.flags.length>0&&<p>Đo lại: kênh EC chưa có số đọc hợp lệ.</p>}</article>;})}
    <a className="block underline" target="_blank" rel="noreferrer" href={ALERT_SOURCES.find(s=>s.id==='fao_ec')!.url!}>Nguồn quy đổi EC/TDS · FAO</a>
  </section>;
}
