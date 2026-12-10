import {useState} from 'react';
import {GardenGrid} from './GardenGrid';
import {TreeDetailView} from '../views/TreeDetailView';
import {DurianRuleCards} from './DurianRuleCards';
import {GARDEN_C_DAYS,GARDEN_C_TREES} from '../data/gardenCSimulation';
import type {Garden} from '../types';
import type {DetailedMeasurement,TreeLocation} from '../services/roomStorageService';
import {CD_MODEL} from '../utils/cdResearchModel';

const garden={id:'demo-vuon-c',name:'Vườn C',deviceId:'',province:'Cần Thơ',district:'',area:0,shape:'rectangle',length:24,width:24,crop:'Sầu riêng Ri6',soilType:'Sét pha thịt',soilTexture:'clay_loam',gridRows:3,gridCols:3} as Garden;
const trees:TreeLocation[]=GARDEN_C_TREES.map((tree,index)=>({id:tree.id,gardenId:garden.id,name:'Cây '+tree.id,spotNumber:index+1,variety:'Sầu riêng Ri6',treeAge:tree.age,height:tree.height,canopyWidth:tree.canopy,row:Math.floor(index/3)+1,col:index%3+1}));
const num=(value:number)=>value.toLocaleString('vi-VN',{maximumFractionDigits:2});
const date=(value:number)=>new Date(value).toLocaleDateString('vi-VN',{day:'2-digit',month:'2-digit',timeZone:'Asia/Ho_Chi_Minh'});
export default function GardenCSimulation({onBack}:{onBack?:()=>void}){
 const [selected,setSelected]=useState<string|null>(null);
 const [day,setDay]=useState(6);
 const [mode,setMode]=useState('map');
 const records:DetailedMeasurement[]=GARDEN_C_TREES.flatMap(tree=>tree.readings.map(row=>({
  id:row.id,gardenId:garden.id,spotId:tree.id,locationName:'Cây '+tree.id,timestamp:row.measuredAt,
  dayStr:date(row.measuredAt),timeStr:'08:00',sessionName:'Sáng',ph:row.ph,ec:row.ec,moisture:row.vwc,
  temperature:row.temperature,n:row.n,p:row.p,k:row.k,crs:row.crs,crsVersion:CD_MODEL.version,corner:1,simulated:true,syncedToCloud:false,
 })));
 const tree=trees.find(item=>item.id===selected);
 const row=GARDEN_C_TREES.find(item=>item.id===selected)?.readings[day];
 const reading=records.find(item=>item.spotId===selected&&item.timestamp===GARDEN_C_DAYS[day]);
 const history=tree?<details className="cdg-disclosure mt-4"><summary>Số liệu gốc · 7 lần đo · Dữ liệu giả lập</summary><div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr>{['Ngày','pH','EC','VWC','Nhiệt','N','P','K'].map(label=><th key={label}>{label}</th>)}</tr></thead><tbody>{records.filter(item=>item.spotId===tree.id).map(item=><tr key={item.id}>{[item.dayStr,item.ph,item.ec,item.moisture,item.temperature,item.n,item.p,item.k].map((value,i)=><td className="p-1" key={i}>{typeof value==='number'?num(value):value}</td>)}</tr>)}</tbody></table></div></details>:null;
 const solutions=row?.crs===null?<div className="rounded-xl bg-amber-50 p-3"><h3 className="font-bold">pH ngoài miền tính CRS</h3><ol className="list-decimal space-y-2 pl-5"><li>Kiểm tra hiệu chuẩn và tiếp xúc đầu dò.</li><li>Đối chiếu cùng góc, độ sâu và ghi phương pháp.</li><li>Nếu pH vẫn thấp, lấy mẫu xác định nhu cầu vôi trước khi chọn vật tư.</li></ol></div>:row?<DurianRuleCards result={row.result} crs={row.crs} simulated/>:null;
 const care=row?<div className="grid grid-cols-2 gap-3">{[['pH',row.ph],['EC (mS/cm)',row.ec],['VWC (%)',row.vwc],['Nhiệt (°C)',row.temperature],['N (mg/kg)',row.n],['P (mg/kg)',row.p],['K (mg/kg)',row.k]].map(([label,value])=><div key={label} className="rounded-xl bg-sky-50 p-3"><p>{label}</p><b>{num(Number(value))}</b></div>)}</div>:null;
 const crsPanel=row?<div className="rounded-2xl border border-emerald-700 p-4"><h3 className="font-bold">CRS (Dự đoán độ linh động Cadimi)</h3><p className="my-3 text-4xl font-extrabold" style={{color:row.result.band.color}}>{row.crs===null?'Ngoài miền':num(row.crs)+'/100'}</p><p>{row.result.band.label}</p><p>Cd linh động dự đoán: {row.cd===null?'Ngoài miền':num(row.cd)+' µg/kg'}</p><p className="text-xs">Dữ liệu giả lập. Cd dự đoán không phải số đo Cd trực tiếp.</p></div>:null;
 return <section className="cdg-field-garden mx-auto max-w-4xl space-y-3 p-3 pb-4 text-base text-slate-800">
  <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm font-bold text-amber-950">Dữ liệu giả lập · 63 lần đo · N/P/K tham khảo</p>
  <div className="flex flex-wrap gap-2" aria-label="Chọn ngày đo">{GARDEN_C_DAYS.map((time,index)=><button type="button" key={time} className="cdg-secondary-button text-sm aria-pressed:bg-emerald-900 aria-pressed:text-white" aria-pressed={index===day} onClick={()=>setDay(index)}>{date(time)}</button>)}</div>
  {tree&&row&&reading?<div key={tree.id}><TreeDetailView garden={garden} tree={tree} measurements={records} onBack={()=>setSelected(null)} onEdit={()=>{}} onMeasure={()=>{}} journal={history} preview={{reading,crs:row.crs,solutions,care,crsPanel}}/></div>:<>
   <section className="cdg-field-garden-heading"><div className="flex items-center justify-between gap-3"><p className="text-sm font-bold uppercase tracking-widest text-emerald-700">Hồ sơ vườn</p>{onBack?<button type="button" onClick={onBack} className="cdg-secondary-button">Đổi vườn</button>:<a href="./" className="cdg-secondary-button">Đổi vườn</a>}</div><h1 className="mt-1 text-[28px] font-bold leading-tight tracking-tight text-slate-900">Vườn C</h1><p className="mt-2 text-slate-500">Cần Thơ · Sầu riêng Ri6 · Sét pha thịt</p><div className="cdg-field-counts mt-3 grid grid-cols-3 divide-x divide-emerald-100 rounded-2xl bg-emerald-50 py-2">{[['Cây trong vườn',9],['Có số đo',9],['Ngày đo',7]].map(([label,count])=><div className="px-2 text-center" key={label}><p className="text-2xl font-bold text-emerald-950">{count}</p><p className="mt-1 text-xs font-medium text-emerald-800">{label}</p></div>)}</div></section>
   <div className="cdg-garden-view-switch" role="group" aria-label="Chế độ xem cây"><button type="button" aria-pressed={mode==='map'} onClick={()=>setMode('map')}>Sơ đồ</button><button type="button" aria-pressed={mode==='list'} onClick={()=>setMode('list')}>Danh sách</button></div>
   {mode==='map'?<GardenGrid garden={garden} trees={trees} records={records.filter(item=>item.timestamp===GARDEN_C_DAYS[day])} onSelect={setSelected} onAdd={()=>{}}/>:<div className="cdg-garden-tree-list" aria-label="Danh sách cây">{trees.map(item=><button type="button" key={item.id} onClick={()=>setSelected(item.id)} className="cdg-garden-tree-row"><strong>{item.name}</strong><span>H{item.row}C{item.col} · Dữ liệu giả lập</span></button>)}</div>}
  </>}
 </section>;
}
