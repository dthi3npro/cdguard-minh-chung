import {phiYenReview} from '../data/phiYenReadings';
import type { Garden } from '../types';

export type GardenLayout = Pick<Garden, 'shape' | 'area' | 'areaEstimated' | 'length' | 'width' | 'declaredTreeCount' | 'gridRows' | 'gridCols' | 'plantingSpacingM' | 'zones'>;
export function gardenLayoutError(value: Partial<Garden>): string | null {
  const positive = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n > 0;
  if (value.gridRows !== undefined || value.gridCols !== undefined || value.zones?.length) return gridLayoutError(value);
  if (value.shape === 'custom') {
    if (!positive(value.area)) return 'Nhập diện tích vườn lớn hơn 0 m².';
    if (!Number.isSafeInteger(value.declaredTreeCount) || value.declaredTreeCount! <= 0) return 'Nhập số cây thực tế là số nguyên lớn hơn 0.';
  } else if (!positive(value.length) || !positive(value.shape === 'square' ? value.length : value.width)) return 'Nhập chiều dài và chiều rộng lớn hơn 0 mét.';
  return null;
}
export function savedGardenLayout(value: Partial<Garden>): GardenLayout {
  const error = gardenLayoutError(value);
  if (error) throw new Error(error);
  if (value.gridRows !== undefined || value.zones?.length) return { shape: 'custom', area: value.area!, gridRows: value.gridRows, gridCols: value.gridCols, declaredTreeCount:value.declaredTreeCount, plantingSpacingM: value.plantingSpacingM, zones: value.zones, length: undefined, width: undefined };
  if (value.shape === 'custom') return { shape: 'custom', area: value.area!, length: undefined, width: undefined, declaredTreeCount: value.declaredTreeCount };
  const width = value.shape === 'square' ? value.length! : value.width!;
  return { shape: value.shape || 'rectangle', length: value.length!, width, area: value.length! * width / 1000, declaredTreeCount: value.declaredTreeCount };
}
export function gardenLayoutLabel(garden: Partial<Garden>): string {
  return garden.shape === 'custom' ? 'Vườn không đều' : garden.shape === 'square' ? 'Hình vuông' : 'Hình chữ nhật';
}

export function gridLayoutError(value: Partial<Garden>): string | null {
  if(value.declaredTreeCount!==undefined&&(!Number.isSafeInteger(value.declaredTreeCount)||value.declaredTreeCount<=0))return 'Số lượng cây phải là số nguyên lớn hơn 0.';
  if (!Number.isFinite(value.area) || value.area! <= 0) return 'Nhập diện tích lớn hơn 0.';
  if (value.plantingSpacingM !== undefined && (!Number.isFinite(value.plantingSpacingM) || value.plantingSpacingM <= 0)) return 'Khoảng cách trồng phải lớn hơn 0.';
  const zones = value.zones;
  if (zones!==undefined && (!Array.isArray(zones)||zones.length===1||zones.length>20)) return 'Số khu chưa hợp lệ (2–20 khu).';
  if (zones?.length) {
    if (zones.length < 2) return 'Chia vườn cần ít nhất 2 khu.';
    if (zones.some(z=>!z||typeof z!=='object'||typeof z.id!=='string'||typeof z.name!=='string') || new Set(zones.map(z=>z.id)).size !== zones.length || zones.some(z=>!z.id || !z.name.trim() || !Number.isFinite(z.order) || !Number.isFinite(z.area) || z.area<=0 || !validGrid(z.rows,z.cols))) return 'Kiểm tra tên, diện tích và hàng/cột của từng khu (1–99).';
    if (zones.reduce((sum,z)=>sum+z.area,0) > value.area! + 1e-9) return 'Tổng diện tích khu vượt diện tích vườn.';
  } else if (!validGrid(value.gridRows,value.gridCols)) return 'Nhập số hàng và số cột (số nguyên 1–99).';
  return null;
}
export function validGrid(rows: unknown, cols: unknown) { return [rows,cols].every(n=>typeof n==='number' && Number.isSafeInteger(n) && n>=1 && n<=99); }
export function unassignedAreaWarning(value: Partial<Garden>): string | null {
  if (!value.area || !value.zones?.length) return null;
  const remaining = value.area - value.zones.reduce((sum,z)=>sum+z.area,0);
  return remaining/value.area>0.1+1e-9 ? `Còn ${(remaining*1000).toLocaleString('vi-VN')} m² chưa chia khu (hơn 10%).` : null;
}
export function spacingSuggestion(area: number | undefined, spacing: number | undefined) {
  if (!area || !spacing || !Number.isFinite(area) || !Number.isFinite(spacing) || area<=0 || spacing<=0) return null;
  const capacity=Math.floor(area*1000/(spacing*spacing));
  if (capacity<1 || capacity>9801) return null;
  const rows=Math.max(1,Math.floor(Math.sqrt(capacity))),cols=Math.ceil(capacity/rows);
  return {capacity,rows,cols};
}
export function gardenZones(garden: Partial<Garden>, trees: {row?:number;col?:number;zoneId?:string}[] = []): import('../types').GardenZone[] {
  if (garden.zones?.length) return [...garden.zones].sort((a,b)=>a.order-b.order);
  const cols=garden.gridCols ?? Math.max(trees.some(t=>!t.row||!t.col) ? 8 : 1,...trees.map(t=>t.col || 1));
  const rows=Math.max(garden.gridRows ?? 1,...trees.map(t=>t.row || 1),Math.ceil(trees.length/cols));
  return [{id:'default',name:'Vườn',area:garden.area || 0,rows,cols,order:0}];
}

/** Keep confirmed coordinates. Source order only supplies a schematic position. */
export function placeUnlocatedTrees<T extends {spotNumber:number;row?:number;col?:number;zoneId?:string}>(garden:Partial<Garden>,trees:T[]):T[] {
  const zones=gardenZones(garden,trees);
  const occupied=new Set(trees.filter(t=>t.row&&t.col).map(t=>`${t.zoneId||'default'}:${t.row}:${t.col}`));
  const positions=new Map<T,T>();
  for(const tree of [...trees].sort((a,b)=>a.spotNumber-b.spotNumber)){
    if(tree.row&&tree.col) continue;
    const zone=tree.zoneId?zones.find(z=>z.id===tree.zoneId):zones[0];
    if(!zone) continue;
    const limit=(garden.zones?.length?zone.rows:99)*zone.cols;
    const preferred=Number.isSafeInteger(tree.spotNumber)&&tree.spotNumber>0&&tree.spotNumber<=limit?tree.spotNumber-1:0;
    const cellKey=(i:number)=>`${zone.id}:${Math.floor(i/zone.cols)+1}:${i%zone.cols+1}`;
    let index=preferred;
    if(occupied.has(cellKey(index))){
      index=0;
      while(index<limit&&occupied.has(cellKey(index))) index++;
    }
    if(index===limit) continue;
    occupied.add(cellKey(index));
    positions.set(tree,{...tree,row:Math.floor(index/zone.cols)+1,col:index%zone.cols+1,zoneId:garden.zones?.length?zone.id:undefined});
  }
  return trees.map(tree=>positions.get(tree)??tree);
}
export function treePositionCode(row: number, col: number, zone?: import('../types').GardenZone) { return `${zone?zone.name.replace(/^Khu\s+/i,'')+'·':''}H${row}C${col}`; }

export function firstEmptyTreePosition(garden: Partial<Garden>, trees: {row?:number;col?:number;zoneId?:string}[]) {
  const occupied=new Set(trees.map(t=>JSON.stringify([t.zoneId||'default',t.row,t.col])));
  for(const zone of gardenZones(garden,trees)) for(let row=1;row<=zone.rows;row++) for(let col=1;col<=zone.cols;col++) {
    if(!occupied.has(JSON.stringify([zone.id,row,col])))return {row,col,zoneId:garden.zones?.length?zone.id:undefined};
  }
  if(!garden.gridRows&&!garden.zones?.length){
    const [zone]=gardenZones(garden,trees);
    if(zone.rows<99)return {row:zone.rows+1,col:1,zoneId:undefined};
  }
  return undefined;
}
export function scopedTreeMeasurements<T extends {gardenId:string;spotId:string;timestamp:number;simulated?:boolean;id:string;notes?:string}>(rows:T[],gardenId:string,treeId:string):T[] {
  return rows.filter(r=>!phiYenReview(r).excluded&&r.gardenId===gardenId&&r.spotId===treeId&&!r.simulated&&!/^demo[-_]/i.test(r.id)&&!/mô phỏng/i.test(r.notes||'')).sort((a,b)=>b.timestamp-a.timestamp);
}

/** Layout suggestion only; does not create trees, coordinates, spacing, or measurements. */
export function treeCountGridSuggestion(count:number|undefined){
 if(count===undefined||!Number.isSafeInteger(count)||count<1||count>9801)return null;
 const rows=Math.ceil(Math.sqrt(count)),cols=Math.ceil(count/rows);
 return {rows,cols,capacity:rows*cols,empty:rows*cols-count};
}

/** Old gardens without an explicit grid must not be restricted to inferred occupied rows. */
export function treePositionLimits(garden:Partial<Garden>,zone?:import('../types').GardenZone){
 return {rows:garden.zones?.length?zone?.rows??99:garden.gridRows??99,cols:garden.zones?.length?zone?.cols??99:garden.gridCols??99};
}
