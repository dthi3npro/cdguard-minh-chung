import { gardenStorage } from './gardenAccount';
import type {Garden} from '../types';
import {gardenSoilTextureAfterUpdate,soilTextureLabel,normalizeSoilTexture} from '../config/soilParams';
import {roomStorageService} from './roomStorageService';
import {limingSummary} from './gardenLiming';
/** Explicit garden-only edit. Keep old/new snapshots in the existing backed-up config journal. */
export function saveGardenSoilProfile(gardenId:string,patch:Pick<Garden,'soilTexture'|'limingHistory'>):Garden {
 const raw=gardenStorage.getItem('cdguard_gardens');
 if(!raw)throw new Error('Chưa tìm thấy hồ sơ vườn trên thiết bị này.');
 const gardens:Garden[]=JSON.parse(raw);
 if(!Array.isArray(gardens))throw new Error('Hồ sơ vườn chưa đọc được, chưa ghi thay đổi.');
 const current=gardens.find(g=>g.id===gardenId);
 if(!current)throw new Error('Vườn này không còn trong danh sách. Hãy chọn lại vườn.');
 const lime=patch.limingHistory;
 if(lime?.status==='applied'){
  for(const key of ['amountPerTreeKg','ringInnerM','ringOuterM','mixDepthM','bulkDensityTPerM3'] as const){
   const n=lime[key];if(n!=null&&(typeof n!=='number'||!Number.isFinite(n)||(key==='ringInnerM'?n<0:n<=0)))throw new Error('Kiểm tra lượng vôi, bán kính và thông số quy đổi.');
  }
  if(lime.ringInnerM!=null&&lime.ringOuterM!=null&&lime.ringOuterM<=lime.ringInnerM)throw new Error('Bán kính ngoài r2 phải lớn hơn r1.');
 }
 const next={...current,...patch,soilTexture:gardenId==='demo-vuon-c'?normalizeSoilTexture(patch.soilTexture):gardenSoilTextureAfterUpdate(current.soilTexture,patch.soilTexture)};
 const changes=(['soilTexture','limingHistory'] as const).filter(key=>JSON.stringify(current[key])!==JSON.stringify(next[key])).map(field=>({field,oldVal:current[field]??null,newVal:next[field]??null}));
 if(!changes.length)return current;
 gardenStorage.setItem('cdguard_gardens',JSON.stringify(gardens.map(g=>g.id===gardenId?next:g)));
 const saved=(JSON.parse(gardenStorage.getItem('cdguard_gardens')||'[]') as Garden[]).find(g=>g.id===gardenId);
 if(JSON.stringify(saved)!==JSON.stringify(JSON.parse(JSON.stringify(next))))throw new Error('Chưa xác nhận được lưu hồ sơ. Hãy kiểm tra dung lượng thiết bị.');
 roomStorageService.addConfigHistory({type:'garden',action:'update',targetId:gardenId,targetName:current.name,
  summary:`Sa cấu: ${soilTextureLabel(next.soilTexture)}. Vôi: ${limingSummary(next.limingHistory)}`,changes});
 window.dispatchEvent(new Event('cdguard:gardens-changed'));
 return next;
}
