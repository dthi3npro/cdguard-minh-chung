import { gardenStorage } from '../services/gardenAccount';
import React,{useEffect,useRef,useState} from 'react';
import type {Garden,GardenZone} from '../types';
import {roomStorageService,type TreeLocation} from '../services/roomStorageService';
import {gardenZones,treePositionCode,firstEmptyTreePosition,treePositionLimits,placeUnlocatedTrees} from '../services/gardenLayout';
import {validateTreeExtension} from '../services/treeCareContext';
import type {GardenLimingHistory} from '../services/gardenLiming';
import {GardenLimingField} from './GardenLimingField';
import {TREE_SIZE_PRESETS} from '../services/quickGardenSetup';
import {canopyRing} from '../utils/treeLimingScenario';
import {ALERT_CONFIG} from '../alerts/config';
const field='mt-1 min-h-12 w-full rounded-xl border border-slate-300 bg-white p-3 text-base';
export interface TreePosition {row:number;col:number;zoneId?:string}
export function TreeProfileForm({garden,tree,position,onClose,onSaved}:{garden:Garden;tree?:TreeLocation;position?:TreePosition;onClose:()=>void;onSaved:(id:string)=>void}){
 const trees=placeUnlocatedTrees(garden,roomStorageService.getTreeLocations(garden.id));
 const zones=gardenZones(garden,trees);
 const initialPosition=position||trees.find(item=>tree?.id===item.id&&item.row&&item.col)||firstEmptyTreePosition(garden,trees);
 const [row,setRow]=useState(tree?.row??initialPosition?.row??1),[col,setCol]=useState(tree?.col??initialPosition?.col??1),[zoneId,setZoneId]=useState(tree?.zoneId??initialPosition?.zoneId??(garden.zones?.length?zones[0].id:undefined));
 const [error,setError]=useState('');
 const [useOwnLime,setUseOwnLime]=useState(tree?.limingHistory?.scope==='tree_override');
 const [lime,setLime]=useState<GardenLimingHistory>(tree?.limingHistory??{status:'unknown',scope:'tree_override'});
 const [height,setHeight]=useState(String(tree?.height??'')),[canopy,setCanopy]=useState(String(tree?.canopyWidth??''));
 const [selectedPreset,setSelectedPreset]=useState<(typeof TREE_SIZE_PRESETS)[number]>();
 const ring=canopyRing(canopy===''?undefined:Number(canopy));
 const dialog=useRef<HTMLDialogElement>(null);useEffect(()=>{const prior=document.activeElement as HTMLElement|null;dialog.current?.showModal?.();return()=>prior?.focus();},[]);
 const zone=zones.find(z=>z.id===(zoneId||'default')),code=treePositionCode(row,col,garden.zones?.length?zone:undefined);
 const limits=treePositionLimits(garden,zone);
 return <dialog ref={dialog} onCancel={e=>{e.preventDefault();onClose();}} aria-labelledby="tree-form-title" className="fixed inset-0 m-auto max-h-[94dvh] w-[calc(100%_-_16px)] max-w-md overflow-y-auto rounded-3xl border bg-white p-4 text-emerald-950 backdrop:bg-black/40"><form className="space-y-4" onSubmit={e=>{e.preventDefault();try{
   const stored=gardenStorage.getItem('room_tree_locations');if(stored!==null&&!Array.isArray(JSON.parse(stored)))throw new Error('Hồ sơ cây hiện có không đọc được. Chưa ghi đè dữ liệu.');
   const data=new FormData(e.currentTarget),all=placeUnlocatedTrees(garden,roomStorageService.getTreeLocations(garden.id));
   if(!zone||!Number.isSafeInteger(row)||!Number.isSafeInteger(col)||row<1||col<1||row>limits.rows||col>limits.cols)throw new Error('Vị trí phải nằm trong lưới của khu.');
   if(all.some(t=>t.id!==tree?.id&&(t.zoneId||'default')===(zoneId||'default')&&t.row===row&&t.col===col))throw new Error('Ô này đã có cây.');
   const number=(key:string)=>{const value=String(data.get(key)||'').trim();if(!value)return undefined;const n=Number(value);if(!Number.isFinite(n)||n<0)throw new Error('Số nhập chưa hợp lệ.');return n;};
   const record:TreeLocation={...tree,id:tree?.id||`tree-${crypto.randomUUID()}`,gardenId:garden.id,spotNumber:tree?.spotNumber||roomStorageService.getNextTreeNumber(garden.id),name:tree&&!/^(?:[^·]+·)?H\d+C\d+$/.test(tree.name)?tree.name:code,row,col,zoneId,variety:String(data.get('variety')||'').trim(),height:number('height'),canopyWidth:number('canopy'),careStage:undefined,stage:String(data.get('stage')||'unknown') as TreeLocation['stage'],notes:String(data.get('notes')||'').trim(),limingHistory:useOwnLime?{...lime,scope:'tree_override'}:undefined};
   // Existing tree IDs/names stay stable when editing historical profiles.
   const estimated=tree?.estimatedProfileFields?.filter(key=>record[key]===tree[key])??[];
   for(const key of ['height','canopyWidth'] as const){
    if(selectedPreset&&record[key]===selectedPreset[key]&&!estimated.includes(key))estimated.push(key);
   }
   record.estimatedProfileFields=estimated.length?estimated:undefined;
   const issue=validateTreeExtension(record);if(issue)throw new Error(issue);
   roomStorageService.addOrUpdateTreeLocation(record);
   const saved=roomStorageService.getTreeLocations(garden.id).find(t=>t.id===record.id);if(!saved||JSON.stringify(saved)!==JSON.stringify(JSON.parse(JSON.stringify(record))))throw new Error('Chưa lưu được hồ sơ. Kiểm tra dung lượng thiết bị.');
   roomStorageService.addConfigHistory({type:'tree',action:tree?'update':'create',targetId:record.id,targetName:record.name,summary:`${tree?'Sửa':'Thêm'} hồ sơ ${record.name} · ${code}`});
   onSaved(record.id);
 }catch(cause){setError((cause as Error).message);}}}>
 <header className="flex items-center justify-between gap-2"><h1 id="tree-form-title" className="text-2xl font-extrabold">{tree?'Sửa hồ sơ':'Thêm cây'} · {code}</h1><button type="button" onClick={onClose} className="min-h-12 min-w-12 rounded-full bg-slate-100" aria-label="Đóng hồ sơ">✕</button></header>
 <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-3 space-y-3">
  <div><h2 className="text-base font-bold text-emerald-950">Kích thước cây</h2><p className="text-xs text-slate-600">Ưu tiên nhập chiều cao và đường kính tán để ước lượng vùng rễ.</p></div>
  <div className="grid grid-cols-2 gap-3"><label className="text-sm font-semibold">Chiều cao cây (m)<input name="height" type="number" min="0" step="any" value={height} onChange={e=>setHeight(e.target.value)} className={field}/></label><label className="text-sm font-semibold">Đường kính tán (m)<input name="canopy" type="number" min="0" step="any" value={canopy} onChange={e=>setCanopy(e.target.value)} className={field}/></label></div>
  <div className="flex flex-wrap gap-2" role="group" aria-label="Chọn nhanh kích thước cây">{TREE_SIZE_PRESETS.map(size=><button key={size.label} type="button" className="cdg-secondary-button min-h-12" onClick={()=>{setHeight(String(size.height));setCanopy(String(size.canopyWidth));setSelectedPreset(size);}}>{size.label} · Cao {size.height.toLocaleString('vi-VN')} m · Tán {size.canopyWidth.toLocaleString('vi-VN')} m</button>)}</div>
  {selectedPreset&&(Number(height)===selectedPreset.height||Number(canopy)===selectedPreset.canopyWidth)&&<p className="text-sm">Kích thước lấy từ mẫu được lưu là ước tính.</p>}
  {ring&&<p className="text-sm">Vành tham khảo theo tán: {ring.ringInnerM.toLocaleString('vi-VN')}–{ring.ringOuterM.toLocaleString('vi-VN')} m từ gốc.</p>}
 </div>
 <label className="block">Giai đoạn sinh trưởng<select name="stage" defaultValue={tree?.stage??tree?.careStage??'unknown'} className={field}>{Object.entries(ALERT_CONFIG.stages).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
 {tree&&<p className="text-sm">Mã cây đã lưu: {tree.name}</p>}
 {garden.zones?.length>0&&<label className="block">Khu<select className={field} value={zoneId} onChange={e=>{setZoneId(e.target.value);setRow(1);setCol(1);}}>{zones.map(z=><option key={z.id} value={z.id}>{z.name}</option>)}</select></label>}
 <div className="grid grid-cols-2 gap-3"><label>Hàng<input aria-label="Hàng cây" required type="number" min="1" max={limits.rows} step="1" onInvalid={e=>e.currentTarget.setCustomValidity(`Nhập hàng là số nguyên từ 1 đến ${limits.rows}.`)} onInput={e=>e.currentTarget.setCustomValidity('')} className={field} value={row} onChange={e=>setRow(Number(e.target.value))}/></label><label>Cột<input aria-label="Cột cây" required type="number" min="1" max={limits.cols} step="1" onInvalid={e=>e.currentTarget.setCustomValidity(`Nhập cột là số nguyên từ 1 đến ${limits.cols}.`)} onInput={e=>e.currentTarget.setCustomValidity('')} className={field} value={col} onChange={e=>setCol(Number(e.target.value))}/></label></div>
 <p className="text-xs text-slate-600">Hàng 1–{limits.rows} · Cột 1–{limits.cols}. {garden.gridRows||garden.zones?.length?'Muốn thêm ngoài lưới, sửa số hàng/cột tại hồ sơ vườn trước.':'Vườn chưa khai báo lưới: bạn nhập vị trí thực tế của cây.'}</p>
 <label className="block">Giống cây (có thể để trống)<input name="variety" list="tree-varieties" maxLength={100} defaultValue={tree?.variety||''} placeholder="Chưa nhập" className={field}/><datalist id="tree-varieties">{['Ri6','Monthong','Musang King','Khác'].map(v=><option key={v} value={v}/>)}</datalist></label>
 <fieldset className="space-y-2 rounded-xl border p-3">
  <legend className="font-bold">Lịch sử vôi</legend>
  <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={useOwnLime} onChange={e=>setUseOwnLime(e.target.checked)}/>Dùng lịch sử riêng đã xác nhận cho cây này</label>
  {!useOwnLime&&<p className="text-sm">Đang dùng lịch sử vôi chung của vườn.</p>}

  {useOwnLime&&<GardenLimingField compact treeScope value={lime} onChange={setLime}/>}
 </fieldset>
 <label className="block">Ghi chú<textarea name="notes" maxLength={4000} defaultValue={tree?.notes||''} className={field}/></label>
 {error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-red-900">{error}</p>}<button type="submit" className="cdg-primary-button w-full">Lưu hồ sơ cây</button><p className="text-sm text-slate-600">Chỉ tạo hồ sơ, chưa gửi lệnh đo cho thiết bị. Thông tin trống không được tự điền số.</p></form></dialog>;
}
