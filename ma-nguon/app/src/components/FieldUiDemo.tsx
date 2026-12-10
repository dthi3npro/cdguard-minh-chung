import {useState, type FormEvent} from 'react';
import {ArrowRight, ClipboardCheck, FlaskConical, LayoutDashboard, RotateCcw, Sprout} from 'lucide-react';
import type {CornerIndex} from '../types';
import {MODEL_PH_DOMAIN, SENSOR_PH_RANGE} from '../config/phRanges';
import {crsFromPH, crsResearchBand} from '../utils/cdResearchModel';

type Method = 'paper' | 'meter';
type Screen = 'dashboard' | 'measure' | 'checklist';
type DemoReading = {
 id:string; gardenId:'demo-garden'; treeId:string; corner:CornerIndex; ph:number;
 method:Method; measuredAt:number; simulated:true;
};

const trees = [{id:'demo-01',name:'Cây 01'}, {id:'demo-02',name:'Cây 02'}];
const corners:CornerIndex[] = [1,2,3,4];
const methods = {paper:'Giấy thử pH',meter:'Máy đo pH'};
const paperColors = ['#b92f46','#d04445','#e16146','#ed8343','#efa445','#e5bd48','#bdc848','#78af51','#4d9c64','#389884','#348c9b','#497eab','#5d71ad','#7364a8','#825a98'];
const demoReadings:DemoReading[] = [
 {id:'demo-1',gardenId:'demo-garden',treeId:'demo-01',corner:1,ph:5.5,method:'paper',measuredAt:Date.now()-3_600_000,simulated:true},
 {id:'demo-2',gardenId:'demo-garden',treeId:'demo-01',corner:2,ph:6.2,method:'meter',measuredAt:Date.now()-7_200_000,simulated:true},
];
const card = 'min-w-0 rounded-2xl border border-[#dce7df] bg-white p-4 sm:p-5';
const control = 'min-h-11 min-w-0 rounded-xl border border-[#cedbd2] px-3 py-2 text-sm font-bold text-[#17382b] aria-pressed:border-[#1b6046] aria-pressed:bg-[#dff0e5]';
const primary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#164a36] px-4 py-2 text-sm font-bold text-white hover:bg-[#226148] disabled:opacity-50';
const format = new Intl.NumberFormat('vi-VN',{maximumFractionDigits:2});

function scoreFor(ph:number) {
 return ph>=MODEL_PH_DOMAIN[0]&&ph<=MODEL_PH_DOMAIN[1]?crsFromPH(ph):null;
}

function demoSteps(reading:DemoReading) {
 if(scoreFor(reading.ph)===null)return ['Đối chiếu số pH và phương pháp vừa nhập.', 'Ghi lại điều kiện lấy mẫu tại góc này.'];
 const observe=reading.ph<5.5?'Kiểm tra vị trí có đọng nước và mở lịch sử vật tư.':reading.ph>6.5?'Đối chiếu nhật ký nước tưới và các lần bón gần đây.':'Quan sát độ ẩm và tình trạng vùng gốc.';
 return [observe, 'Ghi nhận tình trạng của góc đang xem trong kịch bản thử.', 'Đánh dấu đã lên kế hoạch kiểm tra ở lần sau.'];
}

export default function FieldUiDemo(){
 const [screen,setScreen]=useState<Screen>('dashboard');
 const [treeId,setTreeId]=useState(trees[0].id);
 const [readings,setReadings]=useState(demoReadings);
 const [expanded,setExpanded]=useState(false);
 const [corner,setCorner]=useState<CornerIndex>(1);
 const [method,setMethod]=useState<Method>('paper');
 const [half,setHalf]=useState(false);
 const [draft,setDraft]=useState('');
 const [checked,setChecked]=useState<Record<string,number[]>>({});
 const tree=trees.find(item=>item.id===treeId)!;
 const history=readings.filter(item=>item.treeId===treeId);
 const latest=history[0];
 const count=new Set(history.map(item=>item.corner)).size;
 const crs=latest?scoreFor(latest.ph):null;
 const band=crsResearchBand(crs);
 const parsed=/^\d+(?:[.,]\d+)?$/.test(draft.trim())?Number(draft.trim().replace(',','.')):NaN;
 const valid=parsed>=SENSOR_PH_RANGE[0]&&parsed<=SENSOR_PH_RANGE[1];
 const done=latest?checked[latest.id]??[]:[];
 const steps=latest?demoSteps(latest):[];

 function save(event:FormEvent){
  event.preventDefault();
  if(!valid)return;
  const measuredAt=Date.now();
  setReadings(previous=>[{id:`demo-reading-${previous.length+1}`,gardenId:'demo-garden',treeId,corner,ph:parsed,method,measuredAt,simulated:true},...previous]);
  setDraft('');
  setScreen('checklist');
 }

 return <main className="min-h-dvh bg-[#f2f6f1] text-[#17382b]" style={{container:'cdguard / inline-size'}}>
  <div className="mx-auto grid w-full max-w-5xl gap-4 px-3 pb-8 pt-4 sm:gap-5 sm:px-6 sm:pt-7">
   <header className="flex flex-wrap items-center justify-between gap-2">
    <div className="flex min-w-0 items-center gap-2 font-extrabold tracking-wide"><Sprout size={22} aria-hidden="true"/>CDGuard</div>
    <span className="rounded-full bg-[#f5ebce] px-3 py-1 text-xs font-bold text-[#674b1c]">Dữ liệu giả lập</span>
   </header>
   <nav aria-label="Luồng thử" className="grid grid-cols-3 gap-1 rounded-2xl border border-[#dce7df] bg-white p-1.5 sm:gap-2">
    {([['dashboard','Tổng quan',LayoutDashboard],['measure','Đo pH',FlaskConical],['checklist','Checklist',ClipboardCheck]] as const).map(([id,label,Icon])=>
     <button key={id} type="button" onClick={()=>setScreen(id)} aria-current={screen===id?'step':undefined}
      className="flex min-h-11 min-w-0 flex-wrap items-center justify-center gap-1 rounded-xl px-1 py-2 text-xs font-bold aria-[current=step]:bg-[#164a36] aria-[current=step]:text-white sm:gap-2 sm:text-sm">
      <Icon size={16} aria-hidden="true"/>{label}
     </button>)}
   </nav>
   <div className="flex flex-wrap items-end justify-between gap-3">
    <div className="min-w-0">
     <p className="text-sm font-semibold text-[#476459]">Vườn thử nghiệm</p>
     <h1 className="text-2xl font-extrabold tracking-tight sm:text-4xl">{screen==='dashboard'?'Tổng quan vườn':screen==='measure'?'Nhập pH thử':'Việc cần làm'}</h1>
    </div>
    <label className="grid min-w-32 gap-1 text-sm font-bold">Cây đang xem
     <select className={control} value={treeId} onChange={event=>{setTreeId(event.target.value);setCorner(1);setDraft('');}}>
      {trees.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
     </select>
    </label>
   </div>
   {screen==='dashboard'&&<>
    <div className="grid min-w-0 gap-3 sm:grid-cols-3">
     <section className="min-w-0 rounded-2xl bg-[#164a36] p-4 text-white sm:p-5" aria-label="Số đo mới nhất">
      <h2 className="text-sm font-bold text-[#d5ecdd]">pH mới nhất</h2>
      <p className="mt-2 text-4xl font-extrabold tabular-nums">{latest?format.format(latest.ph):'—'}</p>
      <p className="mt-2 text-sm text-[#d5ecdd]">{latest?`Góc ${latest.corner} · ${methods[latest.method]}`:'Cây này chưa có số đo.'}</p>
     </section>
     <section className={card} aria-label="CRS dự đoán"><h2 className="text-sm font-bold">CRS dự đoán</h2>
      <p className="mt-2 text-4xl font-extrabold tabular-nums">{crs===null?'—':format.format(crs)}{crs!==null&&<span className="pl-1 text-sm">/100</span>}</p>
      <p className="mt-2 text-sm font-bold" style={{color:band.color}}>{latest&&crs===null?'Ngoài miền hiệu chỉnh':band.label}</p>
     </section>
     <section className={card}><h2 className="text-sm font-bold">Tiến độ đo quanh tán</h2>
      <p className="mt-2 text-3xl font-extrabold tabular-nums">{count}/4 <span className="text-sm">góc</span></p>
      <progress className="mt-2 h-3 w-full overflow-hidden rounded-full accent-[#277551] [&::-webkit-progress-bar]:bg-[#e4ebe5] [&::-webkit-progress-value]:bg-[#277551]" aria-label="Số góc đã đo" value={count} max={4}/>
     </section>
    </div>
    <section className={card} aria-label="Lịch sử và việc tiếp theo">
     <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-extrabold">Việc tiếp theo</h2>
      <button type="button" className={control} aria-expanded={expanded} aria-controls="demo-reading-history" onClick={()=>setExpanded(value=>!value)}>{expanded?'Xem nhanh':'Xem chi tiết'}</button>
     </div>
     <p className="mt-2 text-sm text-[#476459]">{latest?`${done.length}/${steps.length} việc đã đánh dấu cho số đo mới nhất.`:'Nhập số pH đầu tiên để mở checklist.'}</p>
     <div id="demo-reading-history" hidden={!expanded} className="mt-3">
      {history.length?<ul className="divide-y divide-[#e4ebe5]">{history.map(reading=><li key={reading.id} className="grid grid-cols-[1fr_auto] items-start gap-2 py-2 text-sm"><span className="min-w-0 break-words"><b>Góc {reading.corner} · pH {format.format(reading.ph)}</b><br/>{methods[reading.method]}</span><time dateTime={new Date(reading.measuredAt).toISOString()} className="text-[#476459]">{new Date(reading.measuredAt).toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'})}</time></li>)}</ul>:<p className="text-sm">Chưa có lịch sử cho {tree.name}.</p>}
     </div>
     <button type="button" className={`${primary} mt-3`} onClick={()=>setScreen('measure')}>Nhập pH thử <ArrowRight size={17} aria-hidden="true"/></button>
    </section>
   </>}
   {screen==='measure'&&<form onSubmit={save} className={`${card} grid gap-4`}>
    <fieldset><legend className="mb-2 font-extrabold">Góc đo · {tree.name}</legend><div className="grid grid-cols-4 gap-1.5">
     {corners.map(value=><button key={value} type="button" aria-pressed={corner===value} onClick={()=>{setCorner(value);setDraft('');}} className={`${control} px-1`}>Góc {value}</button>)}
    </div></fieldset>
    <fieldset><legend className="mb-2 font-extrabold">Cách nhập pH</legend><div className="grid grid-cols-2 gap-2">
     {(['paper','meter'] as const).map(value=><button key={value} type="button" className={control} aria-pressed={method===value} onClick={()=>{if(method!==value){setMethod(value);setDraft('');}}}>{methods[value]}</button>)}
    </div></fieldset>
    {method==='paper'?<fieldset className="grid gap-2"><legend className="mb-2 font-bold">Chọn mốc trên bảng giấy thử</legend>
     <p className="text-sm text-[#476459]">Màu chỉ minh họa. Dùng số in trên hộp giấy thử khi thực hành.</p>
     <div role="group" aria-label="Loại mốc" className="grid grid-cols-2 gap-2">
      <button className={control} type="button" aria-pressed={!half} onClick={()=>{if(half){setHalf(false);setDraft('');}}}>Mốc nguyên</button>
      <button className={control} type="button" aria-pressed={half} onClick={()=>{if(!half){setHalf(true);setDraft('');}}}>Mốc 0,5</button>
     </div>
     <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-8">{(half?paperColors.slice(0,-1):paperColors).map((color,index)=>{
      const value=index+(half?0.5:0); const label=format.format(value);
      return <button type="button" key={value} aria-label={`pH ${label}`} aria-pressed={valid&&parsed===value} onClick={()=>setDraft(String(value))} className={`${control} flex flex-col items-center gap-1 px-1`}>
       <span className="h-2 w-5 rounded-full" style={{background:color}} aria-hidden="true"/>{label}
      </button>;
     })}</div>
    </fieldset>:<label className="grid gap-2 font-bold">Số đọc trên máy đo pH
     <input className="min-h-11 rounded-xl border border-[#cedbd2] px-3 text-base font-normal" inputMode="decimal" placeholder="Ví dụ: 5,2" value={draft} aria-invalid={!!draft.trim()&&!valid} aria-describedby="demo-ph-help" onChange={event=>setDraft(event.target.value)}/>
     <span id="demo-ph-help" className={`text-sm font-normal ${draft.trim()&&!valid?'text-red-800':'text-[#476459]'}`}>{draft.trim()&&!valid?'Số pH chưa hợp lệ. Nhập một số từ 0 đến 14.':'Nhập từ 0 đến 14, dùng dấu phẩy hoặc dấu chấm.'}</span>
    </label>}
    <button className={primary} type="submit" disabled={!valid}>Lưu pH thử <ArrowRight size={17} aria-hidden="true"/></button>
   </form>}
   {screen==='checklist'&&<section className={`${card} grid gap-3`}>
    {latest?<>
     <h2 className="font-extrabold">{tree.name} · Góc {latest.corner}</h2>
     <p role="status" className="break-words text-sm"><b>pH {format.format(latest.ph)}</b> · {methods[latest.method]}{crs!==null?` · CRS ${format.format(crs)}/100`:' · Ngoài miền hiệu chỉnh CRS'}</p>
     <p className="rounded-xl bg-[#edf4e9] p-3 text-sm">{done.length}/{steps.length} việc đã đánh dấu · Checklist minh họa</p>
     <div className="grid gap-2">{steps.map((step,index)=><label key={step} className="flex min-h-11 min-w-0 items-start gap-3 rounded-xl border border-[#dce7df] p-3 text-sm">
      <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-[#277551]" checked={done.includes(index)} onChange={event=>{
       const mark=event.target.checked;
       setChecked(previous=>({...previous,[latest.id]:mark?[...done,index]:done.filter(item=>item!==index)}));
      }}/><span className="min-w-0 break-words">{step}</span>
     </label>)}</div>
    </>:<><h2 className="font-extrabold">Chưa có checklist cho {tree.name}</h2><p className="text-sm">Lưu một số đo thử để xem các việc minh họa.</p></>}
    <button className={`${primary} justify-self-start`} type="button" onClick={()=>setScreen(latest?'dashboard':'measure')}>{latest?'Về tổng quan':'Nhập pH thử'}</button>
   </section>}
   <footer className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#476459]">
    <span>Số đo và dấu tích chỉ tồn tại trong phiên thử.</span>
    <button type="button" className="inline-flex min-h-11 items-center gap-1.5 px-2 font-bold underline" onClick={()=>location.reload()}><RotateCcw size={15} aria-hidden="true"/>Đặt lại bản thử</button>
   </footer>
  </div>
 </main>;
}
