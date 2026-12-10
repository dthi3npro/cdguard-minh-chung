import {useState} from 'react';
import {ResponsiveContainer,LineChart,Line,XAxis,YAxis,Tooltip} from 'recharts';
import type {Garden} from '../types';
import {roomStorageService,type DetailedMeasurement} from '../services/roomStorageService';
import {effectiveTreeGarden} from '../services/treeCareContext';
import {readingPhIndex} from '../services/phIndex';

const dayMs=86400000,offset=7*3600000;
const dayKey=(at:number)=>new Date(at+offset).toISOString().slice(0,10);
const shortDay=(key:string)=>key.slice(8)+'/'+key.slice(5,7);
const timeLabel=new Intl.DateTimeFormat('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit'});
const n=(value:number|null|undefined,digits=2)=>typeof value==='number'&&Number.isFinite(value)?value.toLocaleString('vi-VN',{maximumFractionDigits:digits}):'—';

export function CurrentCRSTimeline({garden,records}:{garden:Garden;records:DetailedMeasurement[]}){
 const rows=records.filter(r=>r.gardenId===garden.id&&Number.isFinite(r.timestamp)&&r.timestamp>0).sort((a,b)=>a.timestamp-b.timestamp);
 const ids=[...new Set(rows.map(r=>r.spotId))];
 const [choice,setChoice]=useState('');
 const treeId=ids.includes(choice)?choice:ids[0];
 if(!rows.length)return <p className="text-sm">Chưa có số đo có ngày để vẽ diễn biến CRS.</p>;
 const treeRows=rows.filter(r=>r.spotId===treeId);
 const end=Date.parse(dayKey(treeRows.at(-1)!.timestamp)+'T00:00:00Z');
 const startKey=new Date(end-6*dayMs).toISOString().slice(0,10);
 const endKey=dayKey(treeRows.at(-1)!.timestamp);
 const byDay=new Map<string,DetailedMeasurement[]>();
 for(const reading of treeRows){
  const key=dayKey(reading.timestamp);
  if(key<startKey)continue;
  const samples=byDay.get(key)??[];
  samples.push(reading);
  byDay.set(key,samples);
 }
 const oneDay=byDay.size===1;
 const profile=effectiveTreeGarden(garden,typeof localStorage==='undefined'?undefined:roomStorageService.getTreeLocations(garden.id).find(t=>t.id===treeId));
 const timeline=[...byDay].flatMap(([key,samples])=>(oneDay?samples:samples.slice(-1)).map(reading=>({
  key:reading.id,label:oneDay?(reading.corner?`Góc ${reading.corner}`:timeLabel.format(reading.timestamp)):shortDay(key),
  time:timeLabel.format(reading.timestamp),reading,count:samples.length,crs:readingPhIndex(profile,reading).analysis?.crsDisplay??null,
 })));
 const name=treeRows[0].locationName||treeId;
 return <section className="space-y-3 rounded-2xl border border-emerald-200 bg-white p-3" aria-label="Diễn biến CRS 7 ngày">
  <h3 className="text-lg font-extrabold">{oneDay?`CRS theo lần đo · ${shortDay(endKey)}`:'Diễn biến CRS · 7 ngày'}</h3>
  <label className="block text-sm font-bold">Cây xem biểu đồ<select aria-label="Cây xem diễn biến CRS" value={treeId} className="mt-1 min-h-12 w-full rounded-xl border px-3" onChange={e=>setChoice(e.target.value)}>{ids.map(id=><option key={id} value={id}>{rows.find(r=>r.spotId===id)?.locationName||id}</option>)}</select></label>
  <p className="text-xs text-slate-600">{name} · {oneDay?`${timeline.length} lần đo ngày ${shortDay(endKey)}`:'Lần đo mới nhất của mỗi ngày có số liệu trong 7 ngày'}</p>
  {timeline.some(r=>r.crs!==null)?<div className="h-56" role="img" aria-label={(oneDay?'Biểu đồ CRS theo lần đo ':'Biểu đồ CRS 7 ngày ')+name}><ResponsiveContainer width="100%" height="100%"><LineChart data={timeline} margin={{left:0,right:14,top:8,bottom:8}}><XAxis dataKey="label"/><YAxis domain={[0,100]} width={35}/><Tooltip/><Line dataKey="crs" name="CRS /100" stroke={oneDay?'none':'#166534'} dot={{r:4,fill:'#166534',stroke:'#166534'}} isAnimationActive={false}/></LineChart></ResponsiveContainer></div>:<p>Các lần đo này chưa có CRS. Xem số đo gốc trong bảng dưới.</p>}
  <div className="overflow-x-auto"><table className="w-full whitespace-nowrap text-right text-sm"><thead><tr>{[oneDay?'Điểm đo':'Ngày',...(!oneDay?['Lần đo']:[]),'pH','CRS /100','EC dS/m','Ẩm %','°C','N','P','K'].map(label=><th key={label} scope="col" className="p-2">{label}</th>)}</tr></thead><tbody>{timeline.map(row=><tr key={row.key} className="border-t"><th scope="row" className="p-2">{row.label}{oneDay&&row.reading.corner&&<small className="block text-slate-500">{row.time}</small>}</th>{!oneDay&&<td className="p-2">{row.count}</td>}{[row.reading.ph,row.crs,row.reading.ec,row.reading.moisture,row.reading.temperature,row.reading.n,row.reading.p,row.reading.k].map((value,index)=><td className="p-2" key={index}>{n(value,index===2?3:2)}</td>)}</tr>)}</tbody></table></div>
  <p className="text-xs text-slate-600">N/P/K đầu dò chỉ tham khảo. So sánh giữa các lần đo cùng góc và cùng phương pháp.</p>
  {garden.id==='demo-vuon-c'&&<p className="text-xs font-bold text-amber-800">Vườn C có dữ liệu mô phỏng phục vụ thử nghiệm.</p>}
 </section>;
}
