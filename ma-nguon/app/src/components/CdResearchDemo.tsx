import React,{useState} from 'react';
import type {Garden} from '../types';
import type {DetailedMeasurement} from '../services/roomStorageService';
import {CdResearchPanel} from './CdResearchPanel';
import {TreeMetricCharts} from './TreeMetricCharts';
import {MetricSummaryCard} from './MetricSummaryCard';
import {MetricReadingDetails} from './MetricReadingDetails';
import {LeafPhotoPanel} from './LeafPhotoPanel';
import {METRIC_VISUALS,metricReference,metricScale,type VisualMetric} from '../config/metricVisuals';
/** Memory-only presentation fixture. Never calls garden storage, Firebase or AI. */
export function CdResearchDemo(){
 const [page,setPage]=useState(new URLSearchParams(location.search).get('screen')==='leaf'?'leaf':'overview'),[metric,setMetric]=useState<VisualMetric>('ph'),[details,setDetails]=useState<VisualMetric|null>(null);
 const garden={id:'research-illustration',name:'Vườn minh họa nghiên cứu',soilTexture:'silty_clay',soilType:'Nền đất thí nghiệm',crop:'sầu riêng'} as Garden;
 const records:DetailedMeasurement[]=[4.445,4.865,5.19,5.91].map((ph,i)=>({id:`illustration-${i}`,gardenId:garden.id,spotId:'illustration-tree',locationName:'Cây minh họa 01',timestamp:Date.UTC(2026,9,1+i,2),dayStr:`${1+i}/10`,timeStr:'09:00',sessionName:'Sáng',ph,ec:0.12,moisture:32,temperature:29.8,crs:null,simulated:true,syncedToCloud:false}));
 const latest=records.at(-1)!;
 return <main className="min-h-screen bg-[#f5f7f5] p-4 text-emerald-950"><header className="sticky top-0 z-10 mb-4 border-b border-emerald-200 bg-[#f5f7f5] pb-3"><b className="text-xl">CDGUARD</b><p className="font-bold text-amber-800">Dữ liệu minh họa</p><p className="text-xs">Không phải dữ liệu thực địa · bộ nhớ riêng</p></header><nav className="mb-4 flex gap-2">{[['overview','Thông số'],['research','CRS & Cd'],['history','Lịch sử']].map(([id,label])=><button className={`min-h-11 rounded-xl border px-3 font-bold ${page===id?'bg-emerald-900 text-white':'bg-white'}`} type="button" key={id} onClick={()=>setPage(id)}>{label}</button>)}</nav>
 {page==='overview'&&<><h1 className="mb-3 text-xl font-extrabold">Thông số · Cây minh họa 01</h1><div className="grid grid-cols-2 gap-3">{(['ph','ec','moisture','temp'] as VisualMetric[]).map(key=>{const field=key==='temp'?'temperature':key;return <div key={key}><MetricSummaryCard metric={key} label={METRIC_VISUALS[key].label} value={latest[field]} unit={METRIC_VISUALS[key].unit} selected={metric===key} reference={metricReference(key,garden.crop)} scale={metricScale(key,records.map(r=>r[field]))} onClick={()=>{setMetric(key);setPage('history');}} onDetails={()=>{setMetric(key);setDetails(key);}}/></div>;})}</div><p className="mt-3 text-xs">pH minh họa từ bộ hiệu chỉnh. EC, ẩm và nhiệt chỉ minh họa giao diện, không dùng để tính CRS.</p>{details&&<MetricReadingDetails statistic="latest" metric={details} value={latest[details==='temp'?'temperature':details]} scope="Cây minh họa 01" reference={metricReference(details,garden.crop)} onClose={()=>setDetails(null)} onChart={()=>{setMetric(details);setDetails(null);setPage('history');}}/>}</>}
 {page==='research'&&<CdResearchPanel garden={garden} records={records} treeId="illustration-tree" illustration/>}
 {page==='history'&&<><h1 className="mb-4 text-xl font-extrabold">Lịch sử minh họa · một cây</h1><TreeMetricCharts records={records} selected={metric} onSelect={setMetric}/><p className="mt-4 text-sm">Các ngày chỉ minh họa thao tác xem biểu đồ. Không phải chuỗi đo thực địa hay dự báo sau bón vôi.</p></>}
 {page==='leaf'&&<LeafPhotoPanel gardenId={garden.id} gardenCrop="sầu riêng"/>}
 </main>;
}
