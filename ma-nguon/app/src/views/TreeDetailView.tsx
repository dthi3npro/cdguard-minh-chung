import {PhiYenRawReadings} from '../components/PhiYenRawReadings';
import {TuanTuongTreeHistory} from '../components/TuanTuongTreeHistory';
import {tuanTuongTreeSummary} from '../services/tuanTuongTrees';
import {HomeManagementCards} from '../components/HomeManagementCards';
import React,{lazy,Suspense,useEffect,useState} from 'react';
import {workspaceFromUrl,workspaceUrl,type TreeWorkspace} from '../services/treeWorkspace';
import type {Garden} from '../types';
import type {TreeLocation,DetailedMeasurement} from '../services/roomStorageService';
import {evaluateReadingQuality,readingQualityWarning} from '../utils/crsCalculator';
import {scopedTreeMeasurements} from '../services/gardenLayout';
import {TreeLimingDetails} from '../components/TreeLimingDetails';
import {effectiveTreeGarden} from '../services/treeCareContext';
import {GardenSoilProfile} from '../components/GardenSoilProfile';
import {ManualPhInput} from '../components/ManualPhInput';
import {listManualPhForTree,manualPhToMeasurement} from '../services/manualPhStorage';
import type {CornerIndex} from '../types';
const TreeCRSPanel=lazy(()=>import('../components/TreeCRSPanel').then(m=>({default:m.TreeCRSPanel})));
const TreeCarePanel=lazy(()=>import('../components/TreeCarePanel').then(m=>({default:m.TreeCarePanel})));
const EvidenceSolutionsPanel=lazy(()=>import('../components/EvidenceSolutionsPanel').then(m=>({default:m.EvidenceSolutionsPanel})));
export function TreeDetailView({garden,tree,measurements:inputMeasurements,onEdit,onMeasure,onBack,onUpdateGarden,journal,preview}:{preview?:{reading:DetailedMeasurement;crs:number|null;solutions:React.ReactNode;care:React.ReactNode;crsPanel:React.ReactNode};garden:Garden;tree:TreeLocation;measurements:DetailedMeasurement[];onEdit:()=>void;onMeasure:()=>void;onBack?:()=>void;onUpdateGarden?:(garden:Garden)=>void;journal?:React.ReactNode}){
 const treeGarden=effectiveTreeGarden(garden,tree);
 const measurements=scopedTreeMeasurements(inputMeasurements,garden.id,tree.id);
 const existing=new Set(measurements.map(row=>row.id));
 if(!preview)measurements.push(...listManualPhForTree(garden.id,tree.id).filter(row=>!existing.has(row.id)).map(row=>manualPhToMeasurement(row,tree.name)));
 const [manual,setManual]=useState<{mode:'paper'|'meter';corner:CornerIndex}>({mode:'paper',corner:1});
 const [showManual,setShowManual]=useState(false);
 const [savedCorner,setSavedCorner]=useState<CornerIndex>();
 const readPage=()=>{try{return workspaceFromUrl(new URL(window.location.href),garden.id,tree.id);}catch{return 'summary' as const;}};
 const [page,setPage]=useState<TreeWorkspace>(readPage);
 const navigate=(next:TreeWorkspace)=>{setPage(next);try{window.history.pushState({cdguardTreePage:next},'',workspaceUrl(new URL(window.location.href),garden.id,tree.id,next));}catch{};};
 useEffect(()=>{const pop=()=>setPage(readPage());window.addEventListener('popstate',pop);return()=>window.removeEventListener('popstate',pop);},[garden.id,tree.id]);
 useEffect(()=>{document.querySelector('[data-tree-page]')?.closest('main')?.scrollTo({top:0});},[page]);
 const latest=preview?.reading??[...measurements].sort((a,b)=>b.timestamp-a.timestamp)[0],zone=garden.zones?.find(z=>z.id===tree.zoneId);
 if(page==='solutions') return <section data-tree-page="solutions" className="space-y-4 bg-white p-3" aria-label="Hướng dẫn chăm sóc cây"><header className="space-y-2"><button type="button" onClick={()=>navigate('summary')} className="cdg-secondary-button">← Về cây {tree.name}</button><h1 className="text-2xl font-extrabold">Hướng dẫn chăm sóc cây</h1><p>{garden.name} · {tree.name}</p>{savedCorner&&<p role="status">Đã lưu pH góc {savedCorner} trên máy.</p>}</header><Suspense fallback={<p role="status">Đang mở hướng dẫn…</p>}>{preview?preview.solutions:<EvidenceSolutionsPanel key={`${garden.id}-${tree.id}`} garden={garden} tree={tree} reading={latest} records={measurements} preferredCorner={savedCorner}/>}</Suspense></section>;
 if(page!=='summary') return <section data-management-expanded={page} data-tree-page={page} className="cdg-tree-management min-h-full space-y-3 bg-white p-3" aria-label={page==='crs'?'Trang quản lý CRS':'Trang quản lý vườn'}><header className="cdg-tree-management-heading"><button type="button" onClick={()=>navigate('summary')} className="cdg-secondary-button">← Về cây {tree.name}</button><p className="text-sm text-slate-500">{garden.name} · {tree.name}</p><h1 className="text-3xl font-extrabold">{page==='crs'?'CRS (Dự đoán độ linh động Cadimi)':'Quản lý chăm sóc cây'}</h1></header><Suspense fallback={<p>Đang mở trang…</p>}>{preview?(page==='crs'?preview.crsPanel:preview.care):page==='crs'?<TreeCRSPanel key={`${garden.id}-${tree.id}`} garden={garden} tree={tree} records={measurements}/>:<TreeCarePanel key={`${garden.id}-${tree.id}`} garden={garden} tree={tree} records={measurements}/>}</Suspense></section>;
 return <section data-tree-page="summary" className="cdg-tree-summary"><header><div className="cdg-tree-title-row">{onBack&&<button type="button" onClick={onBack} aria-label="Về sơ đồ vườn" className="cdg-compact-back">←</button>}<h2>{/^cây\s/i.test(tree.name)?tree.name:`Cây ${tree.name}`}</h2><button disabled={!!preview} onClick={onEdit} className="cdg-secondary-button">Sửa hồ sơ</button></div><p className="text-xs text-slate-600">{zone?.name||'Vườn'} · {tree.row&&tree.col?`H${tree.row}C${tree.col}`:'Chưa xếp ô'} · {tree.variety||'Chưa nhập giống'}</p><div className="cdg-tree-stats">{[['Chiều cao',tree.height,'height'],['Đường kính tán',tree.canopyWidth,'canopyWidth']].map(([label,value,field])=><p key={String(label)}><b>{label}</b><span>{value===undefined?'Chưa nhập':`${value} m${tree.estimatedProfileFields?.includes(field as 'height'|'canopyWidth')?' (ước tính)':''}`}</span></p>)}</div></header>
 {latest&&!latest.researchSource&&evaluateReadingQuality(latest).isSuspectReading&&<details className="cdg-tree-quality"><summary>Mẫu cần kiểm tra · xem lý do</summary><p>{readingQualityWarning(latest)}</p></details>}
 {!preview&&<TreeLimingDetails garden={garden} tree={tree} records={measurements} reading={latest}/>}
 <button disabled={!!preview} data-guide="tree-measure" onClick={onMeasure} className="inline-flex min-h-11 items-center rounded-xl bg-emerald-900 px-5 py-2 font-bold text-white">Đo ngay →</button>
 {!preview&&!garden.researchDataset&&<section className="mt-3 space-y-2 rounded-2xl border border-emerald-200 bg-white p-3" aria-label="Ba bước nhập số liệu">
  <button type="button" aria-expanded={showManual} onClick={()=>setShowManual(!showManual)} className="cdg-primary-button min-h-12 w-full">Nhập nhanh độ pH vừa đo (Giấy pH / Máy đo)</button>
  {showManual&&<div className="space-y-2">
   <div className="grid grid-cols-2 gap-2">
    <label>Góc đo<select className="block min-h-12 w-full rounded-lg border p-2" value={manual.corner} onChange={e=>setManual({...manual,corner:Number(e.target.value) as CornerIndex})}>{[1,2,3,4].map(n=><option key={n} value={n}>Góc {n}</option>)}</select></label>
    <label>Cách đo<select className="block min-h-12 w-full rounded-lg border p-2" value={manual.mode} onChange={e=>setManual({...manual,mode:e.target.value as 'paper'|'meter'})}><option value="paper">Giấy thử pH</option><option value="meter">Máy đo pH</option></select></label>
   </div>
   <React.Fragment key={`${manual.corner}:${manual.mode}`}><ManualPhInput garden={treeGarden} treeId={tree.id} corner={manual.corner} mode={manual.mode} saveLabel="Lưu số đo" onSaved={row=>{setSavedCorner(row.corner);navigate('solutions');}}/></React.Fragment>
  </div>}
  <details className="cdg-disclosure"><summary>Đất, vôi &amp; kích thước cây</summary>
  {onUpdateGarden&&<GardenSoilProfile garden={garden} onSaved={onUpdateGarden} step/>}
  <button type="button" onClick={onEdit} className="cdg-secondary-button min-h-12 w-full justify-start">{tree.height&&tree.canopyWidth&&tree.stage&&tree.stage!=='unknown'?'✓ ':''}2. Kích thước và giai đoạn cây</button>
  </details>
 </section>}
 <button type="button" data-guide="tree-solutions" onClick={()=>navigate('solutions')} className="mt-3 flex min-h-14 w-full items-center justify-between rounded-xl border border-emerald-700 bg-emerald-50 px-4 py-3 text-left font-extrabold text-emerald-950"><span>Hướng dẫn chăm sóc cây này<span className="mt-1 block text-sm font-normal">Các bước cần làm và tài liệu làm cơ sở</span></span><span aria-hidden="true">→</span></button>
 <HomeManagementCards simulation={preview?{crs:preview.crs,label:'Dữ liệu giả lập · góc 1'}:undefined} compact crop={garden.crop} garden={treeGarden} reading={latest} records={measurements} sourceHistory={tuanTuongTreeSummary(garden.id,tree.id)} onCRS={()=>navigate('crs')} onCare={()=>navigate('care')}/>
 <TuanTuongTreeHistory gardenId={garden.id} treeId={tree.id}/><PhiYenRawReadings gardenId={garden.id} treeId={tree.id}/>{journal}</section>;
}
