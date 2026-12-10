import {ResponsiveContainer,LineChart,Line,XAxis,YAxis,Tooltip} from 'recharts';
import {useEffect,useState} from 'react';
import {GARDEN_C_TREES} from '../data/gardenCSimulation';
import {crsFromPH} from '../utils/cdResearchModel';
import {TreeMetricCharts} from './TreeMetricCharts';
import {DurianRuleCards} from './DurianRuleCards';
import {evidenceTaskSources} from '../services/evidenceSolutions';
import type {DetailedMeasurement} from '../services/roomStorageService';

const num=(v:number|null)=>v===null?'Ngoài miền':v.toLocaleString('vi-VN',{maximumFractionDigits:2});
const date=(v:number)=>new Date(v).toLocaleDateString('vi-VN',{day:'2-digit',month:'2-digit',timeZone:'Asia/Ho_Chi_Minh'});
export function GardenCLivePanel(){
 const [running,setRunning]=useState(false),[day,setDay]=useState(6);
 const [selected,setSelected]=useState(GARDEN_C_TREES[0].id);
 const [done,setDone]=useState<string[]>([]);
 useEffect(()=>{
  if(!running)return;
  if(day>=6){setRunning(false);return;}
  const timer=window.setTimeout(()=>setDay(day+1),5000);
  return ()=>window.clearTimeout(timer);
 },[running,day]);
 const tree=GARDEN_C_TREES.find(t=>t.id===selected)!;
 const first=tree.readings[0],base=tree.readings[day],prior=tree.readings[Math.max(0,day-1)];
 const result=base.result;
 const delta=base.ph-prior.ph;
 const totalCrs=base.crs===null||first.crs===null?null:base.crs-first.crs;
 const records:DetailedMeasurement[]=tree.readings.slice(0,day+1).map(r=>({
  id:r.id,gardenId:'demo-vuon-c',spotId:tree.id,locationName:'Cây '+tree.id,timestamp:r.measuredAt,
  dayStr:date(r.measuredAt),timeStr:'08:00',sessionName:'Sáng',ph:r.ph,ec:r.ec,moisture:r.vwc,
  temperature:r.temperature,n:r.n,p:r.p,k:r.k,crs:r.crs,simulated:true,syncedToCloud:false,
 }));
 const steps=[...result.soil_intervention,...result.nutrient_intervention,...result.irrigation_protocol];
 const toggle=()=>{if(!running&&day===6)setDay(0);setRunning(v=>!v);};
 return <details className="cdg-disclosure" open><summary>Mô phỏng diễn biến 7 ngày · Vườn C</summary><div className="mt-3 space-y-3">
  <p className="rounded-xl bg-amber-50 p-3 text-sm">Dữ liệu mô phỏng 11–17/11/2026. Phát lại: 5 giây tương ứng một ngày. Các số liệu là tình huống thử, chưa kiểm chứng hiệu quả cải tạo.</p>
  <button type="button" className="cdg-secondary-button" onClick={toggle}>{running?'Dừng phát lại':'Phát lại 7 ngày'}</button>
  <label className="block text-sm font-bold">Cây đang xem<select value={selected} onChange={e=>{setSelected(e.target.value);setDone([]);}} className="mt-1 min-h-12 w-full rounded-xl border px-3">{GARDEN_C_TREES.map(t=><option key={t.id} value={t.id}>Cây {t.id} · {t.label}</option>)}</select></label>
  <div className="flex flex-wrap gap-2" aria-label="Chọn ngày phát lại">{tree.readings.map((r,index)=><button key={r.id} type="button" className="cdg-secondary-button aria-pressed:bg-emerald-900 aria-pressed:text-white" aria-pressed={day===index} onClick={()=>{setDay(index);setRunning(false);setDone([]);}}>{date(r.measuredAt)}</button>)}</div>
  <p role="status" className="text-sm">Ngày {day+1}/7 · Đầu kỳ → đang chọn: pH {num(first.ph)} → {num(base.ph)} (Δ {num(base.ph-first.ph)}); CRS {num(first.crs)} → {num(base.crs)} (Δ {num(totalCrs)}).</p>
  <p className="text-sm font-semibold">{day===0?'Mốc đầu kỳ để đối chiếu.':delta<0?'pH giảm so với ngày trước. Rà nguồn gây chua và lịch xử lý trước khi bón bổ sung.':delta>0?'pH tăng so với ngày trước. CRS theo công thức giảm trong miền hiệu chỉnh; tiếp tục đối chiếu cùng cách đo.':'pH giữ nguyên so với ngày trước. Đối chiếu điều kiện và thời gian sau xử lý trước khi bổ sung vật tư.'}</p>
  <div className="h-52" role="img" aria-label="CRS qua các ngày"><ResponsiveContainer width="100%" height="100%"><LineChart data={records}><XAxis dataKey="dayStr"/><YAxis domain={[0,100]}/><Tooltip/><Line dataKey="crs" name="CRS /100" stroke="#166534" connectNulls={false} isAnimationActive={false}/></LineChart></ResponsiveContainer></div>
  <TreeMetricCharts records={records} includeNutrients scopeLabel={'diễn biến '+selected}/>
  <details className="cdg-disclosure" open><summary>Số liệu đủ 7 ngày · {selected}</summary><div className="overflow-x-auto"><table className="w-full whitespace-nowrap text-sm"><thead><tr>{['Ngày','pH','CRS','EC','VWC %','°C','N','P','K'].map(l=><th className="p-2" key={l}>{l}</th>)}</tr></thead><tbody>{tree.readings.map(r=><tr key={r.id}>{[date(r.measuredAt),r.ph,r.crs,r.ec,r.vwc,r.temperature,r.n,r.p,r.k].map((v,i)=><td className="p-2" key={i}>{typeof v==='string'?v:num(v)}</td>)}</tr>)}</tbody></table></div><p className="text-xs">EC dS/m · N/P/K đầu dò giả lập, mg/kg.</p></details>
  <section className="rounded-xl border border-emerald-200 bg-emerald-50 p-3"><h3 className="font-bold">Mục tiêu và cách hạ CRS</h3>
   {base.ph<5.5?<><p className="text-sm">Đất đang chua. Ưu tiên {base.vwc>85?'xác nhận và xử lý úng trước':base.ec>1.5?'kiểm tra nguồn muối, nước tưới và thoát nước trước':'rà lịch vôi và nhu cầu trung hòa axit của đất'}. Chọn loại và lượng vôi theo nhu cầu đất, diện tích vùng rải và CCE sản phẩm. Rà các nguồn phân làm chua và vật tư có nguy cơ đưa Cd vào đất.</p><p className="mt-2 text-sm">Nếu pH cùng điểm đạt 5,5 / 6,0 / 6,5, CRS theo mô hình lần lượt là {num(crsFromPH(5.5))} / {num(crsFromPH(6))} / {num(crsFromPH(6.5))}. Đây là đối chiếu công thức, chưa dự báo liều hoặc thời gian đạt pH đó.</p></>:<p className="text-sm">pH đang từ 5,5 trở lên. Duy trì điều kiện rễ, kiểm tra EC và nước theo cây, kiểm soát nguồn gây chua. Tránh bón thêm vôi chỉ để ép điểm CRS giảm.</p>}
   <p className="mt-2 text-sm">Ghi sản phẩm, lượng, ngày và vùng xử lý. Đối chiếu số đo sau xử lý cùng góc, độ sâu, phương pháp và điều kiện ẩm tương đương. Thời điểm kiểm tra theo vật tư và trạng thái đất; chưa chốt số ngày khi thiếu dữ kiện.</p>
  </section>
  <h3 className="font-extrabold">Kế hoạch {selected} · ngày {date(base.measuredAt)}</h3>
  <DurianRuleCards result={result} crs={result.crs} simulated/>
  <details className="cdg-disclosure"><summary>Tài liệu làm cơ sở</summary>{evidenceTaskSources({sourceIds:['durian-ph-guidance','soil-buffer-2024']}).map(s=><a key={s.url} className="block py-2 text-sm underline" href={s.url} target="_blank" rel="noreferrer">{s.title} · {s.section}</a>)}</details>
  <fieldset className="space-y-2"><legend className="font-bold">Checklist thử</legend>{steps.map(step=><label className="flex gap-3 rounded-xl border p-3 text-sm" key={step}><input type="checkbox" checked={done.includes(step)} onChange={e=>setDone(old=>e.target.checked?[...old,step]:old.filter(s=>s!==step))}/>{step}</label>)}</fieldset>
  <p className="text-xs">Hoàn thành việc không tự thay đổi số đo. pH/CRS giảm chưa xác nhận Cd trong quả giảm.</p>
 </div></details>;
}
