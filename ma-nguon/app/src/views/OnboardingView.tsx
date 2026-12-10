import {GardenSoilTypeField} from '../components/GardenSoilTypeField';
import {SoilTextureField} from '../components/SoilTextureField';
import {GardenLimingField} from '../components/GardenLimingField';
import {normalizeSoilTexture} from '../config/soilParams';
import React,{useState} from 'react';
import type {Garden} from '../types';
import {GardenLayoutFields} from '../components/GardenLayoutFields';
import {gardenLayoutError,savedGardenLayout} from '../services/gardenLayout';
import {VietnamAddressFields,type GardenAddress} from '../components/VietnamAddressFields';
import {completeQuickGardenLayout,GARDEN_SETUP_STAGES} from '../services/quickGardenSetup';
import {ALERT_CONFIG} from '../alerts/config';
import type {CareStage} from '../alerts/types';
export const OnboardingView:React.FC<{onComplete:(garden:Garden)=>void;onSkipToDemo:()=>void;showPreset?:boolean}>=({onComplete,onSkipToDemo,showPreset=false})=>{
 const [soil,setSoil]=useState<Pick<Garden,'soilType'|'soilTexture'|'limingHistory'|'clayPercent'>>({soilType:'',soilTexture:'unknown',limingHistory:{status:'unknown'}});
 const [name,setName]=useState(''),[address,setAddress]=useState<GardenAddress>({province:'',district:'',ward:'',address:''});
 const [layout,setLayout]=useState<Partial<Garden>>({shape:'custom'}),[error,setError]=useState(''),[deviceId,setDeviceId]=useState('');
 const [stage,setStage]=useState<CareStage>('unknown');
 function create(){
  try {
  const next=completeQuickGardenLayout(layout);
  const hasLayout=next.area!=null||next.gridRows!=null||next.gridCols!=null||!!next.zones?.length||next.plantingSpacingM!=null;
  const problem=!name.trim()?'Bạn hãy nhập tên vườn của mình.':hasLayout?gardenLayoutError(next):null;
  if(problem){setError(problem);return;}
  const garden:Garden={id:`garden-${crypto.randomUUID()}`,name:name.trim(),deviceId:deviceId.trim(),...address,
   ...(hasLayout?savedGardenLayout(next):{shape:'custom' as const,area:null}),areaEstimated:next.areaEstimated,careProfile:{stage},
   crop:'sầu riêng',soilType:soil.soilType.trim(),clayPercent:soil.clayPercent??null,soilTexture:normalizeSoilTexture(soil.soilTexture),limingHistory:soil.limingHistory,
   age:null,waterSource:'',fertilizerType:'',ph:null,ec:null,moisture:null,temperature:null,battery:null,online:false,hasVerifiedReading:false,lastUpdated:0};
  onComplete(garden);
  }catch(cause){setError((cause as Error).message);}
 }
 return <main className="cdg-setup-form min-h-[100dvh] bg-[#f5f7f5] p-4 text-emerald-950"><form className="mx-auto max-w-md space-y-4 rounded-3xl bg-white p-4" onSubmit={e=>{e.preventDefault();create();}}>
  <button type="button" onClick={onSkipToDemo} className="cdg-secondary-button">← Danh sách vườn</button>
  <header><h1 className="text-3xl font-extrabold">Tạo vườn</h1><p className="mt-2">Chỉ cần tên vườn để bắt đầu. Nhập số cây để app tạo sẵn sơ đồ.</p></header>
  {showPreset&&<button type="button" className="cdg-secondary-button w-full" onClick={()=>{setName(name||'Vườn Sầu Riêng Demo 123');setLayout({shape:'custom',declaredTreeCount:12});setSoil({soilType:'',soilTexture:'clay_loam',limingHistory:{status:'unknown'}});setStage('ra_dot');setError('');}}>⚡ Điền nhanh mẫu vườn mới chuẩn</button>}
  <label className="block font-bold">Tên vườn (bắt buộc)<input required aria-label="Tên vườn sầu riêng" value={name} onChange={e=>setName(e.target.value)} maxLength={160} placeholder="Ví dụ: Vườn nhà mình" className="mt-2 min-h-12 w-full rounded-xl border px-3 text-base"/></label>
  <label className="block font-semibold">Số lượng cây trong vườn<input aria-label="Số cây khi tạo vườn" type="number" min="1" max="200" step="1" value={layout.declaredTreeCount??''} onChange={e=>setLayout(v=>({...v,declaredTreeCount:e.target.value===''?undefined:Number(e.target.value)}))} placeholder="Ví dụ: 12" className="mt-1 min-h-12 w-full rounded-xl border px-3 text-base"/></label>
  <label className="block font-semibold">Giai đoạn sinh trưởng<select className="mt-1 min-h-12 w-full rounded-xl border px-3" value={stage} onChange={e=>setStage(e.target.value as CareStage)}>{(['unknown',...GARDEN_SETUP_STAGES] as const).map(key=><option key={key} value={key}>{ALERT_CONFIG.stages[key]}</option>)}</select></label>
  <section className="space-y-3 rounded-xl border border-emerald-200 p-3" data-setup-soil><SoilTextureField compact label="Sa cấu · đất thiên về cát, thịt hay sét" value={soil.soilTexture} address={[address.address,address.ward,address.province].filter(Boolean).join(', ')} onChange={soilTexture=>setSoil(v=>({...v,soilTexture}))}/><p className="text-xs text-slate-500">Chưa chắc thì chọn “Chưa biết”, bấm hướng dẫn để thử đất. Sa cấu dùng chung cả vườn; vôi có thể cập nhật sau mỗi lần bón.</p></section>
  <GardenLimingField compact province={address.province} ward={address.ward} value={soil.limingHistory} onChange={limingHistory=>setSoil(v=>({...v,limingHistory}))}/>
  {error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-900">{error}</p>}
  <button className="cdg-primary-button w-full" type="submit">Tạo vườn →</button>
  <details className="cdg-disclosure" data-setup-extra><summary>Bổ sung sau · sơ đồ và thông tin khác</summary><div className="mt-3 space-y-4">
   <section className="space-y-3 rounded-xl border border-emerald-200 p-3" data-setup-address><h2 className="font-bold">Vườn ở đâu?</h2><VietnamAddressFields required={false} value={address} onChange={setAddress}/></section>
   <details className="cdg-disclosure"><summary>Diện tích vườn &amp; sơ đồ cây</summary><p className="my-2 text-sm">Nếu bỏ trống, app ước tính 200 m²/cây và xếp số hàng, cột theo số cây.</p><GardenLayoutFields required={false} value={layout} onChange={patch=>setLayout(v=>({...v,...patch}))}/></details>
   <details className="cdg-disclosure"><summary>Đặc điểm đất &amp; kết quả phòng lab · nếu có</summary><div className="mt-3 space-y-4"><GardenSoilTypeField value={soil.soilType} onChange={soilType=>setSoil(v=>({...v,soilType}))}/><label className="block text-sm">Sét theo phân tích phòng lab (%)<input aria-label="Phần trăm sét từ phòng lab" type="number" min="0" max="100" step="any" value={soil.clayPercent??''} onChange={e=>setSoil(v=>({...v,clayPercent:e.target.value===''?null:Number(e.target.value)}))} className="mt-1 min-h-12 w-full rounded-xl border p-3"/></label><p className="text-xs">Không có kết quả thì để trống; app không đoán từ tên đất.</p></div></details>
   <details className="cdg-disclosure"><summary>Kết nối thiết bị</summary><label>Mã trên máy<input value={deviceId} onChange={e=>setDeviceId(e.target.value)} maxLength={100} className="mt-2 min-h-12 w-full rounded-xl border p-3"/></label><p className="text-sm">Chưa có máy vẫn tạo được hồ sơ vườn.</p></details>
   <button className="cdg-primary-button w-full" type="submit">Tạo vườn với thông tin đã nhập</button>
  </div></details>
 </form></main>;
};
