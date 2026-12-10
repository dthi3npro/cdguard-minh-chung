import { gardenStorage } from './gardenAccount';
import type {Garden} from '../types';
import type {CareStage} from '../alerts/types';
import {gardenZones,treeCountGridSuggestion} from './gardenLayout';
import {roomStorageService,type TreeLocation} from './roomStorageService';

export const GARDEN_SETUP_STAGES:CareStage[]=['sau_thu_hoach','ra_dot','xiet_nuoc','ra_hoa','nuoi_trai'];
export const TREE_SIZE_PRESETS=[
 {label:'Cây nhỏ',height:3,canopyWidth:2.2},
 {label:'Cây vừa',height:4.5,canopyWidth:3.4},
 {label:'Cây lớn',height:5.5,canopyWidth:4.4},
];
export function completeQuickGardenLayout(form:Partial<Garden>):Partial<Garden>{
 const count=form.declaredTreeCount;
 if(count==null)return form;
 if(!Number.isSafeInteger(count)||count<1||count>200)throw new Error('Nhập số cây từ 1 đến 200.');
 const hint=treeCountGridSuggestion(count)!;
 const area=form.area??count*.2;
 const rows=form.gridRows??(form.gridCols?Math.ceil(count/form.gridCols):hint.rows);
 const cols=form.gridCols??(form.gridRows?Math.ceil(count/form.gridRows):hint.cols);
 if(!form.zones?.length&&(!Number.isInteger(rows)||!Number.isInteger(cols)||rows<1||cols<1||rows>99||cols>99||cols*rows<count))throw new Error('Lưới chưa đủ ô cho số cây đã nhập.');
 if(form.zones?.length&&form.zones.reduce((total,zone)=>total+zone.rows*zone.cols,0)<count)throw new Error('Các khu chưa đủ ô cho số cây đã nhập.');
 return {...form,shape:'custom',area,areaEstimated:form.area==null||form.areaEstimated===true,...(!form.zones?.length?{gridRows:rows,gridCols:cols}:{})};
}
export function seedQuickGardenTrees(garden:Garden){
 const count=garden.declaredTreeCount;
 if(!count||count>200||roomStorageService.getTreeLocations(garden.id).length)return;
 const raw=gardenStorage.getItem('room_tree_locations');
 if(raw!==null&&!Array.isArray(JSON.parse(raw)))throw new Error('Chưa đọc được hồ sơ cây đã lưu.');
 const stage=garden.careProfile?.stage;
 const size=stage==='ra_dot'?TREE_SIZE_PRESETS[0]:stage==='nuoi_trai'||stage==='sau_thu_hoach'?TREE_SIZE_PRESETS[2]:TREE_SIZE_PRESETS[1];
 const trees:TreeLocation[]=[];
 for(const zone of gardenZones(garden))for(let i=0;i<zone.rows*zone.cols&&trees.length<count;i++){
  const spotNumber=trees.length+1;
  const no=String(spotNumber).padStart(2,'0');
  trees.push({id:`${garden.id}-tree-${no}`,gardenId:garden.id,spotNumber,name:`Cây ${no}`,variety:'',
   row:Math.floor(i/zone.cols)+1,col:i%zone.cols+1,zoneId:garden.zones?.length?zone.id:undefined,stage,
   height:size.height,canopyWidth:size.canopyWidth,estimatedProfileFields:['height','canopyWidth']});
 }
 if(trees.length!==count)throw new Error('Lưới chưa đủ ô để tạo hồ sơ cây.');
 roomStorageService.saveTreeLocations([...roomStorageService.getTreeLocations(),...trees]);
 if(roomStorageService.getTreeLocations(garden.id).length!==count)throw new Error('Chưa lưu được hồ sơ cây. Hãy kiểm tra bộ nhớ.');
}
