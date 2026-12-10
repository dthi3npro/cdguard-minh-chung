import {evaluateDurianRules,type SensorScenario} from '../config/cdguard_rules_engine';
import {cdFromCRS} from '../utils/cdResearchModel';
import type {FertilizerEntry} from '../services/fertilizerJournal';
import type {Garden} from '../types';

export const GARDEN_C_DAYS=Array.from({length:7},(_,index)=>Date.UTC(2026,10,11+index,1));
type Profile=SensorScenario & {
 age:number;height:number;canopy:number;label:string;trend:number;
};

const profiles:Profile[]=[
 {label:'Trong dải tham chiếu',ph:6.35,ec:1.05,vwc:66,stage:'vegetative_growth',znDeficient:false,age:3,height:2.8,canopy:2.4,trend:0.02},
 {label:'Đất chua, EC thấp',ph:5.36,ec:0.71,vwc:60,stage:'post_harvest_recovery',znDeficient:null,age:7,height:5.1,canopy:4.2,trend:0.11},
 {label:'Đất chua, EC cao',ph:4.72,ec:1.72,vwc:57,stage:'fruit_development',znDeficient:null,age:6,height:4.8,canopy:3.9,trend:-0.09},
 {label:'Đất rất chua và ẩm cao',ph:4.51,ec:1.12,vwc:88,stage:'vegetative_growth',znDeficient:null,age:4,height:3.6,canopy:3.1,trend:-0.08},
 {label:'Xiết nước làm bông',ph:6.10,ec:1.07,vwc:38,stage:'floral_induction',znDeficient:false,age:8,height:5.7,canopy:4.8,trend:0.01},
 {label:'Hạn mặn kép',ph:5.82,ec:1.83,vwc:37,stage:'fruit_development',znDeficient:null,age:7,height:5.2,canopy:4.6,trend:-0.04},
 {label:'Có ghi nhận thiếu Zn',ph:5.90,ec:1.06,vwc:58,stage:'flowering_fruit_set',znDeficient:true,age:6,height:4.6,canopy:4.0,trend:0.04},
 {label:'pH cao',ph:6.98,ec:1.26,vwc:64,stage:'post_harvest_recovery',znDeficient:null,age:9,height:6.1,canopy:5.1,trend:0.09},
 {label:'Ngoài miền CRS',ph:4.28,ec:0.92,vwc:54,stage:'vegetative_growth',znDeficient:null,age:3,height:2.9,canopy:2.5,trend:-0.06},
];
const jitter=[0,2,-1,3,-2,1,0];
const round=(value:number,digits=2)=>Number(value.toFixed(digits));

export const GARDEN_C_TREES=profiles.map((profile,index)=>{
 const {age,height,canopy,label,trend,...baseline}=profile;
 const id=`C-${String(index+1).padStart(2,'0')}`;
 const readings=GARDEN_C_DAYS.map((measuredAt,day)=>{
  const delta=jitter[(index+day)%jitter.length];
  const input={...baseline,ph:round(baseline.ph+trend*(day-6)/6+delta*0.005),
   ec:round(baseline.ec+delta*0.025),vwc:round(baseline.vwc+delta*0.7,1)};
  const result=evaluateDurianRules(input)!;
  return {id:`demo-${id}-${day+1}`,gardenId:'demo-vuon-c',treeId:id,corner:1,measuredAt,simulated:true as const,
   ...input,temperature:round(28+index*0.16+delta*0.4,1),
   n:35+index*4+delta,p:14+index*3+delta,k:86+index*7+delta*2,
   crs:result.crs,cd:result.crs===null?null:cdFromCRS(result.crs),result};
 });
 return {id,age,height,canopy,label,readings};
});

export const GARDEN_C_ID='demo-vuon-c';
export const GARDEN_C_FIELD_READINGS=GARDEN_C_TREES.flatMap((tree,index)=>
 tree.readings.map((row,day)=>({
  id:`vuon-c-${tree.id}-${day+1}`,
  gardenId:GARDEN_C_ID,
  treeId:tree.id,
  treeName:`Cây ${tree.id}`,
  spotNumber:index+1,
  row:Math.floor(index/3)+1,
  col:(index%3)+1,
  age:tree.age,
  height:tree.height,
  canopy:tree.canopy,
  corner:1 as const,
  timestamp:row.measuredAt,
  ph:row.ph,
  ec:row.ec,
  moisture:row.vwc,
  temperature:row.temperature,
  n:row.n,
  p:row.p,
  k:row.k,
  crs:row.crs,
 }))
);
export const GARDEN_C_FERTILIZER_LOGS:FertilizerEntry[]=[
 {
  id:'vuon-c-fert-1',
  gardenId:GARDEN_C_ID,
  dateStr:'2026-11-11',
  type:'fertilizer',
  fertilizerType:'organic',
  productName:'Phân hữu cơ',
  amount:18,
  unit:'kg',
  dosage:'18 kg',
  purpose:'Cải tạo độ tơi xốp và tăng đệm pH vùng rễ',
  notes:'Phân hữu cơ vi sinh + Axit Humic · rải 2 kg/gốc quanh tán, tổng 18 kg/9 cây',
  createdAt:GARDEN_C_DAYS[0],
  updatedAt:GARDEN_C_DAYS[0],
 },
 {
  id:'vuon-c-fert-2',
  gardenId:GARDEN_C_ID,
  dateStr:'2026-11-13',
  type:'fertilizer',
  fertilizerType:'fused_phosphate',
  productName:'Lân nung chảy',
  amount:4.5,
  unit:'kg',
  dosage:'4.5 kg',
  purpose:'Bổ sung lân ít chua và hỗ trợ bộ rễ',
  notes:'Lân nung chảy · 0,5 kg/gốc cho cây đất chua, tổng 4,5 kg',
  createdAt:GARDEN_C_DAYS[2],
  updatedAt:GARDEN_C_DAYS[2],
 },
 {
  id:'vuon-c-fert-3',
  gardenId:GARDEN_C_ID,
  dateStr:'2026-11-15',
  type:'fertilizer',
  fertilizerType:'mixed_npk',
  productName:'NPK hỗn hợp',
  amount:3.6,
  unit:'kg',
  dosage:'3.6 kg',
  purpose:'Dinh dưỡng cân đối theo giai đoạn cây',
  notes:'NPK 16-16-8+TE · chia nhỏ 0,4 kg/gốc tưới ẩm sau bón, tổng 3,6 kg',
  createdAt:GARDEN_C_DAYS[4],
  updatedAt:GARDEN_C_DAYS[4],
 },
 {
  id:'vuon-c-fert-4',
  gardenId:GARDEN_C_ID,
  dateStr:'2026-11-16',
  type:'fertilizer',
  fertilizerType:'k2so4',
  productName:'K2SO4',
  amount:2.7,
  unit:'kg',
  dosage:'2.7 kg',
  purpose:'Bổ sung kali ít clo hạn chế tăng linh động Cd',
  notes:'Kali sunfat K₂SO₄ (SOP) · 0,3 kg/gốc hạn chế clo trên đất chua, tổng 2,7 kg',
  createdAt:GARDEN_C_DAYS[5],
  updatedAt:GARDEN_C_DAYS[5],
 },
];
export const GARDEN_C:Garden={
 id:GARDEN_C_ID,
 deviceId:'',
 name:'Vườn C',
 province:'Cần Thơ',
 district:'',
 ward:'',
 address:'',
 shape:'rectangle',
 cornerTopLeft:undefined,
 cornerTopRight:undefined,
 cornerBottomLeft:undefined,
 cornerBottomRight:undefined,
 centerLandmark:undefined,
 terrainFeatures:undefined,
 length:24,
 width:24,
 area:0.576,
 gridRows:3,
 gridCols:3,
 soilType:'Sét pha thịt',
 soilTexture:'silty_clay',
 limingHistory:{
  status:'applied',
  product:'Vôi Dolomite',
  appliedOn:'2026-10-25',
  amount:13.5,
  unit:'kg',
  amountPerTreeKg:1.5,
  ringInnerM:0.6,
  ringOuterM:1.8,
  mixDepthM:0.15,
  bulkDensityTPerM3:1.25,
  notes:'Rải đều vùng rễ dưới tán 1,5 kg/gốc (tổng 13,5 kg/9 cây) trước đợt đo 7 ngày, xới nhẹ và tưới ẩm',
 },
 crop:'Sầu riêng Ri6',
 age:6,
 waterSource:'Nước mặt kênh nội đồng',
 fertilizerType:'Hữu cơ & NPK theo giai đoạn',
 ph:Number((GARDEN_C_TREES.reduce((s,t)=>s+t.readings[6].ph,0)/GARDEN_C_TREES.length).toFixed(2)),
 ec:Number((GARDEN_C_TREES.reduce((s,t)=>s+t.readings[6].ec,0)/GARDEN_C_TREES.length).toFixed(3)),
 moisture:Number((GARDEN_C_TREES.reduce((s,t)=>s+t.readings[6].vwc,0)/GARDEN_C_TREES.length).toFixed(1)),
 temperature:Number((GARDEN_C_TREES.reduce((s,t)=>s+t.readings[6].temperature,0)/GARDEN_C_TREES.length).toFixed(1)),
 battery:0,
 online:false,
 hasVerifiedReading:false,
 lastUpdated:GARDEN_C_DAYS[6],
};
