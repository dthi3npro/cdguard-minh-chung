import {gardenFieldCrsSummary} from '../services/gardenFieldData';
import {currentGardenCrs,crsContinuousColor} from '../services/currentGardenCrs';
import {readingPhIndex} from '../services/phIndex';
import {useDisplayMode} from '../services/displayMode';
import {expandManagement} from '../services/expandManagement';
import {MetricMascot} from './MetricMascot';
import {metricAssessment,phReference} from '../config/metricVisuals';
import {validMetricValue,type VisualMetric} from '../config/metricVisuals';
import {evaluateReadingQuality} from '../utils/crsCalculator';
import {crsResearchBand} from '../utils/cdResearchModel';
import React from 'react';
import {ArrowUpRight} from 'lucide-react';
import type {Garden} from '../types';
import type {DetailedMeasurement} from '../services/roomStorageService';
export function latestHomeReading(rows:DetailedMeasurement[],gardenId:string,treeIds:string[]){
 const ids=new Set(treeIds);
 return rows.filter(r=>r.gardenId===gardenId&&ids.has(r.spotId)&&Number.isFinite(r.timestamp)&&!r.simulated&&!/^demo[-_]/i.test(r.id)&&!/mô phỏng/i.test(r.notes||'')).sort((a,b)=>b.timestamp-a.timestamp)[0];
}
function number(value:unknown,digits=1,allowNegative=false){return typeof value==='number'&&Number.isFinite(value)&&(allowNegative||value>=0)?value.toLocaleString('vi-VN',{maximumFractionDigits:digits}):'—';}
export function homeMetricText(metric:VisualMetric,value:unknown,digits=1){return validMetricValue(metric,value)?number(value,digits,metric==='temp'):'—';}
export function HomeManagementCards({garden,gardenId,treeIds,reading,records,onCRS,onCare,crop,summary,scopeLabel,compact=false,sourceHistory,simulation}:{simulation?:{crs:number|null;label:string};garden?:Garden;gardenId?:string;treeIds?:string[];compact?:boolean;reading?:DetailedMeasurement;records?:DetailedMeasurement[];summary?:Partial<Record<'ph'|'ec'|'moisture'|'temperature'|'n'|'p'|'k'|'crs',number|null>>;sourceHistory?:{ph:number|null;ec:null;moisture:number|null;temperature:number|null;crs:number|null;count:number}|null;scopeLabel?:string;crop?:string;onCRS:()=>void;onCare:()=>void}){
 const source=!summary&&!reading?sourceHistory:null;
 const values:Partial<Record<'ph'|'ec'|'moisture'|'temperature'|'n'|'p'|'k'|'crs',number|null>>|undefined=summary??reading??source??undefined;
 // Display-only results; old stored points are never rewritten.
 const current=!summary&&reading?[reading,...(records||[])].filter(r=>r.gardenId===reading.gardenId&&r.spotId===reading.spotId&&Number.isFinite(r.timestamp)&&r.timestamp>0&&!r.simulated&&!/^demo[-_]/i.test(r.id)&&!/mô phỏng/i.test(r.notes||''))
  .sort((a,b)=>b.timestamp-a.timestamp).map(row=>({row,model:readingPhIndex(garden??{id:row.gardenId},row).analysis})).find(item=>item.model?.crsRaw!=null):undefined;
 const average=summary&&gardenId&&treeIds?currentGardenCrs(gardenId,treeIds,records||[]):undefined;
 const historical=summary&&gardenId&&!(records?.length)?gardenFieldCrsSummary(gardenId):undefined;
 const crsValue=simulation?simulation.crs:average?.mean??historical?.mean??current?.model?.crsDisplay??source?.crs??null;
 const crsStyle=crsContinuousColor(crsValue);
 const crsNote=simulation?simulation.label:summary?(average?.count?`CRS trung bình · ${average.count}/${average.total} cây có số liệu`:historical?.count?`CRS lịch sử · ${historical.count}/${historical.total} cây có số tính được`:'Chọn cây để xem CRS'):current?'CRS tính hiện tại':reading?'Chưa có số liệu phù hợp · xem lý do':source?.count?`CRS tạm tính · ${source.count}/4 số đo tính được`:'Chưa có số liệu';
 const manualOnly=useDisplayMode()==='farmer'&&!!reading?.manualMethod;
 const nutrients=(['n','p','k'] as const).filter(key=>!manualOnly||validMetricValue(key,values?.[key]));
 const crsPh=current?.row.ph??values?.ph;
 const crsOnScale=crsValue!==null&&Number.isFinite(crsValue)&&crsValue>=0&&crsValue<=100;
 if(compact) return <section className="cdg-home-modules" aria-label="Hai chức năng chính"><p className="cdg-home-scope">{scopeLabel||(reading?(reading.researchSource?'Lượt thí nghiệm nguồn':'Số đo gần nhất đã lưu'):source?'Số đo gốc · trung bình các điểm hợp lệ':'Chưa có số đo · chạm ô để mở')}</p><div className="cdg-home-module-grid">
  <button type="button" data-guide="home-crs" aria-label="Mở trang quản lý CRS" onClick={e=>expandManagement(e.currentTarget,onCRS)} style={crsStyle} className="cdg-home-module is-crs"><span className="cdg-home-module-title"><span>CRS <small className="block text-[0.82em] leading-snug">(Dự đoán độ linh động Cadimi)</small></span><ArrowUpRight size={19}/></span><span className="cdg-home-crs-value"><MetricMascot metric="crs" size={44}/><strong>{number(crsValue,2)}</strong></span><span className="cdg-home-module-note">{crsNote}</span><span className="cdg-home-ph">pH <b>{homeMetricText('ph',crsPh,2)}</b></span><span className="cdg-home-module-detail cdg-home-crs-detail">
    <b>{crsResearchBand(crsValue).label}</b>
    {crsOnScale&&<span className="cdg-home-crs-scale" aria-hidden="true"><span className="cdg-home-crs-track"><span style={{left:crsValue+'%'}}/></span><span className="cdg-home-crs-ticks"><span>0</span><span>25</span><span>50</span><span>75</span><span>100</span></span></span>}
   </span><span className="cdg-home-module-foot">Xem đất và vôi <ArrowUpRight size={14}/></span></button>
  <button type="button" data-guide="home-care" aria-label="Mở trang quản lý vườn của cây" onClick={e=>expandManagement(e.currentTarget,onCare)} className="cdg-home-module is-care"><span className="cdg-home-module-title">Chăm sóc vườn<ArrowUpRight size={19}/></span><dl className="cdg-home-care-values">{([['pH','ph','',2],['EC','ec','dS/m',3],['Ẩm','moisture','%',1],['Nhiệt','temperature','°C',1]] as const).filter(([,key])=>!manualOnly||validMetricValue(key==='temperature'?'temp':key,values?.[key])).map(([label,key,unit,digits])=><div key={key}><dt>{label}{unit&&<small>{unit}</small>}</dt><dd>{homeMetricText(key==='temperature'?'temp':key,values?.[key],digits)}</dd></div>)}</dl>{nutrients.length>0&&<span className="cdg-home-nutrients">{nutrients.map(key=><span key={key} className="cdg-home-nutrient">
    <MetricMascot metric={key} size={28}/>
    <span><small>{{n:'N · Đạm',p:'P · Lân',k:'K · Kali'}[key]}</small><b>{homeMetricText(key,values?.[key])}</b></span>
   </span>)}</span>}<span className="cdg-home-module-foot">{manualOnly?'Xem chỉ số đã đo':'Theo dõi N/P/K'}<ArrowUpRight size={14}/></span></button>
 </div>{reading&&!reading.researchSource&&evaluateReadingQuality(reading).isSuspectReading&&<p className="cdg-home-quality">Mẫu cần kiểm tra · chạm ô để xem</p>}</section>;

 return <section className="space-y-2" aria-label="Hai chức năng chính"><p className="text-xs text-slate-500">{scopeLabel|| (reading?`Lần đo gần nhất · ${reading.locationName||'Cây đã đo'} · ${new Date(reading.timestamp).toLocaleString('vi-VN')}`:'Chưa có số đo · bấm ô để mở quản lý')}</p><div className="grid grid-cols-2 gap-3">
  <button type="button" aria-label="Mở trang quản lý CRS" onClick={e=>expandManagement(e.currentTarget,onCRS)} data-guide="home-crs" style={crsStyle} className="flex min-h-56 flex-col rounded-3xl bg-emerald-900 p-4 text-left text-white"><span className="flex w-full items-center justify-between font-extrabold"><span>CRS <small className="block text-[0.82em] leading-snug">(Dự đoán độ linh động Cadimi)</small></span><ArrowUpRight size={20}/></span><span className="mt-3"><MetricMascot metric="crs" size={60}/></span><strong className="mt-2 text-4xl">{number(crsValue,2)}</strong><span className="mt-1 text-xs text-emerald-100">{crsNote}</span><span className="mt-4 text-sm">pH {homeMetricText('ph',crsPh,2)}</span><span className="mt-auto pt-3 text-xs text-emerald-100">Xem đất và vôi</span></button>
  <button type="button" aria-label="Mở trang quản lý vườn của cây" onClick={e=>expandManagement(e.currentTarget,onCare)} data-guide="home-care" className="flex min-h-56 flex-col rounded-3xl bg-sky-900 p-4 text-left text-white"><span className="flex items-start justify-between gap-1 font-extrabold"><span>Quản lý<br/>chăm sóc vườn</span><ArrowUpRight size={20} className="shrink-0"/></span><dl className="mt-4 grid grid-cols-2 gap-3 text-sm">{[['pH',values?.ph,''],['EC',values?.ec,'dS/m'],['Ẩm',values?.moisture,'%'],['Nhiệt',values?.temperature,'°C']].map(([label,value,unit])=><div key={String(label)}><dt className="flex items-center gap-1 text-xs text-sky-100"><MetricMascot size={26} metric={({pH:'ph',EC:'ec',Ẩm:'moisture',Nhiệt:'temp'} as Record<string,VisualMetric>)[String(label)]} assessment={metricAssessment(({pH:'ph',EC:'ec',Ẩm:'moisture',Nhiệt:'temp'} as Record<string,VisualMetric>)[String(label)],typeof value==='number'?value:null,label==='pH'?phReference(crop||''):null,!!reading&&!reading.researchSource&&evaluateReadingQuality(reading).isSuspectReading).kind}/>{label}</dt><dd className="font-bold">{homeMetricText(({pH:'ph',EC:'ec',Ẩm:'moisture',Nhiệt:'temp'} as Record<string,VisualMetric>)[String(label)],value,label==='EC'?3:1)} <small>{unit}</small></dd></div>)}</dl><span className="mt-auto pt-3 text-xs text-sky-100">N {homeMetricText('n',values?.n)} · P {homeMetricText('p',values?.p)} · K {homeMetricText('k',values?.k)}<br/>N/P/K tham khảo</span></button>
 </div>{reading&&!reading.researchSource&&evaluateReadingQuality(reading).isSuspectReading&&<p className="rounded-xl bg-purple-100 p-2 text-xs font-bold text-purple-900">Mẫu cần kiểm tra · mở quản lý để xem chi tiết</p>}{!reading&&!summary&&<p className="text-xs text-slate-500">— Chưa có số liệu</p>}</section>;
}
