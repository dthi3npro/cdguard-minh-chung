import React,{useState} from 'react';
import {formatLimeMass,limeProductForBufferedSoil,limeProductForRing} from '../utils/limePrescription';
import {calculateLimingRing,LIMING_RING_PRESETS} from '../utils/limingRing';
import {readSoilSheet,saveSoilSheet} from '../services/soilSheetStorage';

const commonFields=[
 ['inner','Bán kính mép trong đã đo (m)'],
 ['outer','Bán kính mép ngoài đã đo (m)'],
 ['env','Hiệu lực trung hòa thực tế (ENV % theo hồ sơ vật liệu)'],
 ] as const;
const bufferFields=[
 ['buffer','Độ đệm vôi cân bằng (mg CaCO₃/kg đất/đơn vị pH)'],
 ['initial','pH nước ban đầu trên phiếu đất'],
 ['target','pH nước mục tiêu (5,5–6,5)'],
 ['layer','Độ sâu lớp đất thực sự xử lý (cm)'],
 ['density','Dung trọng đất khô (tấn/m³)'],
] as const;
export function LimePrescriptionCalculator({canopyWidth,gardenId,treeId}:{canopyWidth?:number;gardenId?:string;treeId?:string}={}){
 const savedSheet=gardenId&&treeId?readSoilSheet(gardenId,treeId):null;
 const [values,setValues]=useState(()=>savedSheet?{rate:'',inner:String(savedSheet.innerM),outer:String(savedSheet.outerM),env:String(savedSheet.envPercent),buffer:String(savedSheet.bufferMgKgPh),initial:String(savedSheet.initialPh),target:String(savedSheet.targetPh),layer:String(savedSheet.depthCm),density:String(savedSheet.densityTPerM3)}:{rate:'',inner:'',outer:'',env:'',buffer:'',initial:'',target:'',layer:'',density:''});
 const [bufferMode,setBufferMode]=useState(!!gardenId);
 const [sheetNotice,setSheetNotice]=useState('');
 const [amount,setAmount]=useState<number|null>(null);
 const [depth,setDepth]=useState('');
 const [product,setProduct]=useState(savedSheet?.product??'');
 const number=(key:keyof typeof values)=>values[key].trim()?Number(values[key].replace(',','.')):NaN;
 const dose=bufferMode?limeProductForBufferedSoil({
  bufferMgKgPh:number('buffer'),initialPh:number('initial'),targetPh:number('target'),
  innerM:number('inner'),outerM:number('outer'),depthCm:number('layer'),densityTPerM3:number('density'),envPercent:number('env'),
 }):limeProductForRing(number('rate'),number('inner'),number('outer'),number('env'));
 const fields=bufferMode?[...commonFields,...bufferFields]:[...commonFields,['rate','Mức trên phiếu (kg CaCO₃ tương đương/ha)'] as const];
 const ring=calculateLimingRing({amountPerTreeKg:amount,ringInnerM:number('inner'),ringOuterM:number('outer'),mixDepthM:depth?Number(depth)/100:null});
 const setRing=(inner:number,outer:number)=>setValues(previous=>({...previous,inner:String(inner),outer:String(outer)}));
 const fmt=(n:number)=>n.toLocaleString('vi-VN',{maximumFractionDigits:6});
 const chip='min-h-12 rounded-lg border px-3 text-sm font-semibold aria-pressed:bg-emerald-100';
 return <details className="rounded-xl border border-emerald-200 p-3">
  <summary className="cursor-pointer py-2 font-bold">{treeId?'Nhập phiếu đất để tính vôi cho cây này':'Chọn nhanh lượng vôi và vùng rải theo tán cây'}</summary>
  {!treeId&&<>
  <p className="my-2">Các lựa chọn vòng rải và kg/gốc bên dưới dùng để xem diện tích, mật độ. Lượng vôi dự kiến tính riêng theo phiếu đất.</p>
  <div className="flex flex-wrap gap-2">
   {LIMING_RING_PRESETS.map(preset=><button key={preset.label} type="button" className={chip} aria-pressed={number('inner')===preset.innerM&&number('outer')===preset.outerM} onClick={()=>setRing(preset.innerM,preset.outerM)}>{preset.label}</button>)}
   {canopyWidth!==undefined&&canopyWidth>=2&&<button type="button" className={chip} onClick={()=>setRing(0.5,canopyWidth/2)}>Theo mép tán ({fmt(canopyWidth)} m)</button>}
  </div>
  <div className="my-2 flex flex-wrap gap-2">{[0.5,1,1.5,2].map(kg=><button key={kg} type="button" className={chip} aria-pressed={amount===kg} onClick={()=>setAmount(kg)}>{fmt(kg)} kg/gốc</button>)}</div>
  <div className="my-2 flex flex-wrap gap-2">{['Vôi nông nghiệp CaCO₃','Dolomite'].map(label=><button key={label} type="button" className={chip} aria-pressed={product===label} onClick={()=>setProduct(label)}>{label}</button>)}</div>
  <label className="block text-sm">Có xới trộn thì nhập độ sâu thực tế (cm)<input type="number" min="0.01" step="any" className="mt-1 block min-h-12 w-full rounded-lg border px-2" value={depth} onChange={e=>setDepth(e.target.value)}/></label>
  {ring.areaM2!==null&&<p className="my-2 font-semibold" aria-live="polite">Vùng rải {fmt(ring.areaM2)} m²{ring.gramsPerCm2!==null&&` · ${fmt(ring.gramsPerCm2)} g/cm²`}{ring.gramsPerCm3!==null&&` · ${fmt(ring.gramsPerCm3)} g/cm³`}</p>}
  </>}
  {treeId&&<label className="block text-sm">Tên sản phẩm vôi trên phiếu hoặc bao bì<input className="mt-1 block min-h-12 w-full rounded-lg border px-2" value={product} onChange={e=>setProduct(e.target.value)} /></label>}
  {product&&<p className="my-2 text-sm">Nhập ENV (%) của sản phẩm theo nhãn hoặc phiếu vật liệu.</p>}
  {treeId&&canopyWidth&&<p className="text-sm">Đường kính tán đã ghi: {fmt(canopyWidth)} m. Nhập bán kính vùng thực tế sẽ rải.</p>}
  <fieldset className="my-3 space-y-2"><legend className="font-bold">Tính lượng vôi dự kiến</legend>
   {!treeId&&<div className="flex flex-wrap gap-2">
    <button type="button" className={chip} aria-pressed={!bufferMode} onClick={()=>setBufferMode(false)}>Có mức trên phiếu</button>
    <button type="button" className={chip} aria-pressed={bufferMode} onClick={()=>setBufferMode(true)}>Có độ đệm đất</button>
   </div>}
   <p className="text-sm">{bufferMode?'Nhập độ sâu hiệu dụng đã xác định. Với vôi rải mặt, dùng độ sâu lớp thực sự chịu tác động.':'Dùng mức CaCO₃ tương đương trên phiếu. Nếu phiếu đã ghi lượng sản phẩm cụ thể, dùng lượng trên phiếu.'}</p>
   <div className="grid gap-2 sm:grid-cols-2">{fields.map(([key,label])=><label key={key} className="text-sm">{label}<input className="mt-1 block min-h-12 w-full rounded-lg border px-2" inputMode="decimal" value={values[key]} onChange={event=>setValues({...values,[key]:event.target.value})}/></label>)}</div>
   {gardenId&&treeId&&dose&&product.trim()&&<button type="button" className="cdg-primary-button w-full" onClick={()=>{try{saveSoilSheet(gardenId,treeId,{bufferMgKgPh:number('buffer'),initialPh:number('initial'),targetPh:number('target'),depthCm:number('layer'),densityTPerM3:number('density'),envPercent:number('env'),innerM:number('inner'),outerM:number('outer'),product:product.trim()});setSheetNotice('Đã lưu phiếu cho cây này.');}catch{setSheetNotice('Chưa lưu được phiếu trên máy.');}}}>Lưu phiếu đất cho cây này</button>}
   {sheetNotice&&<p role="status" className="text-sm font-semibold">{sheetNotice}</p>}
   <p className="text-sm" aria-live="polite">{dose?<><b>{formatLimeMass(dose.productKg)} sản phẩm dự kiến</b> cho vùng rải {dose.areaM2.toLocaleString('vi-VN',{maximumFractionDigits:2})} m².</>:'Nhập đủ thông số trên phiếu và nhãn vật liệu. Mép ngoài phải lớn hơn mép trong.'}</p>
   <p className="text-sm">CRS dùng lịch sử đợt vôi đã bón đủ điều kiện. Sau khi thực sự bón, cập nhật hồ sơ vôi của vườn.</p>
  </fieldset>
 </details>;
}
