import React, {useState} from 'react';
import {ALERT_CONFIG} from '../alerts/config';
import type {CareProfile, CareStage} from '../alerts/types';
import type {Garden} from '../types';
import {roomStorageService} from '../services/roomStorageService';
import {qualityGate} from '../alerts/qualityGate';
import {toAlertReading} from '../alerts/adapters';
export function GardenCareContextFields({value={},onChange,gardenId}:{value?:CareProfile;onChange:(p:CareProfile)=>void;gardenId?:string}) {
  const [confirmed,setConfirmed]=useState(false);
  const latest=gardenId?roomStorageService.getMeasurements(gardenId).map(r=>toAlertReading(r,'dS/m')).filter(r=>qualityGate(r).valid).sort((a,b)=>b.measuredAt-a.measuredAt)[0]:undefined;
  const field='min-h-12 w-full rounded-xl border border-slate-300 bg-white p-3 text-base';
  return <fieldset className="space-y-3 rounded-2xl border border-emerald-200 p-4"><legend className="font-bold">Thông tin chăm sóc vườn</legend>
    <label className="block">Đất được ghi nhận là<select className={field} value={value.soilRisk||'unknown'} onChange={e=>onChange({...value,soilRisk:e.target.value as CareProfile['soilRisk']})}><option value="unknown">Chưa biết</option><option value="phen">Đất phèn (người dùng khai báo)</option><option value="other">Loại khác</option></select></label>
    <label className="flex min-h-12 items-center gap-3"><input type="checkbox" checked={value.coastal===true} onChange={e=>onChange({...value,coastal:e.target.checked})}/>Vườn ven biển / chịu ảnh hưởng mặn</label>
    <label className="block">Giai đoạn mặc định của vườn<select className={field} value={value.stage||'unknown'} onChange={e=>onChange({...value,stage:e.target.value as CareStage})}>{Object.entries(ALERT_CONFIG.stages).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
    <p className="text-sm text-slate-600">Có thể chọn riêng giai đoạn cho từng cây. Không suy từ tuổi cây hoặc thời tiết.</p>
    <label className="block">Ngày thu hoạch dự kiến (nếu có)<input className={field} type="date" value={value.harvestAt?new Date(value.harvestAt).toISOString().slice(0,10):''} onChange={e=>{const next={...value};if(e.target.value) next.harvestAt=Date.parse(`${e.target.value}T00:00:00+07:00`);else delete next.harvestAt;onChange(next);}}/></label>
    <details><summary className="min-h-12 cursor-pointer py-3 font-semibold">Kiểm định thiết bị và mốc độ ẩm</summary><div className="space-y-3">
      <label className="block">Tài liệu/phiếu kiểm định EC<input className={field} maxLength={4000} value={value.ecVerificationReference||''} onChange={e=>onChange({...value,ecVerificationReference:e.target.value,...(!e.target.value.trim()?{ecChannelVerified:false}:{})})}/></label>
      <label className="flex min-h-12 items-center gap-3"><input type="checkbox" disabled={!value.ecVerificationReference?.trim()} checked={value.ecChannelVerified===true} onChange={e=>onChange({...value,ecChannelVerified:e.target.checked})}/>Tôi xác nhận kênh EC đã qua kiểm định sai số</label>
      <label className="block">Tài liệu xác nhận đầu dò hỗ trợ đo nước<input className={field} maxLength={4000} value={value.waterProbeReference||''} onChange={e=>onChange({...value,waterProbeReference:e.target.value,...(!e.target.value.trim()?{waterProbeSupported:false}:{})})}/></label>
      <label className="flex min-h-12 items-center gap-3"><input type="checkbox" disabled={!value.waterProbeReference?.trim()} checked={value.waterProbeSupported===true} onChange={e=>onChange({...value,waterProbeSupported:e.target.checked})}/>Đã xác nhận loại đầu dò và quy trình đo nước phù hợp</label>
      <p className="text-sm text-slate-600">Không nhúng hộp điện hoặc đầu dò chưa được nhà sản xuất xác nhận hỗ trợ.</p>
      {latest&&<><p>Số đo chọn làm mốc: {latest.moisture}% · {new Date(latest.measuredAt).toLocaleString('vi-VN')}</p><label className="flex min-h-12 gap-3"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>Tôi xác nhận đây là lần đo sau khi tưới đẫm tại vị trí đại diện</label><button type="button" disabled={!confirmed} className={`${field} font-bold disabled:opacity-40`} onClick={()=>onChange({...value,saturation:{value:latest.moisture!,measuredAt:latest.measuredAt,readingId:latest.id}})}>Vừa tưới đẫm, lấy mức này</button></>}
      <p className="text-sm">Mốc đã ghi: {value.saturation?`${value.saturation.value}% · ${new Date(value.saturation.measuredAt).toLocaleString('vi-VN')}`:'Chưa có'}. Đây là mốc người dùng xác nhận, chưa phải phép xác định bão hòa trong phòng thí nghiệm.</p>
      {value.saturation&&<button type="button" className={field} onClick={()=>{const next={...value};delete next.saturation;onChange(next);}}>Bỏ mốc đã ghi</button>}
    </div></details>
  </fieldset>;
}
