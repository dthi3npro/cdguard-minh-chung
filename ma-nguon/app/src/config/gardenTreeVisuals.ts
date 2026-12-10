import {readingPhIndex} from '../services/phIndex';
import type { DetailedMeasurement } from '../services/roomStorageService';
import { evaluateReadingQuality } from '../utils/crsCalculator';
import {CD_MODEL,crsFromPH,crsResearchBand,isCdResearchVersion} from '../utils/cdResearchModel';
import {phiYenReview} from '../data/phiYenReadings';

export const GARDEN_TREE_COLORS = {
  green: { color: '#16a34a', tint: '#f0fdf4', border: '#86efac', label: 'CRS thấp' },
  yellow: { color: '#ca8a04', tint: '#fefce8', border: '#facc15', label: 'Theo dõi' },
  orange: { color: '#ea580c', tint: '#fff7ed', border: '#fdba74', label: 'Cần rà soát' },
  red: { color: '#dc2626', tint: '#fef2f2', border: '#fca5a5', label: 'Kiểm tra sớm' },
  gray: { color: '#64748b', tint: '#f8fafc', border: '#cbd5e1', label: 'Chưa đủ dữ liệu' },
} as const;

export function crsStatus(crs:number|null) {
  if(crs===null)return {...GARDEN_TREE_COLORS.gray,label:'pH ngoài miền mô hình',crsValue:null};
  if(crs<0||crs>100)return {...GARDEN_TREE_COLORS.gray,label:'Ngoài thang mô hình',crsValue:null};
  const key=crs<25?'green':crs<50?'yellow':crs<75?'orange':'red';
  return {...GARDEN_TREE_COLORS[key],label:`CRS ${crs.toLocaleString('vi-VN',{maximumFractionDigits:1})} · ${crsResearchBand(crs).label}`,crsValue:crs};
}

/** Màu bản đồ chăm sóc (sức khỏe đất), tách khỏi màu CRS. */
export const CARE_TREE_COLORS = {
  green: { ...GARDEN_TREE_COLORS.green, label: 'Ổn' },
  yellow: { ...GARDEN_TREE_COLORS.yellow, label: 'Cần chỉnh' },
  red: { ...GARDEN_TREE_COLORS.red, label: 'Xử lý ngay' },
  gray: { ...GARDEN_TREE_COLORS.gray, label: 'Chưa có số ẩm/EC' },
} as const;
export function careColor(severity: 0 | 1 | 2 | null) { return severity === null ? CARE_TREE_COLORS.gray : severity === 2 ? CARE_TREE_COLORS.red : severity === 1 ? CARE_TREE_COLORS.yellow : CARE_TREE_COLORS.green; }
/** Derive the map display without rewriting any saved scores. */
export function gardenTreeStatus(record?: DetailedMeasurement, garden?:Parameters<typeof readingPhIndex>[0], sourceCrs?:number|null) {
  if(!record)return sourceCrs!=null?crsStatus(sourceCrs):{...GARDEN_TREE_COLORS.gray,label:'Chưa đo',crsValue:null};
  if((garden&&record.gardenId!==garden.id)||record.simulated===true)return {...GARDEN_TREE_COLORS.gray,label:'Chưa đủ dữ liệu',crsValue:null};
  if(phiYenReview(record).excluded||evaluateReadingQuality({...record,ec:record.ec??NaN,moisture:record.moisture??NaN}).isSuspectReading)return {...GARDEN_TREE_COLORS.orange,label:'Kiểm tra mẫu',crsValue:null};
  const analysis=readingPhIndex(garden??{id:record.gardenId},record).analysis;
  if(analysis&&analysis.phUsed!==null)return crsStatus(analysis.crsRaw);
  if(isCdResearchVersion(record.crsVersion)&&Number.isFinite(record.crs))
    return crsStatus(record.crsVersion===CD_MODEL.version?record.crs!:crsFromPH(record.ph));
  return {...GARDEN_TREE_COLORS.gray,label:'Chưa đủ căn cứ tính CRS',crsValue:null};
}
