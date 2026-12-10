import {CurrentCRSTimeline} from './CurrentCRSTimeline';
import {FertilizerJournalPanel} from './FertilizerJournalPanel';
import {gardenSoilLabel} from '../config/soilParams';
import {limingSummary} from '../services/gardenLiming';
import {NutrientGuide} from './NutrientGuide';
import {CdResearchPanel} from './CdResearchPanel';
import React,{useState} from 'react';
import type {Garden} from '../types';
import {roomStorageService,type DetailedMeasurement} from '../services/roomStorageService';
import {gardenCrsOverview,gardenOverviewValues,OVERVIEW_METRICS} from '../services/gardenOverview';
import {MetricSummaryCard} from './MetricSummaryCard';
import {MetricReadingDetails} from './MetricReadingDetails';
import {TreeMetricCharts} from './TreeMetricCharts';
import {METRIC_VISUALS,metricReference,metricScale,type VisualMetric} from '../config/metricVisuals';
import {readingCountLabel} from '../services/crsPresentation';
import {downloadMetricCSV} from '../services/metricDataExport';
function GardenSoilLimeCard({garden}:{garden:Garden}){
 return <section className="rounded-2xl border border-emerald-200 bg-white p-3 text-sm"><h3 className="font-bold text-emerald-950">Sa cấu &amp; lượng vôi của vườn</h3><p className="text-xs text-slate-600">{gardenSoilLabel(garden)} · dùng chung mọi cây</p><p className="mt-1 text-slate-800">{limingSummary(garden.limingHistory)}</p></section>;
}
export function GardenOverviewPanel({garden,mode,records,totalRecords,hasSoilEditor=false,showTimeline=true,onSolutions,crsSummary,onSelectReading,selectedReadingId}:{garden:Garden;hasSoilEditor?:boolean;totalRecords?:number;showTimeline?:boolean;onSolutions?:(reading?:DetailedMeasurement)=>void;crsSummary?:ReturnType<typeof gardenCrsOverview>;onSelectReading?:(reading?:DetailedMeasurement)=>void;selectedReadingId?:string;mode:'crs'|'care';records:DetailedMeasurement[]}){
 const [metric,setMetric]=useState<VisualMetric>('ph');
 const [details,setDetails]=useState<VisualMetric|null>(null);
 const {values,counts}=gardenOverviewValues(records);
 const openChart=(target:VisualMetric)=>{setMetric(target);document.querySelector('[data-overview-chart]')?.scrollIntoView({behavior:document.documentElement.dataset.motion==='light'||document.documentElement.dataset.reducedMotion==='true'?'auto':'smooth'});};
 if(mode==='crs'){
  const summary=crsSummary??gardenCrsOverview(garden,typeof localStorage==='undefined'?[]:roomStorageService.getTreeLocations(garden.id),records);
  return <section className="cdg-module-content space-y-4"><CdResearchPanel garden={garden} records={records} heading="Kết quả theo lần đo" onSolutions={onSolutions} gardenSummary={summary} countLabel={readingCountLabel(records.length,totalRecords??records.length)} onSelectReading={onSelectReading} selectedReadingId={selectedReadingId}/>{!hasSoilEditor&&<GardenSoilLimeCard garden={garden}/>} {showTimeline&&<CurrentCRSTimeline garden={garden} records={records}/>} {!records.length&&<p>Chưa có lần đo đã lưu của cây để tính CRS.</p>}</section>;
 }
 return <section className="cdg-module-content space-y-4"><header><h2 className="text-xl font-extrabold">Các chỉ số · Toàn vườn</h2><p className="mt-1 text-xs text-slate-500">Trung bình các lần đo; mỗi chỉ số chỉ tính mẫu hợp lệ có số liệu. Xem riêng cây bằng bộ lọc bên trên.</p></header><div className="grid grid-cols-2 gap-3">{OVERVIEW_METRICS.map(key=>{const field=key==='temp'?'temperature':key,info=METRIC_VISUALS[key];return <div key={key}><MetricSummaryCard label={info.label} metric={key} value={values[field]} count={counts[key]} unit={info.unit} selected={key===metric} onClick={()=>openChart(key)} onDetails={()=>{setMetric(key);setDetails(key);}} reference={metricReference(key,garden.crop)} scale={metricScale(key,records.map(r=>r[field]))}/><button className="min-h-10 w-full text-xs font-bold text-sky-900" type="button" onClick={()=>downloadMetricCSV(records,key)}>Tải {info.label} · CSV</button></div>;})}</div>{!hasSoilEditor&&<GardenSoilLimeCard garden={garden}/>}<NutrientGuide/><div data-overview-chart><TreeMetricCharts records={records} selected={metric} onSelect={setMetric} includeNutrients scopeLabel="toàn vườn"/></div><FertilizerJournalPanel gardenId={garden.id}/>{details&&<MetricReadingDetails statistic="average" metric={details} value={values[details==='temp'?'temperature':details]} scope={`Toàn vườn · ${garden.name}`} reference={metricReference(details,garden.crop)} onClose={()=>setDetails(null)} onChart={()=>{const target=details;setDetails(null);openChart(target);}}/>}</section>;
}
