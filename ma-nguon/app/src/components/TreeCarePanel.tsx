import {researchRecordLabel} from '../services/fptResearchGarden';
import {downloadMetricCSV} from '../services/metricDataExport';
import {TreeCareAssistant} from './TreeCareAssistant';
import React,{useEffect,useState} from 'react';
import type {Garden} from '../types';
import type {TreeLocation,DetailedMeasurement} from '../services/roomStorageService';
import {refreshGardenAlerts,subscribeGardenAlerts,type GardenAlertSnapshot} from '../services/gardenAlertService';
import {ALERT_CONFIG,ALERT_SOURCES} from '../alerts/config';
import {MetricSummaryCard} from './MetricSummaryCard';
import {TreeMetricCharts} from './TreeMetricCharts';
import {scopedTreeMeasurements} from '../services/gardenLayout';
import {MetricReadingDetails} from './MetricReadingDetails';
import {evaluateReadingQuality} from '../utils/crsCalculator';
import {NutrientEstimatesPanel} from './NutrientEstimatesPanel';
import {TuanTuongTreeHistory} from './TuanTuongTreeHistory';
import {tuanTuongGroupForTree,tuanTuongTreeSummary} from '../services/tuanTuongTrees';
import {useDisplayMode} from '../services/displayMode';
import {phReference,metricReference,metricScale,validMetricValue,METRIC_VISUALS,type VisualMetric} from '../config/metricVisuals';
import {DurianPhSummary} from './DurianPhSummary';
import {PhCareChecklist} from './PhCareChecklist';
import {limingSummary} from '../services/gardenLiming';
import {FertilizerJournalPanel} from './FertilizerJournalPanel';
import {TreeSoilCareChecklist} from './TreeSoilCareChecklist';
import {effectiveTreeGarden} from '../services/treeCareContext';
import type {CareStage} from '../alerts/types';
export function TreeCarePanel({garden,tree,records:inputRecords,showAssistant=true,onAssistant}:{garden:Garden;tree:TreeLocation;records:DetailedMeasurement[];showAssistant?:boolean;onAssistant?:()=>void}) {
 const records=scopedTreeMeasurements(inputRecords,garden.id,tree.id);
 const [tab,setTab]=useState<'readings'|'charts'|'analysis'|'assistant'|'solutions'>('solutions'),[metric,setMetric]=useState<VisualMetric>('ph'),[details,setDetails]=useState<VisualMetric|null>(null);
 const [snapshot,setSnapshot]=useState<GardenAlertSnapshot>(),[error,setError]=useState('');
 useEffect(()=>{if(garden.researchDataset)return;const reload=()=>{try{setSnapshot(refreshGardenAlerts(garden));setError('');}catch{setError('Chưa đọc được cảnh báo chăm sóc.');}};reload();return subscribeGardenAlerts(reload);},[garden.id,tree.id,garden]);
 const latest=[...records].sort((a,b)=>b.timestamp-a.timestamp)[0],source=latest?null:tuanTuongTreeSummary(garden.id,tree.id),alerts=snapshot?.gardenId===garden.id?snapshot.alerts.filter(a=>a.scope.treeId===tree.id&&a.status==='mo'&&!a.childIds):[];
 const manualOnly=useDisplayMode()==='farmer'&&!!latest?.manualMethod;
 return <section className="cdg-care-panel space-y-3" data-module="tree-care"><header><h3 className="text-xl font-extrabold">Chăm sóc · {tree.name}</h3><p className="mt-1 text-xs text-slate-500">{latest?`${latest.researchSource?'Dữ liệu thí nghiệm':'Số đo của cây này'} · ${researchRecordLabel(latest)}`:tuanTuongGroupForTree(garden.id,tree.id)?'Trung bình các số đo gốc hợp lệ · chưa có lần đo mới':'Cây này chưa có số liệu'}</p></header>
 <nav className="cdg-section-tabs" aria-label="Chức năng chăm sóc cây">{[['solutions','Việc chăm sóc'],['readings','Chỉ số & Nhật ký phân'],['charts','Biểu đồ'],...(showAssistant||onAssistant?[['assistant','Trợ lý AI']]:[])].map(([id,label])=><button type="button" key={id} aria-pressed={tab===id} className={`min-h-12 rounded-xl border px-3 font-bold ${tab===id?'bg-sky-900 text-white':'bg-white'}`} onClick={()=>id==='assistant'&&onAssistant?onAssistant():setTab(id as typeof tab)}>{label}</button>)}</nav>
 {error&&<p role="alert">{error}</p>}
 <div key={tab} className="cdg-module-content space-y-5">
 {tab==='solutions'&&<TreeSoilCareChecklist garden={garden} treeId={tree.id} records={records} stage={effectiveTreeGarden(garden,tree).careProfile?.stage as CareStage|undefined}/>}
 {tab==='analysis'&&metric==='ph'&&<><DurianPhSummary ph={latest?.ph} crop={garden.crop}/><PhCareChecklist garden={garden} reading={latest}/></>}
 {tab==='readings'&&<><TuanTuongTreeHistory gardenId={garden.id} treeId={tree.id}/><div className="grid grid-cols-2 gap-3">{(['ph','ec','moisture','temp','n','p','k'] as const).filter(key=>!manualOnly||validMetricValue(key,latest?.[key==='temp'?'temperature':key])).map(key=>{const field=key==='temp'?'temperature':key,info=METRIC_VISUALS[key];return <div key={key}><MetricSummaryCard metric={key} label={info.label} value={latest?.[field]??(field==='ph'||field==='ec'||field==='moisture'||field==='temperature'?source?.[field]:null)??null} count={source&&['ph','moisture','temp'].includes(key)?source.count:undefined} qualityWarning={!['n','p','k'].includes(key)&&!!latest&&!latest.researchSource&&evaluateReadingQuality(latest).isSuspectReading} unit={info.unit} selected={metric===key} onClick={()=>{setMetric(key);setTab('charts');}} onDetails={()=>{setMetric(key);setDetails(key);}} scale={metricScale(key,records.map(r=>r[field]))} reference={metricReference(key,garden.crop)}/><button type="button" disabled={!records.length} className="mt-1 min-h-10 w-full text-xs font-bold text-sky-900 disabled:opacity-40" onClick={()=>downloadMetricCSV(records,key)}>Tải {info.label} · CSV</button></div>;})}</div>{!manualOnly&&<NutrientEstimatesPanel reading={latest||{}}/>}<section className="rounded-2xl border border-emerald-200 bg-white p-3 text-sm"><h4 className="font-bold text-emerald-950">Vôi chung của vườn</h4><p className="mt-1 text-slate-700">{limingSummary(garden.limingHistory)}</p></section><FertilizerJournalPanel gardenId={garden.id}/><details className="cdg-disclosure"><summary>Phân tích và cảnh báo đất</summary><button type="button" className="cdg-secondary-button mt-2" onClick={()=>setTab('analysis')}>Mở phân tích</button></details></>}
 {tab==='charts'&&(records.length||!source?<TreeMetricCharts records={records} selected={metric} onSelect={setMetric} includeNutrients/>:<p>Chưa có biểu đồ theo thời gian vì số đo gốc chưa xác nhận ngày giờ. Xem bốn số đo ở phía trên.</p>)}
 {tab==='analysis'&&<><button type="button" className="cdg-secondary-button" onClick={()=>setTab('readings')}>← Về chỉ số và nhật ký</button><nav className="flex flex-wrap gap-2" aria-label="Chọn chỉ số phân tích">{(['ph','ec','moisture','temp','n','p','k'] as const).map(key=><button key={key} className={`min-h-11 rounded-xl border px-3 ${key===metric?'bg-sky-900 text-white':''}`} aria-pressed={key===metric} onClick={()=>setMetric(key)}>{METRIC_VISUALS[key].label}</button>)}</nav>
 {!['n','p','k'].includes(metric)&&([metric==='temp'?'temperature':metric] as const).map(metric=>{const list=alerts.filter(a=>a.trigger.some(t=>t.param===metric)||(metric==='ph'&&a.ruleId.startsWith('VOI_')));return <section key={metric} className="space-y-3 rounded-2xl border p-3"><h4 className="text-lg font-extrabold">{({ph:'pH',ec:'EC',moisture:'Độ ẩm',temperature:'Nhiệt độ',n:'N',p:'P',k:'K'})[metric]}</h4>{list.length?list.map(a=><article key={a.id} className={`rounded-xl p-3 ${a.level==='canh_bao'?'bg-red-50':'bg-amber-50'}`}><b>{a.message}</b><ol className="list-decimal space-y-2 pl-5 pt-2">{a.actions.map(action=><li key={action}>{action}</li>)}</ol>{a.sourceIds.map(id=>{const s=ALERT_SOURCES.find(s=>s.id===id);return s?<p key={id} className="mt-2 text-xs">{s.url?<a href={s.url} target="_blank" rel="noreferrer" className="underline">{s.name}</a>:s.name}</p>:null;})}</article>):<p className="text-sm text-slate-600">Chưa có cảnh báo F2 đang mở cho chỉ số này. Không có cảnh báo chưa có nghĩa đã an toàn.</p>}{metric!=='ph'&&<p className="text-xs text-slate-600">Đối chiếu nền vườn khi đủ mẫu và điều kiện kiểm định; chưa đặt thêm ngưỡng.</p>}</section>;})}

 {['n','p','k'].includes(metric)&&<p className="rounded-xl bg-slate-50 p-3">N/P/K chỉ tham khảo. Chưa đủ đơn vị và ngưỡng có nguồn để phân tích thiếu/đủ hoặc đề xuất liều phân.</p>}</>}
 {tab==='assistant'&&showAssistant&&<TreeCareAssistant key={tree.id} garden={garden} tree={tree}/>}
 </div>
 {details&&<MetricReadingDetails statistic={source?'average':'latest'} metric={details} value={latest?.[details==='temp'?'temperature':details]??((details==='ph'||details==='ec'||details==='moisture'||details==='temp')?source?.[details==='temp'?'temperature':details]:null)??null} scope={`Cây ${tree.name}`} reference={metricReference(details,garden.crop)} onClose={()=>setDetails(null)} onChart={()=>{setDetails(null);setTab('charts');}}/>}
 </section>;
}
