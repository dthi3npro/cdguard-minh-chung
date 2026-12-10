import {LimeProductHints} from './LimeProductHints';
import {LIMING_PRODUCT_CHOICES} from '../config/limingProducts';
import {LimingUseGuide} from './LimingUseGuide';
import React, { useEffect, useId, useRef } from 'react';
import { calculateLimingRing, LIMING_RING_PRESETS, type LimingRingInput } from '../utils/limingRing';
import { normalizeLimingHistory, limingElapsed, evaluateGardenLimeCrsPersistence, DEFAULT_LIME_PERSISTENCE_DAYS, type GardenLimingHistory } from '../services/gardenLiming';
export function GardenLimingField({ value, onChange, compact=false, province, ward, treeScope=false }: { value?: GardenLimingHistory; onChange: (value: GardenLimingHistory) => void; compact?:boolean;treeScope?:boolean;province?:string;ward?:string }) {
  const history = normalizeLimingHistory(value);
  const set = (patch: Partial<GardenLimingHistory>) => onChange({ ...value, status:history.status, ...patch });
  const limeCrs = evaluateGardenLimeCrsPersistence(history);
  return <fieldset className="space-y-3 rounded-xl border border-slate-200 p-3">
    <legend className="px-1 text-base font-bold">{treeScope?'Lịch sử vôi của cây':'Thông tin vôi của cả vườn'}</legend>
    {!compact&&<><LimingUseGuide initialOpen/><LimeProductHints province={province} ward={ward}/></>}
    <label className="block text-sm font-semibold">Lịch sử bón vôi<select value={history.status} onChange={e => onChange({...value, status: e.target.value as GardenLimingHistory['status'] })} className="mt-1 min-h-12 w-full rounded-lg border bg-white p-2"><option value="unknown">Chưa có thông tin</option><option value="never">Xác nhận chưa bón vôi</option><option value="applied">Đã bón vôi</option></select></label>
    {history.status === 'applied' && <>
      <div><p className="mb-2 text-sm font-semibold">Chọn nhanh loại đã dùng</p><div className="grid grid-cols-2 gap-2">{LIMING_PRODUCT_CHOICES.map(product=><button key={product.value} type="button" aria-pressed={history.product===product.value} onClick={()=>set({product:product.value})} className="min-h-11 rounded-xl border border-emerald-300 bg-emerald-50 px-2 py-2 text-sm font-bold">{product.label}</button>)}</div><p className="mt-1 text-xs text-slate-600">Chỉ ghi loại bạn đã bón, không phải app khuyên bón thêm. Có thể nhập tên khác theo bao bì bên dưới.</p></div>
      <label className="block text-sm font-semibold">Loại / tên vôi đã dùng<input value={history.product || ''} maxLength={200} onChange={e => set({ product: e.target.value })} placeholder="Ghi theo bao bì hoặc nhật ký" className="mt-1 min-h-12 w-full rounded-lg border p-2" /></label>
      <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm font-semibold">Ngày bón gần nhất<input type="date" value={history.appliedOn || ''} onChange={e => set({ appliedOn: e.target.value })} className="mt-1 min-h-12 w-full rounded-lg border p-2" /></label><label className="text-sm font-semibold">Tổng lượng đã bón (có thể để trống)<input type="number" min="0.000001" step="any" value={history.amount ?? ''} onChange={e => set({ amount: e.target.value === '' ? null : Number(e.target.value) })} className="mt-1 min-h-12 w-full rounded-lg border p-2" /></label></div>
      <label className="block text-sm font-semibold">Đơn vị lượng đã bón<select value={history.unit || ''} onChange={e => set({ unit: e.target.value ? e.target.value as 'kg' | 'g' : null })} className="mt-1 min-h-12 w-full rounded-lg border bg-white p-2"><option value="">Chưa ghi đơn vị</option><option value="kg">kg</option><option value="g">g</option></select></label>
      {compact&&<div className="flex flex-wrap gap-2" role="group" aria-label="Lượng vôi đã bón mỗi gốc">{[0.5,1,1.5,2].map(kg=><button key={kg} type="button" aria-pressed={history.amountPerTreeKg===kg} className="cdg-secondary-button" onClick={()=>set({amountPerTreeKg:kg})}>{kg.toLocaleString('vi-VN')} kg/gốc</button>)}</div>}
      <LimingRingFields value={history} compact={compact} treeScope={treeScope} onChange={patch => set(patch)} />
      <label className="block text-sm font-semibold">Thời gian tồn lưu dùng để chọn công thức (30–365 ngày)
        <input type="number" min="30" max="365" step="1" value={value?.persistenceDays??''} placeholder={String(DEFAULT_LIME_PERSISTENCE_DAYS)} onChange={e=>set({persistenceDays:e.target.value===''?null:Number(e.target.value)})} className="mt-1 min-h-12 w-full rounded-lg border bg-white p-2"/>
      </label>
      <div className={`rounded-xl border p-3 text-sm ${limeCrs.formulaBranch === 'ph_and_lime' ? 'border-emerald-300 bg-emerald-50 text-emerald-950' : 'border-slate-200 bg-slate-50 text-slate-800'}`} aria-live="polite">
        <p className="font-bold">{limeCrs.statusLabel}</p>
        <p className="mt-1 text-xs leading-relaxed">{limeCrs.reason}</p>
      </div>
      <label className="block text-sm font-semibold">Ghi chú bón vôi<textarea value={history.notes || ''} maxLength={4000} onChange={e => set({ notes: e.target.value })} placeholder="Cách bón hoặc ghi chú chung của vườn" className="mt-1 w-full rounded-lg border p-2" /></label>
    </>}
    <p className="rounded-lg bg-slate-50 p-3 text-sm font-semibold text-slate-800" aria-live="polite">{limingElapsed(history)}</p>
    <p className="text-sm text-slate-600">Ghi việc đã làm, có thể cập nhật sau. Chưa suy ra pH hoặc hiệu quả của vôi từ thông tin này.</p>
  </fieldset>;
}

function LimingRingFields({value,onChange,compact,treeScope}:{value:GardenLimingHistory;onChange:(patch:Partial<GardenLimingHistory>)=>void;compact?:boolean;treeScope?:boolean}) {
  const fields = useRef<HTMLDivElement>(null);
  const id = useId();
  const draft: LimingRingInput = value;
  const result = calculateLimingRing(draft);
  useEffect(()=>{
    fields.current?.querySelectorAll<HTMLInputElement>('input[data-lime-field]').forEach(input=>{
      const key = input.dataset.limeField as keyof LimingRingInput;
      const n = draft[key];
      let error = '';
      if (input.value !== '') {
        if (typeof n !== 'number' || !Number.isFinite(n) || (key === 'ringInnerM' ? n < 0 : n <= 0)) error = key === 'ringInnerM' ? 'Khoảng cách mép trong phải từ 0 m trở lên.' : 'Giá trị phải lớn hơn 0.';
        else if (key === 'ringOuterM' && draft.ringInnerM != null && n <= draft.ringInnerM) error = 'Mép ngoài phải xa gốc hơn mép trong.';
      }
      input.setCustomValidity(error);
    });
  },[draft.amountPerTreeKg,draft.ringInnerM,draft.ringOuterM,draft.mixDepthM,draft.bulkDensityTPerM3]);
  const setNumber = (key:keyof LimingRingInput,text:string) => onChange({
    [key]:text === '' ? null : Number(text)/(key==='mixDepthM'?100:1),
  });
  const labels: [keyof LimingRingInput,string][] = [
    ['amountPerTreeKg','Lượng vôi (kg mỗi gốc)'],['ringInnerM','Từ gốc đến mép trong vòng bón (m)'],['ringOuterM','Từ gốc đến mép ngoài vòng bón (m)'],
    ['mixDepthM','Độ sâu đã xới trộn (cm)'],['bulkDensityTPerM3','Khối lượng 1 m³ đất (tấn)'],
  ];
  const fmt = (n:number|null,digits=4) => n === null ? '—' : n.toLocaleString('vi-VN',{maximumFractionDigits:digits});
  const tilled = value.soilTilled;
  const cm3Display = tilled === false ? null : result.gramsPerCm3;
  const cm3Reason = tilled === false ? 'Đang chọn không xới đất (rải mặt) nên chưa tính lượng trộn theo cm³.' : result.reasons.gramsPerCm3;
  return <section className="space-y-3 rounded-xl border border-emerald-300 bg-emerald-50/40 p-3" aria-label={treeScope?'Vòng bón của cây':'Vòng bón chung của vườn'}>
    <h3 className="font-bold">Kg mỗi gốc, mốc vòng bón &amp; xới trộn</h3>
    <p className="text-sm">Chọn lượng vôi mỗi gốc và mốc khoảng cách từ gốc đến mép ngoài vòng bón (hoặc tự nhập r1–r2). {treeScope?'Chỉ áp dụng cho cây này.':'Dùng chung cho cả vườn.'}</p>
    <div>
      <p className="mb-1.5 text-sm font-semibold">Chọn nhanh mốc khoảng cách từ gốc</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {LIMING_RING_PRESETS.map(preset => {
          const active = value.ringInnerM === preset.innerM && value.ringOuterM === preset.outerM;
          return <button key={preset.label} type="button" aria-pressed={active} onClick={() => onChange({ringInnerM:preset.innerM,ringOuterM:preset.outerM})} className={`min-h-12 rounded-xl border px-2 py-2 text-sm font-bold ${active ? 'border-emerald-800 bg-emerald-900 text-white' : 'border-emerald-300 bg-white text-emerald-950'}`}>{preset.label}</button>;
        })}
      </div>
    </div>
    <div>
      <p className="mb-1.5 text-sm font-semibold">Có xới đất lên khi bón vôi không?</p>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Có xới đất lên khi bón không">
        <button type="button" aria-pressed={tilled === true} onClick={() => onChange({soilTilled:true})} className={`min-h-12 rounded-xl border px-3 py-2 text-sm font-bold ${tilled === true ? 'border-emerald-800 bg-emerald-900 text-white' : 'border-emerald-300 bg-white text-emerald-950'}`}>Có xới trộn đất</button>
        <button type="button" aria-pressed={tilled === false} onClick={() => onChange({soilTilled:false})} className={`min-h-12 rounded-xl border px-3 py-2 text-sm font-bold ${tilled === false ? 'border-emerald-800 bg-emerald-900 text-white' : 'border-emerald-300 bg-white text-emerald-950'}`}>Không xới (rải mặt)</button>
      </div>
    </div>
    {!compact&&<svg viewBox="0 0 300 150" role="img" aria-labelledby={`${id}-title`} className="mx-auto w-full max-w-xs">
      <title id={`${id}-title`}>Nhìn từ trên: bón trong vành giữa r1 và r2, tính từ tâm gốc.</title>
      <circle cx="85" cy="75" r="62" fill="#dcfce7" stroke="#15803d" strokeWidth="2"/>
      <circle cx="85" cy="75" r="28" fill="white" stroke="#15803d" strokeDasharray="4 3"/>
      <circle cx="85" cy="75" r="6" fill="#854d0e"/>
      <path d="M85 75 L113 75 M85 75 L85 13" stroke="#164e3c" strokeWidth="2"/>
      <text x="91" y="70" fontSize="14" fill="#164e3c">r1</text><text x="64" y="40" fontSize="14" fill="#164e3c">r2</text>
      <text x="165" y="57" fontSize="14" fill="#164e3c">Gốc ở tâm</text><text x="165" y="82" fontSize="14" fill="#164e3c">Vành xanh: vùng bón</text>
      <text x="165" y="107" fontSize="13" fill="#164e3c">r2 lớn hơn r1</text>
    </svg>}
    <div ref={fields} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {labels.filter(([key]) => key !== 'bulkDensityTPerM3' && (tilled !== false || key !== 'mixDepthM')).map(([key,label])=><label key={key} className="block text-sm font-semibold">{label}<input type="number" step="any" min="0" data-lime-field={key} value={draft[key]==null?'':key==='mixDepthM'?Number((draft[key]*100).toFixed(6)):draft[key]} onChange={e=>setNumber(key,e.target.value)} className="mt-1 min-h-12 w-full rounded-lg border bg-white p-2"/></label>)}
      </div>
      <details className="text-xs text-slate-600"><summary className="cursor-pointer font-semibold">Thông số mở rộng (khối lượng đất · tùy chọn)</summary><label className="mt-2 block text-sm font-semibold">Khối lượng 1 m³ đất (tấn)<input type="number" step="any" min="0" data-lime-field="bulkDensityTPerM3" value={draft.bulkDensityTPerM3 ?? ''} onChange={e=>setNumber('bulkDensityTPerM3',e.target.value)} className="mt-1 min-h-11 w-full rounded-lg border bg-white p-2"/></label></details>
    </div>
    <p className="text-sm text-slate-600">Chỉ nhập độ sâu đã xới thực tế. Ví dụ sổ ghi 0.2 m thì nhập 20 cm. Nếu chỉ rải mặt, app chỉ tính mật độ bề mặt.</p>
    <dl aria-live="polite" className="space-y-2 rounded-lg bg-white p-3 text-sm">
      <div><dt>Diện tích vòng bón</dt><dd className="font-bold">{fmt(result.areaM2, 2)} m²</dd>{result.reasons.areaM2 && <p className="text-xs text-slate-600">{result.reasons.areaM2}</p>}</div>
      <div><dt>Lượng vôi trên cm² bề mặt</dt><dd className="font-bold">{fmt(result.gramsPerCm2, 5)} g vôi / cm²</dd>{result.reasons.gramsPerCm2 && <p className="text-xs text-slate-600">{result.reasons.gramsPerCm2}</p>}</div>
      <div><dt>Lượng vôi theo đất xới trộn</dt><dd className="font-bold">{fmt(cm3Display, 6)} g vôi / cm³</dd>{cm3Reason && <p className="text-xs text-slate-600">{cm3Reason}</p>}</div>
    </dl>
    <p className="text-sm font-bold text-emerald-950">Ngày bón, trạng thái xới đất và lượng g/cm³ được dùng để kiểm tra vôi còn tồn tại dưới đất hay không trước khi chọn công thức CRS.</p>
  </section>;
}
