import {gardenFieldGroups,fieldPointCrs,TUAN_TUONG_GARDEN,TUAN_TUONG_GARDEN_ID} from './gardenFieldData';
import {roomStorageService,type TreeLocation} from './roomStorageService';

import {completeStarterTree} from '../data/starterOrchardProfiles';
import {placeUnlocatedTrees} from './gardenLayout';

const PREFIX='tuan-tuong-source-group-';
const SEEN='cdguard:tuan-tuong-source-trees:v1';
const sourceGroups=gardenFieldGroups(TUAN_TUONG_GARDEN_ID);
export function tuanTuongGroupForTree(gardenId:string,treeId:string){
 if(gardenId!==TUAN_TUONG_GARDEN_ID||!treeId.startsWith(PREFIX))return null;
 const suffix=treeId.slice(PREFIX.length);
 if(!/^(0[1-9]|[1-4][0-9]|5[0-2])$/.test(suffix))return null;
 return sourceGroups[Number(suffix)-1]??null;
}
export function tuanTuongTreeSummary(gardenId:string,treeId:string){
 const group=tuanTuongGroupForTree(gardenId,treeId);if(!group)return null;
 const valid=group.readings.filter(row=>fieldPointCrs(row)!==null);
 const mean=(values:number[])=>values.length?values.reduce((a,b)=>a+b,0)/values.length:null;
 const scores=group.readings.flatMap(row=>{const score=fieldPointCrs(row);return score===null?[]:[score];});
 return {ph:mean(valid.map(row=>row.ph)),ec:null,moisture:mean(valid.map(row=>row.moisture)),temperature:mean(valid.map(row=>row.temperature)),crs:mean(scores),count:scores.length};
}
/** Create editable local profiles once; source rows remain separate and unchanged. */
export function ensureTuanTuongSourceTrees(){
 try{
  if(localStorage.getItem(SEEN)==='done')return;
  const raw=localStorage.getItem('room_tree_locations');
  const stored:unknown=raw?JSON.parse(raw):[];
  if(!Array.isArray(stored))return;
  const existing=stored as TreeLocation[],ids=new Set(existing.map(t=>t.id));
  // Existing real profiles cannot be matched to source order without confirmation.
  if(existing.some(t=>t.gardenId===TUAN_TUONG_GARDEN_ID&&!t.id.startsWith(PREFIX)))return;
  const max=existing.filter(t=>t.gardenId===TUAN_TUONG_GARDEN_ID).reduce((n,t)=>Math.max(n,Number.isSafeInteger(t.spotNumber)?t.spotNumber:0),0);
  const additions=sourceGroups.map((group,i)=>({id:`${PREFIX}${String(i+1).padStart(2,'0')}`,gardenId:TUAN_TUONG_GARDEN_ID,spotNumber:max+i+1,name:group.label,variety:'',notes:'Nhóm 4 dòng nguồn theo thứ tự; vị trí thực tế chưa xác nhận.'})).filter(t=>!ids.has(t.id));
  if(additions.length)roomStorageService.saveTreeLocations([...existing.filter(t=>t.gardenId!==TUAN_TUONG_GARDEN_ID),...placeUnlocatedTrees(TUAN_TUONG_GARDEN,[...existing.filter(t=>t.gardenId===TUAN_TUONG_GARDEN_ID),...additions].map(tree=>completeStarterTree(tree)))]);
  const after=JSON.parse(localStorage.getItem('room_tree_locations')||'[]') as TreeLocation[];
  if(additions.every(t=>after.some(saved=>saved.id===t.id)))localStorage.setItem(SEEN,'done');
 }catch{/* Preserve unreadable or unavailable storage. */}
}
