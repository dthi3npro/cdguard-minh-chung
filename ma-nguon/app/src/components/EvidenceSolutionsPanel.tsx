import React,{useEffect,useState} from 'react';
import type {Garden} from '../types';
import type {DetailedMeasurement,TreeLocation} from '../services/roomStorageService';
import {buildActionableCrsRemediation,buildEvidencePlan,crsAfterCareStep,evidenceReadingPoints,evidenceTaskSources,phNeedsConfirmation,priorityEvidencePoints,soilCareSignals,solutionPhSource,RESEARCH_EVIDENCE,EVIDENCE_VERSION,type EvidenceTask,type SolutionPeriod} from '../services/evidenceSolutions';
import {gardenSoilLabel} from '../config/soilParams';
import {limingDaysElapsed,limingSummary} from '../services/gardenLiming';
import {fieldJournal,type FieldNote} from '../services/fieldJournalService';
import {evaluateReadingQuality} from '../utils/crsCalculator';
import {METRIC_VISUALS} from '../config/metricVisuals';
import {SOP_SOURCES} from '../services/crossModalSop';
import {TreeDurianMatrix} from './TreeDurianMatrix';
import {LimingUseGuide} from './LimingUseGuide';
import {LimePrescriptionCalculator} from './LimePrescriptionCalculator';
import {LIMING_PRODUCT_CHOICES} from '../config/limingProducts';
import {ALERT_CONFIG} from '../alerts/config';
import {subscribeGardenAlerts} from '../services/gardenAlertService';
import {useDisplayMode} from '../services/displayMode';
import {TreeLimingDetails} from './TreeLimingDetails';
import {effectiveTreeGarden} from '../services/treeCareContext';
import {subscribeManualPh} from '../services/manualPhStorage';
import {choosePrioritySolution} from '../services/solutionDecision';
import {readSoilSheet,SOIL_SHEET_EVENT} from '../services/soilSheetStorage';
import {SolutionIconBadge} from './SolutionIconBadge';
import {careTicks,setCareTick} from '../services/careTicks';
import {treeLevelReading} from '../services/treeCornerAggregate';

const periods:[SolutionPeriod,string][]=[['today','Hôm nay'],['week','Trong tuần'],['month','Theo dõi tháng']];
const number=(n:number|null)=>n===null?'—':n.toLocaleString('vi-VN',{maximumFractionDigits:2});
const reviewLabel=(review:string)=>review==='awaiting_review'?'Chờ đối chiếu':review==='full_text'?'Đã đọc toàn văn':review==='guidance'?'Hướng dẫn canh tác':'Đã đối chiếu tóm tắt';

const afterFloodSource=SOP_SOURCES.find(source=>source.id==='S7')!;
const offSeasonSource=SOP_SOURCES.find(source=>source.id==='S2')!;
const youngTreeSource=SOP_SOURCES.find(source=>source.id==='S1')!;
const dayMs=86_400_000;
const calendarDay=(time:number)=>new Date(time).toLocaleDateString('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'});
const dayStart=(time:number)=>Date.parse(calendarDay(time)+'T00:00:00+07:00');
const shortDate=(time:number)=>{const [,month,day]=calendarDay(time).split('-');return `${day}/${month}`;};

export function solutionFollowUp(now:number,measuredAt:number,maintain:boolean,acidic:boolean,appliedAt:number|null,reviewDays=35){
 const start=dayStart(now);
 const recentLime=acidic&&appliedAt!==null&&dayStart(appliedAt)<=start&&start-dayStart(appliedAt)<=reviewDays*dayMs;
 const base=maintain?dayStart(measuredAt):recentLime?dayStart(appliedAt!):start;
 const offsets=maintain?[30,30]:acidic?[30,reviewDays]:[30,30];
 const reference=base+offsets[1]*dayMs;
 return {start,reference,from:base+offsets[0]*dayMs,to:reference,dueAt:Math.max(start,reference)+9*3600000,
  overdue:reference<start,recentLime};
}
const drainageSteps=[
 'Khơi thông lối thoát nước hiện có dưới tán và dọn rác đang chặn dòng chảy.',
 'Nếu vừa qua đợt ngập, đợi nước rút rồi dọn bùn quanh gốc. Nếu đất đóng váng sau ngập, phá váng nhẹ 1–3 cm dưới tán, tránh làm đứt rễ.',
 'Kiểm tra lại vùng gốc sau mưa hoặc tưới. Nếu nước vẫn đọng hoặc cây suy nhanh, nhờ cán bộ kỹ thuật kiểm tra đường thoát nước và bộ rễ.',
];
const drainageTask:EvidenceTask={
 id:'confirmed-standing-water',title:'Thoát nước cho vùng gốc đang đọng',
 reason:'Bà con đã xác nhận nước đọng tại gốc. Ưu tiên cho nước thoát trước khi quyết định bón vật tư.',
 period:'today',sourceIds:[],steps:drainageSteps,
};


function EvidenceTaskCard({task,priority,guideId,limeProduct,checkKey,standingWater,hasTimeline}:{task:EvidenceTask;priority:boolean;guideId:string;limeProduct?:string;checkKey:string;standingWater:boolean;hasTimeline:boolean}){
 const sources=evidenceTaskSources(task);
 const steps=task.steps.filter((step,index)=>index!==0||step.replace(/[.!?]$/u,'').trim()!==task.title.replace(/[.!?]$/u,'').trim());
 const product=LIMING_PRODUCT_CHOICES.find(choice=>choice.value===limeProduct);
 const [checked,setChecked]=useState<string[]>(()=>{
  try {
   const saved:unknown=JSON.parse(localStorage.getItem(checkKey)||'[]');
   return Array.isArray(saved)?task.steps.filter(step=>saved.includes(step)):[];
  }catch{return [];}
 });
 const [unsaved,setUnsaved]=useState(false);
 const checkedCount=steps.filter(step=>checked.includes(step)).length;
 const toggle=(step:string,done:boolean)=>{
  const next=done?[...checked,step]:checked.filter(item=>item!==step);
  setChecked(next);
  try{localStorage.setItem(checkKey,JSON.stringify(next));setUnsaved(false);}
  catch{setUnsaved(true);}
 };
 return <article className={`space-y-3 rounded-2xl border bg-white p-4 ${priority?'border-emerald-400':'border-emerald-100'}`}>
  {priority&&<p className="text-xs font-bold text-emerald-800">Việc nên làm trước</p>}
  <details open={priority}>
  <summary className="min-h-11 cursor-pointer font-extrabold text-emerald-950">
   {task.title}<span aria-live="polite" className="ml-2 whitespace-nowrap text-xs font-semibold text-emerald-800">{checkedCount}/{steps.length} bước</span>
  </summary>
  <p className="mb-3 text-sm text-slate-700"><span className="font-bold">Vì sao cần làm? </span>{task.reason}</p>
  <h5 className="font-bold text-emerald-950">Cách làm từng bước</h5>
  <ol aria-label="Các bước xử lý" className="my-2 space-y-2 text-sm leading-relaxed">
   {steps.map((step,index)=><li key={step}><label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl bg-slate-50 p-3">
    <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-emerald-800" checked={checked.includes(step)} onChange={e=>toggle(step,e.target.checked)}/>
    <span><b>{index+1}.</b> {step}</span>
   </label></li>)}
  </ol>
  {unsaved&&<p role="status" className="text-xs text-amber-800">Máy chưa lưu được dấu tích.</p>}
  {task.id==='PROT-LIME-NEW-01'&&!standingWater&&!hasTimeline&&<LimePrescriptionCalculator/>}
  {task.outcome&&<p className="rounded-xl bg-emerald-50 p-3 text-sm"><b>Sau khi làm, kiểm tra gì?</b> {task.outcome}</p>}
  {task.followUp&&<section className="space-y-2 rounded-xl border border-emerald-200 p-3 text-sm" aria-label="Lịch kiểm tra theo quy trình">
   <b>Lịch kiểm tra</b><p>Tính từ: {task.followUp.triggerEvent}</p>
   <p>{task.followUp.earliestDays===null?'Chưa xác định ngày cố định':`${task.followUp.earliestDays}${task.followUp.latestDays===null?'':`–${task.followUp.latestDays}`} ngày`}</p>
   <p>Điều kiện: {task.followUp.requiredConditions.join(' · ')}</p>
   <p>Cần kiểm tra: {task.followUp.measurements.join(' · ')}</p>
   {task.followUp.delayConditions.length>0&&<p>Hoãn khi: {task.followUp.delayConditions.join(' · ')}</p>}
   <p>Tiếp tục: {task.followUp.decisionRules.continueWhen}</p><p>Điều chỉnh: {task.followUp.decisionRules.adjustWhen}</p>
  </section>}
  {task.references&&<details className="rounded-xl border border-emerald-100 p-3"><summary className="cursor-pointer font-bold">Cơ sở của quy trình này</summary>{task.references.map(source=><div key={source.url} className="mt-3 text-sm"><a className="font-semibold text-emerald-800 underline" href={source.url} target="_blank" rel="noreferrer">{source.title}</a><p>{source.scope}</p></div>)}</details>}
  {task.id==='acid-soil'&&standingWater&&<p className="text-sm font-semibold">Gốc đang đọng nước. Làm việc thoát nước trước, sau đó đo lại pH và xác nhận nhu cầu vôi.</p>}
  {task.id==='acid-soil'&&!standingWater&&<>
   {product&&<p className="text-sm"><b>{product.label} đã ghi.</b> {product.note} <a className="font-semibold text-emerald-800 underline" href={product.source.url} target="_blank" rel="noreferrer">{product.source.title}</a></p>}
   <p className="text-sm font-semibold">Chỉ thực hiện các bước bón dưới đây khi đã xác nhận cây cần bón và đã có loại, lượng vôi phù hợp.</p>
   <LimingUseGuide inline/>
   <p className="text-sm"><b>Kiểm tra sau khi làm</b> · Giữ lần đo trước bón làm mốc. Đo lại cùng góc và độ sâu theo lịch đã thống nhất với cán bộ kỹ thuật. Nếu pH vẫn thấp, đưa cả hai số đo và lượng đã bón để đánh giá lại.</p>
  </>}
  {task.id===drainageTask.id&&<p className="text-sm"><b>Dấu hiệu xử lý được</b> · Nước có đường thoát và vùng gốc hết đọng khi kiểm tra lại.</p>}
  {['acid-soil','lime-response','water-check','organic-review','stage-nutrition'].includes(task.id)&&
   <a className="inline-flex min-h-11 items-center text-sm font-semibold text-emerald-800 underline" href={`#${guideId}`} onClick={()=>{const guide=document.getElementById(guideId);if(guide instanceof HTMLDetailsElement){const book=guide.parentElement?.closest('details'); if(book)book.open=true;guide.open=true;}}}>Xem kích thước và thời điểm theo tình trạng vườn</a>}
  {task.id===drainageTask.id?<a className="block py-2 text-sm font-semibold text-emerald-800 underline" href={afterFloodSource.url} target="_blank" rel="noreferrer">Khuyến nông Quốc gia · Công việc 1, bước 1–6</a>:<details className="mt-2 border-t border-emerald-100 pt-2">
   <summary className="min-h-11 cursor-pointer py-2 text-sm font-bold text-slate-600">Tài liệu làm cơ sở</summary>
   <ul className="space-y-3">{sources.map(source=><li key={source.url} className="rounded-xl bg-emerald-50 p-3"><a className="flex min-h-11 items-center break-words py-2 text-sm font-semibold text-emerald-800 underline" href={source.url} target="_blank" rel="noreferrer">{source.title}</a><p className="text-sm text-slate-700"><span className="font-bold">Mục cần đọc: </span>{source.section}</p><p className="mt-1 text-xs text-slate-600">{reviewLabel(source.review)}</p></li>)}</ul>
  </details>}
  </details>
 </article>;
}

export function EvidenceSolutionsPanel({garden:sharedGarden,tree,reading:inputReading,records=[],now:fixedNow,preferredCorner,reportedStandingWater,onStandingWaterChange}:{garden:Garden;tree?:TreeLocation;reading?:DetailedMeasurement;records?:DetailedMeasurement[];now?:number;preferredCorner?:number;reportedStandingWater?:boolean;onStandingWaterChange?:(value:boolean)=>void}){
 const garden=effectiveTreeGarden(sharedGarden,tree);
 const [,refresh]=useState(0);
 useEffect(()=>{
  const update=()=>refresh(value=>value+1);
  const unsubscribe=subscribeGardenAlerts(update);
  const unsubscribeManualPh=subscribeManualPh(update);
  const unsubscribeJournal=fieldJournal.subscribe(update);
  window.addEventListener(SOIL_SHEET_EVENT,update);
  return ()=>{unsubscribe();unsubscribeManualPh();unsubscribeJournal();window.removeEventListener(SOIL_SHEET_EVENT,update);};
 },[]);
 const now=fixedNow??Date.now();
 const initial=inputReading?.gardenId===garden.id&&(!tree||inputReading.spotId===tree.id)?inputReading:undefined;
 const treeId=tree?.id??initial?.spotId;
 const treeReadings=initial?[...records.filter(r=>r.id!==initial.id),initial]:records;
 const points=treeId?evidenceReadingPoints(garden,treeId,treeReadings,now,undefined,tree?.name):[];
 const ranked=priorityEvidencePoints(points,now);
 const priorityPoint=ranked[0];
 const [pointSelection,setPointSelection]=useState<{gardenId:string;treeId:string;corner:number|null}>();
 const selected=pointSelection?.gardenId===garden.id&&pointSelection.treeId===treeId?points.find(point=>point.corner===pointSelection.corner):undefined;
 const point=selected??points.find(item=>item.corner===preferredCorner)??priorityPoint??points[0];
 const treeLevel=treeId?treeLevelReading(garden,treeId,treeReadings,now):null;
 // CRS là chỉ số cấp cây: Giải pháp chọn việc cho cả cây từ pH đại diện (trung vị các góc sau lọc). Chỉ khi chưa đủ góc mới dùng một lần đo.
 const reading=treeLevel?.reading??point?.reading??initial;
 const stage=tree?.stage&&tree.stage!=='unknown'?tree.stage:garden.careProfile?.stage;
 const scope=JSON.stringify([garden.id,tree?.id??reading?.spotId??null]);
 const [waterScope,setWaterScope]=useState('');
 const standingWater=reportedStandingWater??(waterScope===scope);
 let notes:FieldNote[]=[];
 try{notes=fieldJournal.listNotes(garden.id);}catch{/* Checklist still works without the journal. */}
 const solution=choosePrioritySolution({garden,tree,reading,history:treeReadings,notes,stage,standingWater,now,soilSheet:treeId?readSoilSheet(garden.id,treeId):null});
 const [notice,setNotice]=useState('');
 useEffect(()=>{setNotice('');},[garden.id,treeId,reading?.id]);
 const holdSoil=solution.careKind==='drainage'||solution.case==='salinity';
 const stepScope=solution.limeChecklistKey??(solution.case==='lime-plan'&&reading
  ?`lime-plan:${reading.corner??0}:${reading.id}`:`${solution.case}:${reading?.corner??0}`);
 const stepKey=(i:number)=>`${stepScope}:${solution.steps[i].id??i}`;
 const stepTicks=treeId?careTicks(garden.id,treeId,'solution-step'):new Map();
 const checked=solution.steps.map((_,i)=>i).filter(i=>stepTicks.has(stepKey(i)));
 const toggle=(i:number,on:boolean)=>{if(!treeId)return;const step=solution.steps[i];
  const lime=on&&solution.case==='lime-plan'&&i===1&&reading&&!reading.synthetic&&!reading.simulated?reading.id:undefined;
  try{setCareTick({gardenId:garden.id,treeId,source:'solution-step',id:stepKey(i),label:step.what,limeReadingId:lime},on,tree?.name??reading?.locationName);
   setNotice(lime?'Đã ghi rải vôi. Lịch hữu cơ ở Việc cần làm.':on&&solution.case==='finish-lime'&&i===2?'Đã xong bước chăm đất sau rải vôi.':'');
  }catch(e){setNotice((e as Error).message);}};
 const treeName=tree?.name||reading?.locationName||'Chưa chọn cây';
 const tint=solution.careKind==='drainage'?'border-sky-400 bg-sky-50':solution.case==='maintain'?'border-emerald-300 bg-emerald-50':solution.case==='high-ph'?'border-amber-300 bg-amber-50':'border-orange-300 bg-orange-50';
 const cropSupported=/sầu\s*riêng|sau\s*rieng|durian/i.test(garden.crop||'');
 const basis=holdSoil?solution.why:solution.summary??solution.why;
 const observedAt=treeLevel?.summary.sessionAt??reading?.timestamp;
 const observedDate=observedAt&&Number.isFinite(observedAt)?new Date(observedAt).toLocaleDateString('en-GB',{day:'2-digit',month:'2-digit',timeZone:'Asia/Ho_Chi_Minh'}):null;
 const scopeLabel=treeLevel?.summary.used===1?`Dựa trên góc ${treeLevel.summary.worstCorner}`:reading?.corner?`Góc ${reading.corner}`:treeLevel?'Cả cây':null;
 const goal=solution.crsGoal;
 const goalText=goal?.status==='reduce'?`dưới ${goal.nextStep?.crs??goal.target} trước, ${goal.nextStep?'sau đó về dưới 25':'rồi duy trì'}`
  :goal?.status==='keep'?'duy trì dưới 25':null;
 return <section className="min-w-0 space-y-2 break-words" aria-label="Giải pháp có nguồn" data-evidence-version={EVIDENCE_VERSION} data-solution-case={solution.case}>
  {!cropSupported?<p className="rounded-xl bg-slate-50 p-3 text-sm">Bộ giải pháp này dành cho sầu riêng.</p>:
  <article className={`space-y-2 rounded-2xl border p-2.5 ${tint}`} aria-label="Việc ưu tiên">
   <div className="flex items-center gap-2">
    <SolutionIconBadge icon={solution.icon}/>
    <div className="min-w-0 flex-1">
     <h4 className="font-extrabold leading-tight">{solution.title}</h4>
     <p className="text-xs text-slate-700">{treeName}{scopeLabel?` · ${scopeLabel}`:''}{stage&&stage!=='unknown'?` · ${ALERT_CONFIG.stages[stage]}`:''}{reading?.synthetic||reading?.simulated?' · Dữ liệu minh họa':''}</p>
    </div>
   </div>
   {reading&&<p className="flex flex-wrap items-baseline justify-between gap-x-2 px-1 text-xs font-semibold" aria-label={treeLevel&&treeLevel.summary.used>1?'CRS cả cây':undefined} data-tree-level={treeLevel?true:undefined}>
    <span>pH {number(Number.isFinite(reading.ph)?reading.ph:null)}{treeLevel?` · ${treeLevel.summary.used} góc`:''} · {goal?.status==='outside'?'CRS ngoài miền hiệu chỉnh':solution.crsText}{observedDate?` · ${observedDate}`:''}</span>
    {solution.steps.length>0&&<span className="text-emerald-800">Đã làm {checked.length}/{solution.steps.length}</span>}
   </p>}
   {reading&&<div className="space-y-1 px-1 text-xs leading-snug" data-tree-plan-basis>
    <p role={holdSoil?'status':undefined}><b>Căn cứ chọn việc</b> · {basis}</p>
    {goalText&&<p><b>Mốc CRS theo mô hình</b> · {goalText}{solution.crsBand.deferred?<span className="block">{solution.crsBand.deferred}</span>:null}</p>}
   </div>}
   {!treeLevel&&points.length>1&&<div className="flex gap-2" role="group" aria-label="Chọn góc">
   {[1,2,3,4].map(corner=>{const item=points.find(p=>p.corner===corner);
    return <button type="button" key={corner} disabled={!item} aria-pressed={!!item&&point===item} onClick={()=>treeId&&setPointSelection({gardenId:garden.id,treeId,corner})}
     className="min-h-12 flex-1 rounded-xl border bg-white px-1 py-1 text-center text-xs aria-pressed:border-emerald-800 aria-pressed:bg-emerald-100 disabled:text-slate-400">
     <b className="block">Góc {corner}</b>{item?`pH ${number(Number.isFinite(item.reading.ph)?item.reading.ph:null)}`:'–'}</button>;})}
  </div>}
   {solution.steps.length>0?<ol className="space-y-1" aria-label="Các bước">{solution.steps.map((step,i)=><li
    key={stepKey(i)} data-solution-step className={`grid grid-cols-[minmax(0,1fr)_44px] items-start rounded-xl bg-white py-1.5 pl-2.5 ${i===0?'border-l-2 border-emerald-700':''}`}>
    <div className="min-w-0 text-sm leading-snug">
     <h5 className="font-extrabold">{i+1}. {step.what}</h5>
     <p>{step.how}</p>
    </div>
    <label className="grid min-h-11 min-w-11 cursor-pointer place-items-center">
      <input type="checkbox" aria-label={`Đã xong bước ${i+1}`} className="size-5 accent-emerald-800" checked={checked.includes(i)}
        disabled={!treeId||(i===2&&(solution.case==='lime-plan-pending'||solution.case==='lime-plan'&&!checked.includes(1)))} onChange={e=>toggle(i,e.target.checked)}/>
    </label>
   </li>)}</ol>:<p className="px-1 text-sm">{solution.next}</p>}
   {notice&&<p role="status" className="text-sm font-semibold">{notice}</p>}
   {solution.logged&&<p className="px-1 text-xs text-slate-700"><b>Đã ghi:</b> {solution.logged.label}</p>}
   {(tree||reading)&&<label className="flex min-h-11 cursor-pointer items-center gap-2 px-1 text-xs"><input type="checkbox" className="size-4 shrink-0 accent-sky-800" checked={standingWater} onChange={e=>onStandingWaterChange?onStandingWaterChange(e.target.checked):setWaterScope(e.target.checked?scope:'')}/> Gốc cây đang đọng nước</label>}
   {treeId&&(solution.case==='lime-plan'||solution.case==='lime-plan-pending')&&<div key={scope}><LimePrescriptionCalculator gardenId={garden.id} treeId={treeId} canopyWidth={tree?.estimatedProfileFields?.includes('canopyWidth')?undefined:tree?.canopyWidth}/></div>}
   {solution.steps.length>0&&<details className="cdg-disclosure" aria-label="Căn cứ">
    <summary>Chi tiết và nguồn tham khảo</summary>
    {solution.why!==basis&&<p className="text-sm">{solution.why}</p>}
    <ol className="space-y-1 text-sm">{solution.steps.map((step,i)=><li key={stepKey(i)}><b>{i+1}. {step.where}.</b> Xong khi: {step.doneWhen}</li>)}</ol>
    {solution.pending&&<p className="text-sm" data-solution-pending>{solution.pending}</p>}
    {solution.case!=='lime-plan-pending'&&<p className="text-sm"><b>Việc tiếp theo:</b> {solution.next}</p>}
    <ul className="space-y-2 text-sm">{solution.sources.map(source=><li key={source.url}><a className="font-semibold text-emerald-800 underline" href={source.url} target="_blank" rel="noreferrer">{source.title}</a><p className="text-xs text-slate-700">{source.scope}</p></li>)}</ul>
   </details>}
  </article>}
 </section>;
}
