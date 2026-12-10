import {useState} from 'react';
import type {CareStage} from '../alerts/types';
import {evaluateDurianRules, stages, type Stage} from '../config/cdguard_rules_engine';
import type {DetailedMeasurement} from '../services/roomStorageService';
import type {Garden} from '../types';
import {soilCareSignals} from '../services/evidenceSolutions';
import {DurianRuleCards} from './DurianRuleCards';

const savedStages:Partial<Record<CareStage,Stage>>={
 ra_dot:'vegetative_growth',xiet_nuoc:'floral_induction',ra_hoa:'flowering_fruit_set',
 nuoi_trai:'fruit_development',sau_thu_hoach:'post_harvest_recovery',
};
const numberField='min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3';
const readNumber=(text:string)=>/^\d+(?:[.,]\d+)?$/.test(text.trim())?Number(text.trim().replace(',','.')):NaN;

export function TreeDurianMatrix({garden,reading,stage,crs,blocked}:{
 garden:Garden;reading?:DetailedMeasurement;stage?:CareStage;crs:number|null;blocked:boolean;
}){
 const [selected,setSelected]=useState<Stage|''>(stage?savedStages[stage]??'':'');
 const signals=soilCareSignals(garden,reading,stage);
 const initialEc=signals.ec===null?'':String(signals.ec);
 const initialVwc=signals.moisture===null?'':String(signals.moisture);
 const [ec,setEc]=useState(initialEc);
 const [vwc,setVwc]=useState(initialVwc);
 const [zn,setZn]=useState('');
 const simulated=ec!==initialEc||vwc!==initialVwc||zn!==''||selected!==(stage?savedStages[stage]??'':'');
 const result=!blocked&&reading&&selected&&(simulated||signals.verifiedEc&&signals.verifiedMoisture)?evaluateDurianRules({
  ph:reading.ph,ec:readNumber(ec),vwc:readNumber(vwc),
  znDeficient:zn===''?null:zn==='yes',stage:selected,
 }):null;
 const hold='Tạm hoãn NPK và KCl trong lúc rà nước tưới và lần bón gần nhất.';
 return <section aria-label="Ma trận đất sầu riêng" className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3">
  <h4 className="text-lg font-extrabold text-emerald-950">Ma trận đất sầu riêng</h4>
  {blocked?<p role="status">Ưu tiên xử lý việc được nêu trong phác đồ và checklist.</p>:<>
   <DurianRuleCards result={result} crs={crs} simulated={simulated} ph={reading?.ph??null} showStatus={!!result} fieldPreview
    waterAdvice={signals.water} fertilizerAdvice={signals.saline?hold:undefined}/>
   <details className="cdg-disclosure"><summary>Thử nghiệm thay đổi thông số (Giai đoạn / Độ ẩm / Muối phân / Kẽm)</summary>
   <p className="my-2 text-sm">Giá trị lấy từ lần đo đang xem. Sửa ở đây chỉ để mô phỏng. Nhập VWC đã xác minh nếu muốn so với các ngưỡng thể tích.</p>
   <div className="grid gap-3 sm:grid-cols-2">
    <label className="grid gap-1 text-sm font-semibold">Giai đoạn sinh trưởng
     <select className={numberField} value={selected} onChange={e=>setSelected(e.target.value as Stage|'')}>
      <option value="">Chọn giai đoạn</option>
      {Object.entries(stages).map(([id,label])=><option key={id} value={id}>{label}</option>)}
     </select>
    </label>
    <label className="grid gap-1 text-sm font-semibold">Độ mặn và muối phân (EC đất, dS/m)
     <input className={numberField} value={ec} inputMode="decimal" onChange={e=>setEc(e.target.value)}/>
    </label>
    {signals.verifiedEc&&signals.ec!==null&&<p className="self-center text-sm"><b>EC đất đã xác minh</b> · {signals.ec.toLocaleString('vi-VN')} mS/cm</p>}
    <label className="grid gap-1 text-sm font-semibold">Độ ẩm đất (%) · đo theo thể tích
     <input className={numberField} value={vwc} inputMode="decimal" onChange={e=>setVwc(e.target.value)}/>
     <span className="text-xs font-normal">Độ ẩm thể tích VWC cần được xác minh cùng góc, cùng lần đo. Để trống nếu đầu dò chỉ báo ẩm tương đối.</span>
    </label>
    <label className="grid content-start gap-1 text-sm font-semibold">Kết quả kiểm tra kẽm (Zn)
     <select className={numberField} value={zn} onChange={e=>setZn(e.target.value)}>
      <option value="">Chưa có kết quả</option><option value="yes">Có kết quả ghi nhận thiếu Zn</option><option value="no">Có kết quả ghi nhận đủ Zn</option>
     </select>
    </label>
   </div>
   </details>
  </>}
 </section>;
}
