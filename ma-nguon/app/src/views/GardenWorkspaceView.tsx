import {GardenFieldSourcePanel} from '../components/GardenFieldSourcePanel';
import {WorkspaceQuickSetup} from '../components/WorkspaceQuickSetup';
import {CurrentCRSTimeline} from '../components/CurrentCRSTimeline';
import {TreeMetricCharts} from '../components/TreeMetricCharts';
import {gardenSoilLabel} from '../config/soilParams';
import {normalizeLimingHistory,evaluateGardenLimeCrsPersistence} from '../services/gardenLiming';
import {listManualPhForGarden,manualPhToMeasurement,subscribeManualPh} from '../services/manualPhStorage';
import {PhiYenRawReadings} from '../components/PhiYenRawReadings';
import {GardenOverviewPanel} from '../components/GardenOverviewPanel';
import {gardenCrsOverview,gardenOverviewRecords} from '../services/gardenOverview';
import {TreeCRSAssistant} from '../components/TreeCRSAssistant';
import {TreeCareAssistant} from '../components/TreeCareAssistant';
import {TreeCrsCornerCard} from '../components/TreeCrsCornerCard';
import {GardenCrsMap} from '../components/GardenCrsMap';
import React,{lazy,Suspense,useEffect,useLayoutEffect,useRef,useState} from 'react';
import type {Garden} from '../types';
import {roomStorageService,type DetailedMeasurement} from '../services/roomStorageService';
import {scopedTreeMeasurements} from '../services/gardenLayout';
const EvidenceSolutionsPanel=lazy(()=>import('../components/EvidenceSolutionsPanel').then(m=>({default:m.EvidenceSolutionsPanel})));
const TreeCRSPanel=lazy(()=>import('../components/TreeCRSPanel').then(m=>({default:m.TreeCRSPanel})));
import {GardenCareMap} from '../components/GardenCareMap';
import {CareSolutionsTab} from '../components/CareSolutionsTab';
import {gardenTreeCrs} from '../services/treeCornerAggregate';
import {moduleChatAccount} from '../services/moduleChatHistory';
const TreeCarePanel=lazy(()=>import('../components/TreeCarePanel').then(m=>({default:m.TreeCarePanel})));
export const GardenWorkspaceView:React.FC<{garden:Garden;gardenHistoryReadings?:DetailedMeasurement[];mode:'crs'|'care';onBack:()=>void;onOpenGarden:()=>void;onMeasure:(treeId:string)=>void;initialTreeId?:string;initialTab?:'result'|'solutions'|'charts';assistantOpen?:boolean;onUpdateGarden?:(garden:Garden)=>void;onAssistantChange?:(open:boolean)=>void}> = ({garden,gardenHistoryReadings=[],mode,onBack,onOpenGarden,onMeasure,initialTreeId,initialTab,assistantOpen=false,onAssistantChange,onUpdateGarden})=>{
 const [treeId,setTreeId]=useState(initialTreeId||'');
 const [tab,setTab]=useState<'result'|'solutions'|'charts'>(initialTab??'result');
 const [quickSetup,setQuickSetup]=useState(false);
 const [waterByTree,setWaterByTree]=useState<Record<string,boolean>>({});
 const waterKey=(id:string)=>`cdguard:checklist-water:${JSON.stringify([moduleChatAccount(),garden.id,id])}`;
 const treeWater=(id:string)=>{
  const key=waterKey(id);
  if(key in waterByTree)return waterByTree[key];
  try{return sessionStorage.getItem(key)==='1';}catch{return false;}
 };
 const setTreeWater=(id:string,value:boolean)=>{
  const key=waterKey(id);
  try{if(value)sessionStorage.setItem(key,'1');else sessionStorage.removeItem(key);}catch{/* This workspace can still hold the selection. */}
  setWaterByTree(previous=>({...previous,[key]:value}));
 };
 const workspace=useRef<HTMLElement>(null);
 const compactSolutions=tab==='solutions'&&!assistantOpen;
 useLayoutEffect(()=>{
  if(compactSolutions) workspace.current?.closest('main')?.scrollTo({top:0});
 },[compactSolutions,garden.id,treeId]);
 const [focusReading,setFocusReading]=useState<DetailedMeasurement>();
 const openSolutions=(reading?:DetailedMeasurement)=>{
  if(!treeId&&reading)setFocusReading(reading);
  setTab('solutions');
 };
 const [preferredCorner,setPreferredCorner]=useState<number>();
 const selectTree=(id:string)=>{setTreeId(id);setPreferredCorner(undefined);setFocusReading(undefined);};
 const lime=normalizeLimingHistory(garden.limingHistory);
 const limeBranch=evaluateGardenLimeCrsPersistence(lime);
 const limeLabel=lime.status==='applied'
  ? [lime.amountPerTreeKg!=null?`${lime.amountPerTreeKg.toLocaleString('vi-VN')} kg/gốc`:lime.product||'Đã bón vôi',
     lime.ringInnerM!=null&&lime.ringOuterM!=null?`${lime.ringInnerM.toLocaleString('vi-VN')}–${lime.ringOuterM.toLocaleString('vi-VN')} m`:'',
     lime.soilTilled===true&&lime.mixDepthM!=null?`xới ${Math.round(lime.mixDepthM*100)} cm`:'',
     limeBranch.stillPersists?'trong kỳ theo dõi':''].filter(Boolean).join(' · ')
  :lime.status==='never'?'Chưa bón vôi':'Chưa ghi lịch sử vôi';
 const [,refresh]=useState(0);
 useEffect(()=>{setTreeId(initialTreeId||'');},[garden.id,initialTreeId]);
 useEffect(()=>{
  const reload=()=>refresh(n=>n+1);
  const unsubscribe=roomStorageService.subscribeTreeLocations(reload);
  const unsubscribePh=subscribeManualPh(reload);
  window.addEventListener('cdguard:measurements-changed',reload);
  window.addEventListener('focus',reload);
  return()=>{unsubscribe();unsubscribePh();window.removeEventListener('cdguard:measurements-changed',reload);window.removeEventListener('focus',reload);};
 },[garden.id]);
 const trees=roomStorageService.getTreeLocations(garden.id),tree=trees.find(t=>t.id===treeId);
 const stored=roomStorageService.getMeasurements(garden.id),storedIds=new Set(stored.map(row=>row.id));
 const labels=new Map(trees.map(t=>[t.id,t.name]));
 const allRecords=[...stored,...listManualPhForGarden(garden.id).filter(row=>!storedIds.has(row.id)).map(row=>manualPhToMeasurement(row,labels.get(row.treeId)))];
 const overviewRecords=gardenOverviewRecords(allRecords,garden.id,trees.map(t=>t.id));
 const summary=!tree?gardenCrsOverview(garden,trees,overviewRecords):undefined;
 const ranked=summary?.ranked??[];
 const focused=ranked.find(item=>item.tree.id===focusReading?.spotId);
 const focusTree=trees.find(item=>item.id===focusReading?.spotId);
 const priority=focused??ranked[0];
 const treeCrsList=!tree&&tab==='solutions'&&mode==='crs'?gardenTreeCrs(garden,trees,allRecords):[];
 const solutionTree=tree??focusTree??treeCrsList[0]?.tree??priority?.tree??trees[0];
 const solutionRecords=tab==='solutions'&&solutionTree?scopedTreeMeasurements(allRecords,garden.id,solutionTree.id):[];
 const selectedSolutionReading=solutionTree?.id===focusTree?.id?focusReading:priority?.reading;
 const solutionCorner=tree?preferredCorner:selectedSolutionReading?.corner;
 const totalRecords=new Set([...roomStorageService.getRawMeasurements(garden.id).filter(r=>labels.has(r.spotId)&&!r.simulated&&!/^demo[-_]/i.test(r.id)&&!/mô phỏng/i.test(r.notes||'')).map(r=>r.id),...overviewRecords.map(r=>r.id)]).size;
 const knownIds=new Set(overviewRecords.map(reading=>reading.id));
 const careOverviewRecords=[...overviewRecords,...gardenHistoryReadings.filter(reading=>reading.gardenId===garden.id&&!knownIds.has(reading.id))];
 const records=tree?scopedTreeMeasurements(allRecords,garden.id,tree.id):[];
 const missingTree=!!treeId&&!tree;
 const scopeSelector=<label className="cdg-workspace-tree chat-scope"><span>Phạm vi</span><select aria-controls={mode==='care'&&tree?'tree-step-guidance':undefined} aria-label="Phạm vi trợ lý và quản lý" value={tree?.id||''} onChange={e=>selectTree(e.target.value)}><option value="">Toàn vườn</option>{trees.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>;
 return <section ref={workspace} data-compact-solutions={compactSolutions||undefined} data-management-expanded={mode} className={`cdg-workspace ${assistantOpen?'is-chat':''}`} data-page={mode==='crs'?'crs-management':'care-management'}>
  <header className="cdg-workspace-heading chat-scope"><button type="button" onClick={onBack} aria-label="Về trang chủ" className="cdg-compact-back">←</button><h1 className={mode==='crs'?'cdg-crs-workspace-title':undefined} aria-label={mode==='crs'?'Quản lý CRS':'Quản lý chăm sóc vườn'}>{mode==='crs'?'CRS (Dự đoán độ linh động Cadimi)':'Chăm sóc'}</h1>{(mode==='crs'||!tree||assistantOpen)&&<nav className="cdg-workspace-nav" aria-label="Chức năng của phần quản lý"><button className={!assistantOpen?'is-active':''} aria-pressed={!assistantOpen} onClick={()=>onAssistantChange?.(false)}>Tổng quan</button><button className={assistantOpen?'is-active':''} aria-label={mode==='crs'?'Trợ lý CRS':'Trợ lý chăm sóc'} aria-pressed={assistantOpen} onClick={()=>onAssistantChange?.(true)}>Trợ lý</button></nav>}</header>
  {!compactSolutions&&scopeSelector}
  {missingTree?<p role="alert" className="rounded-2xl bg-amber-50 p-3">Cây đã chọn không còn trong vườn. Chọn lại phạm vi trước khi tiếp tục.</p>:<>
  <div className="cdg-workspace-chat" hidden={!assistantOpen}>{mode==='crs'?<TreeCRSAssistant key={tree?.id||'garden'} garden={garden} tree={tree} standingWater={tree?treeWater(tree.id):undefined} onApplyStandingWater={tree?value=>{setTreeWater(tree.id,value);setTab('solutions');onAssistantChange?.(false);}:undefined}/>:<TreeCareAssistant key={tree?.id||'garden'} garden={garden} tree={tree}/>}</div>
  <div hidden={assistantOpen}>
   <div className={compactSolutions?"cdg-solutions-toolbar":undefined}>{compactSolutions&&scopeSelector}<nav aria-label="Các phần quản lý" className={`cdg-section-tabs ${compactSolutions?'':'mb-2'}`}>{([['result','Kết quả'],['solutions','Giải pháp'],['charts','Đồ thị']] as const).map(([id,label])=><button key={id} type="button" aria-pressed={tab===id} aria-controls={id==='solutions'?'tree-step-guidance':undefined} onClick={()=>setTab(id)} className="cdg-secondary-button flex-1">{label}</button>)}</nav></div>

   {tab==='solutions'&&mode==='care'?<CareSolutionsTab garden={garden} trees={trees} records={allRecords} tree={tree}/>
   :tab==='solutions'?<section id="tree-step-guidance" className="space-y-2" aria-label="Giải pháp hạ CRS">
    {solutionTree?<Suspense fallback={<p role="status">Đang mở hướng dẫn…</p>}><EvidenceSolutionsPanel key={`${solutionTree.id}:${solutionCorner??'auto'}`} garden={garden} tree={solutionTree} reading={selectedSolutionReading?.spotId===solutionTree.id?selectedSolutionReading:solutionRecords[0]} records={solutionRecords} preferredCorner={solutionCorner} reportedStandingWater={treeWater(solutionTree.id)} onStandingWaterChange={value=>setTreeWater(solutionTree.id,value)}/></Suspense>
     :<div className="rounded-xl border p-3"><p>Vườn chưa có cây để lập phác đồ.</p><button type="button" className="cdg-secondary-button mt-2" onClick={onOpenGarden}>Thêm cây vào vườn</button></div>}
   </section>
   :tab==='charts'?mode==='crs'?<CurrentCRSTimeline garden={garden} records={tree?records:overviewRecords}/>
    :<TreeMetricCharts records={tree?records:careOverviewRecords} includeNutrients scopeLabel={tree?.name||'toàn vườn'}/>
   :tree?mode==='crs'?<><TreeCrsCornerCard garden={garden} tree={tree} records={records} onMeasure={()=>onMeasure(tree.id)}/><details className="cdg-crs-details my-3 rounded-2xl border bg-white p-3"><summary className="min-h-11 cursor-pointer font-bold">Chi tiết CRS từng lần đo</summary><Suspense fallback={<p role="status">Đang mở kết quả…</p>}><TreeCRSPanel key={tree.id} garden={garden} tree={tree} records={records} resultOnly onSolutions={openSolutions}/></Suspense></details></>
    :<Suspense fallback={<p role="status">Đang mở kết quả…</p>}><TreeCarePanel key={tree.id} garden={garden} tree={tree} records={records} showAssistant={false} onAssistant={()=>onAssistantChange?.(true)}/></Suspense>
   :trees.length||careOverviewRecords.length?<>{mode==='crs'?<GardenCrsMap garden={garden} trees={trees} records={allRecords} onSelect={selectTree}/>:<GardenCareMap garden={garden} trees={trees} records={allRecords} onSelect={selectTree}/>}<GardenOverviewPanel garden={garden} mode={mode} showTimeline={false} onSolutions={openSolutions} hasSoilEditor={!!onUpdateGarden} records={mode==='care'?careOverviewRecords:overviewRecords} totalRecords={totalRecords} crsSummary={summary} onSelectReading={setFocusReading} selectedReadingId={focusReading?.id}/></>
   :<div className="space-y-3 rounded-2xl border p-4"><p>Vườn chưa có cây.</p><button type="button" className="cdg-primary-button" onClick={onOpenGarden}>Thêm cây vào vườn →</button></div>}

   {onUpdateGarden&&tab!=='solutions'&&<section className="my-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-white p-2 text-xs" aria-label="Sa cấu và vôi của vườn"><p className="min-w-0 flex-1 truncate" title={`Đất: ${gardenSoilLabel(garden)} · Vôi: ${limeLabel}`}>Đất: {gardenSoilLabel(garden)} · Vôi: {limeLabel}</p><button type="button" className="cdg-secondary-button shrink-0" aria-label="Nhập / cập nhật nhanh thông số" onClick={()=>setQuickSetup(true)}>Sửa nhanh</button></section>}
   {tab==='result'&&(tree?mode==='crs'&&<PhiYenRawReadings gardenId={garden.id} treeId={tree.id}/>:!overviewRecords.length&&<GardenFieldSourcePanel gardenId={garden.id}/>)}
   {quickSetup&&onUpdateGarden&&<WorkspaceQuickSetup garden={garden} trees={trees} initialTreeId={treeId} onClose={()=>setQuickSetup(false)} onSaved={(next,id,corner)=>{
    onUpdateGarden(next);setQuickSetup(false);
    if(id){setTreeId(id);setPreferredCorner(corner);setTab('solutions');}
   }}/>}
  </div>
  </>}
 </section>;
}
