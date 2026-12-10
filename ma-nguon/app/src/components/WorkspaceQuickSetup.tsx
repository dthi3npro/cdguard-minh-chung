import React,{useEffect,useRef,useState} from 'react';
import type {CornerIndex,Garden} from '../types';
import type {CareStage} from '../alerts/types';
import {ALERT_CONFIG} from '../alerts/config';
import {normalizeSoilTexture,soilTextureLabel} from '../config/soilParams';
import {saveGardenSoilProfile} from '../services/gardenSoilProfile';
import {limingDaysElapsed} from '../services/gardenLiming';
import {manualPhId,manualPhKey,meterPhMethod,notifyManualPhChanged,readManualPh} from '../services/manualPhStorage';
import {moduleChatAccount} from '../services/moduleChatHistory';
import {roomStorageService,type TreeLocation} from '../services/roomStorageService';
import {validateTreeExtension} from '../services/treeCareContext';
import {preparePhIndex} from '../services/phIndex';
import {GardenLimingField} from './GardenLimingField';
import {SoilTextureSelect} from './SoilTextureField';

const field='mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white p-2';

export function WorkspaceQuickSetup({garden,trees,initialTreeId,onClose,onSaved}:{garden:Garden;trees:TreeLocation[];initialTreeId?:string;onClose:()=>void;onSaved:(garden:Garden,treeId?:string,corner?:CornerIndex)=>void}){
 const dialog=useRef<HTMLDialogElement>(null);
 const [texture,setTexture]=useState(garden.soilTexture),[lime,setLime]=useState(garden.limingHistory);
 const [treeId,setTreeId]=useState(initialTreeId||''),[error,setError]=useState('');
 const [height,setHeight]=useState(''),[canopy,setCanopy]=useState(''),[stage,setStage]=useState<CareStage>('unknown');
 const [corner,setCorner]=useState<CornerIndex>(1),[ph,setPh]=useState(''),[sample,setSample]=useState(false);
 const tree=trees.find(t=>t.id===treeId);
 const fixedTexture=garden.id!=='demo-vuon-c'&&normalizeSoilTexture(garden.soilTexture)!=='unknown';
 useEffect(()=>{const previous=document.activeElement as HTMLElement|null;dialog.current?.showModal?.();return()=>previous?.focus();},[]);
 useEffect(()=>{
  setHeight(tree?.height==null?'':String(tree.height));setCanopy(tree?.canopyWidth==null?'':String(tree.canopyWidth));
  setStage(tree?.stage??tree?.careStage??garden.careProfile?.stage??'unknown');setPh('');setSample(false);
 },[treeId]); 
 const measuredPh=ph.trim()===''?null:Number(ph.replace(',','.'));
 const updatePh=(value:string)=>setPh(value);
 const preview=sample&&measuredPh!==null?preparePhIndex(measuredPh,{soilTexture:texture,limingHistory:lime},{
  gardenId:garden.id,treeId,measurementId:'quick-setup-preview',measuredAt:Date.now(),source:'Dữ liệu minh họa',
 }).analysis:null;
 function save(){
  setError('');
  let gardenSaved=false,treeSaved=false;
  try{
   if(sample)throw new Error('Nhập số pH thực tế trước khi lưu.');
   if(lime?.status==='applied'&&lime.appliedOn&&limingDaysElapsed(lime)===null)throw new Error('Ngày bón vôi phải hợp lệ và không nằm trong tương lai.');
   if(measuredPh!==null&&(!tree||!Number.isFinite(measuredPh)||measuredPh<0||measuredPh>14))throw new Error('Chọn cây và nhập pH từ 0 đến 14.');
   const key=manualPhKey(moduleChatAccount()),manualRows=measuredPh===null?[]:readManualPh(key);
   const savedTree=tree&&roomStorageService.getTreeLocations(garden.id).find(t=>t.id===tree.id);
   if(tree&&!savedTree)throw new Error('Cây không còn trong hồ sơ vườn.');
   const nextTree=savedTree&&{...savedTree,height:height===''?undefined:Number(height),canopyWidth:canopy===''?undefined:Number(canopy),stage,careStage:undefined};
   if(nextTree&&savedTree){
    nextTree.estimatedProfileFields=savedTree.estimatedProfileFields?.filter(field=>nextTree[field]===savedTree[field]);
    const issue=validateTreeExtension(nextTree);if(issue)throw new Error(issue);
   }
   const nextGarden=saveGardenSoilProfile(garden.id,{soilTexture:texture,limingHistory:lime});gardenSaved=true;
   if(nextTree){
    roomStorageService.addOrUpdateTreeLocation(nextTree);
    const saved=roomStorageService.getTreeLocations(garden.id).find(t=>t.id===nextTree.id);
    if(JSON.stringify(saved)!==JSON.stringify(JSON.parse(JSON.stringify(nextTree))))throw new Error('Chưa lưu được kích thước và giai đoạn cây.');
    treeSaved=true;
    if(measuredPh!==null){
     localStorage.setItem(key,JSON.stringify([{id:manualPhId(),gardenId:garden.id,treeId:nextTree.id,corner,ph:measuredPh,method:meterPhMethod,timestamp:Date.now()},...manualRows]));
     notifyManualPhChanged();
    }
   }
   onSaved(nextGarden,nextTree?.id,measuredPh===null?undefined:corner);
  }catch(cause){setError(`${gardenSaved?(treeSaved?'Đã lưu hồ sơ vườn và cây. ':'Đã lưu hồ sơ vườn. '):''}${(cause as Error).message}`);}
 }
 return <dialog ref={dialog} aria-labelledby="quick-setup-title" onCancel={e=>{e.preventDefault();onClose();}} className="fixed inset-0 m-auto max-h-[92dvh] w-[calc(100%_-_16px)] max-w-lg overflow-y-auto rounded-2xl border bg-white p-4 text-emerald-950 backdrop:bg-black/40">
  <form className="space-y-4" onSubmit={e=>{e.preventDefault();save();}}>
   <header className="flex items-center justify-between gap-2"><div><h2 id="quick-setup-title" className="text-lg font-extrabold">Nhập / cập nhật nhanh thông số</h2><p className="text-sm">Vườn → Cây → pH</p></div><button type="button" aria-label="Đóng nhập nhanh" onClick={onClose} className="cdg-secondary-button">✕</button></header>
   <section className="space-y-2" aria-label="Đất và vôi của vườn">
    <h3 className="font-bold">1. Đất &amp; vôi của vườn</h3>
    {fixedTexture?<p className="text-sm">Sa cấu đã xác định · {soilTextureLabel(texture)}</p>:<SoilTextureSelect value={texture} onChange={setTexture}/>}
    <GardenLimingField value={lime} onChange={setLime} compact/>
   </section>
   <section className="space-y-2" aria-label="Kích thước và giai đoạn cây">
    <h3 className="font-bold">2. Kích thước &amp; giai đoạn cây</h3>
    <label className="block">Cây cần cập nhật<select className={field} value={treeId} onChange={e=>setTreeId(e.target.value)}><option value="">Chỉ cập nhật thông số vườn</option>{trees.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
    {tree&&<><div className="grid grid-cols-2 gap-2"><label>Chiều cao (m)<input className={field} type="number" min="0" step="any" value={height} onChange={e=>setHeight(e.target.value)}/></label><label>Đường kính tán (m)<input className={field} type="number" min="0" step="any" value={canopy} onChange={e=>setCanopy(e.target.value)}/></label></div>
    {tree.estimatedProfileFields?.length>0&&<p className="text-xs">Hồ sơ có thông số ước tính. Sửa theo cây thực tế khi có dữ liệu.</p>}
    <label className="block">Giai đoạn sinh trưởng<select className={field} value={stage} onChange={e=>setStage(e.target.value as CareStage)}>{Object.entries(ALERT_CONFIG.stages).map(([key,name])=><option key={key} value={key}>{name}</option>)}</select></label></>}
   </section>
   {tree&&<section className="space-y-2" aria-label="Số đo pH tại gốc"><h3 className="font-bold">3. Số đo pH tại gốc</h3><div className="grid grid-cols-2 gap-2">
    <label>Góc đo<select className={field} value={corner} onChange={e=>setCorner(Number(e.target.value) as CornerIndex)}>{[1,2,3,4].map(value=><option key={value} value={value}>Góc {value}</option>)}</select></label>
    <label>pH từ máy đo<input className={field} value={ph} inputMode="decimal" onChange={e=>updatePh(e.target.value)} placeholder="Có thể để trống"/></label></div>
    <input className="w-full" aria-label="Chọn nhanh pH" type="range" min="0" max="14" step="0.05" value={Number.isFinite(measuredPh)&&measuredPh!==null?measuredPh:6.5} onChange={e=>updatePh(e.target.value)}/>
    <button type="button" className="cdg-secondary-button" onClick={()=>{setHeight('4.5');setCanopy('3.6');setStage(garden.careProfile?.stage??'nuoi_trai');setCorner(1);setPh('6.5');setSample(true);}}>Điền bộ thông số mẫu để xem thử</button>
    {sample&&<p role="status" className="rounded-lg bg-amber-50 p-2">Dữ liệu minh họa · CRS thử {preview?.crsDisplay?.toLocaleString('vi-VN',{maximumFractionDigits:2})??'—'}/100. Đóng rồi mở lại để nhập số liệu thực tế.</p>}
   </section>}
   {error&&<p role="alert" className="text-sm text-red-800">{error}</p>}
   <button type="submit" disabled={sample} className="cdg-primary-button w-full disabled:opacity-50">{tree?'Lưu & xem giải pháp':'Lưu thông số vườn'}</button>
  </form>
 </dialog>;
}
