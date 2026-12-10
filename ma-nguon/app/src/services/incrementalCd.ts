import { CD_MODEL, cdFromCRS, crsFromPH } from '../utils/cdResearchModel';
import { SOIL_TEXTURES } from '../config/soilParams';

export const INCREMENTAL_ALGORITHM = 'rls-log-residual-v1';
export interface IncrementalSample {
  sampleId:string; groupId:string; readingId:string; gardenId:string; role:'train'|'validation';
  ph:number; labCd:number; cdUnit:'µg/kg'; soilTexture:string;
  extractionMethod:string; analyticalMethod:string; labReportId:string;
  measuredAt:number; sampledAt:number; labVerified:true; sameSampleConfirmed:true;
  researchConsent:true; sensorSource:'device';
  cdFraction:'extractable'; massBasis:'dry_soil'; usedInBaselineCalibration:false;
}
export interface IncrementalStudy {
  schemaVersion:1; algorithm:typeof INCREMENTAL_ALGORITHM; baseVersion:string; status:'experimental';
  revision:number; samples:IncrementalSample[];
  model:{count:number; theta:[number,number]; covariance:[[number,number],[number,number]]};
}
export function createIncrementalStudy():IncrementalStudy {
  return {schemaVersion:1,algorithm:INCREMENTAL_ALGORITHM,baseVersion:CD_MODEL.version,status:'experimental',
    revision:0,samples:[],model:{count:0,theta:[0,0],covariance:[[1,0],[0,1]]}};
}
const textFields=['sampleId','groupId','readingId','gardenId','soilTexture','extractionMethod','analyticalMethod','labReportId'] as const;
function validateSample(value:unknown,now:number):IncrementalSample {
  if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Mỗi mẫu phải là một bản ghi.');
  const row=value as Record<string,unknown>;
  for(const key of textFields)if(typeof row[key]!=='string'||!row[key].trim()||row[key].length>300)throw new Error(`Thiếu hoặc sai trường ${key}.`);
  if(row.role!=='train'&&row.role!=='validation')throw new Error('Chọn mẫu học (train) hoặc đối chiếu (validation).');
  if(row.cdUnit!=='µg/kg')throw new Error('Chỉ nhận Cd linh động theo µg/kg đất khô; không tự đổi đơn vị.');
  if(row.cdFraction!=='extractable'||row.massBasis!=='dry_soil')throw new Error('Cần Cd chiết/linh động trên đất khô; không dùng Cd tổng số hoặc mẫu nền khác.');
  if(row.usedInBaselineCalibration!==false)throw new Error('Bộ thử này chưa nhận mẫu đã dùng xây dựng công thức gốc; không dùng lại 8 nhóm hiệu chỉnh để kiểm định.');
  if(typeof row.labCd!=='number'||!Number.isFinite(row.labCd)||row.labCd<=0)throw new Error('Cd lab phải là số dương định lượng được; không tự thay kết quả dưới giới hạn phát hiện bằng 0.');
  if(typeof row.ph!=='number'||!Number.isFinite(row.ph)||row.ph<CD_MODEL.phMin||row.ph>CD_MODEL.phMax)throw new Error('pH nằm ngoài miền hiệu chỉnh của mô hình hiện tại.');
  if(!SOIL_TEXTURES.some(texture=>texture.value!=='unknown'&&texture.value===row.soilTexture))throw new Error('Cần sa cấu USDA đã xác định; không suy từ tên đất hoặc pH.');
  for(const key of ['measuredAt','sampledAt'] as const)if(typeof row[key]!=='number'||!Number.isFinite(row[key])||row[key]<=0||row[key]>now)throw new Error(`Cần thời điểm ${key} hợp lệ, không ở tương lai.`);
  if(row.labVerified!==true||row.sameSampleConfirmed!==true||row.researchConsent!==true||row.sensorSource!=='device')throw new Error('Cần mẫu thiết bị thật đã ghép đúng phiếu lab, xác minh và có quyền dùng nghiên cứu.');
  return Object.fromEntries([...textFields,'role','ph','labCd','cdUnit','cdFraction','massBasis','usedInBaselineCalibration','measuredAt','sampledAt','labVerified','sameSampleConfirmed','researchConsent','sensorSource'].map(key=>[key,row[key]])) as unknown as IncrementalSample;
}
const feature=(ph:number)=>[1,(ph-(CD_MODEL.phMin+CD_MODEL.phMax)/2)/((CD_MODEL.phMax-CD_MODEL.phMin)/2)] as const;
const baseCd=(ph:number)=>{const crs=crsFromPH(ph);return crs===null?null:cdFromCRS(crs);};

/** RLS, forgetting factor 1, identity covariance / zero residual prior.
 * Learns log(lab Cd / baseline Cd); never modifies the baseline model or any reading.
 * These are algorithm initialization choices, not new scientific coefficients.
 */
export function appendIncrementalSamples(study:IncrementalStudy,values:unknown,now=Date.now()):IncrementalStudy {
  if(!Array.isArray(values)||!values.length||study.samples.length+values.length>10000)throw new Error('Cần từ 1 mẫu mới; tối đa 10.000 mẫu cho công cụ thử nghiệm cục bộ.');
  // Validate the whole batch before any update; failures do not partially learn.
  const incoming=values.map(value=>validateSample(value,now));
  const all=[...study.samples,...incoming];
  const ids=new Set<string>(),groups=new Set<string>(),readings=new Set<string>(),gardens=new Map<string,string>();
  const first=all[0];
  for(const row of all){
    if(row.soilTexture!==first.soilTexture||row.extractionMethod!==first.extractionMethod||row.analyticalMethod!==first.analyticalMethod)throw new Error('Mỗi mô hình chỉ dùng cùng sa cấu, phương pháp chiết và phân tích Cd. Hãy tạo bộ nghiên cứu riêng.');
    const group=`${row.gardenId}\0${row.groupId}`,reading=`${row.gardenId}\0${row.readingId}`;
    if(ids.has(row.sampleId)||groups.has(group)||readings.has(reading))throw new Error('Trùng mẫu, nhóm thí nghiệm hoặc số đo. Các lượt A/B của cùng mẫu không được học như mẫu độc lập.');
    ids.add(row.sampleId);groups.add(group);readings.add(reading);
    if(gardens.has(row.gardenId)&&gardens.get(row.gardenId)!==row.role)throw new Error('Một vườn không được vừa học vừa đối chiếu; cần giữ riêng vườn đối chiếu.');
    gardens.set(row.gardenId,row.role);
  }
  let {count}=study.model;
  const theta=[...study.model.theta] as [number,number];
  let covariance=study.model.covariance.map(row=>[...row]) as [[number,number],[number,number]];
  for(const row of incoming){
    if(row.role!=='train')continue;
    const x=feature(row.ph),target=Math.log(row.labCd/baseCd(row.ph)!);
    const px=[covariance[0][0]*x[0]+covariance[0][1]*x[1],covariance[1][0]*x[0]+covariance[1][1]*x[1]];
    const denominator=1+x[0]*px[0]+x[1]*px[1];
    const error=target-theta[0]*x[0]-theta[1]*x[1];
    theta[0]+=px[0]/denominator*error;theta[1]+=px[1]/denominator*error;
    covariance=covariance.map((line,i)=>line.map((value,j)=>value-px[i]*px[j]/denominator)) as typeof covariance;
    count++;
  }
  if(![...theta,...covariance.flat()].every(Number.isFinite))throw new Error('Cập nhật không ổn định về số học; giữ phiên bản trước.');
  return {...study,revision:all.length,samples:all,model:{count,theta,covariance}};
}
export function predictIncrementalCd(study:IncrementalStudy,ph:number){
  const baseline=Number.isFinite(ph)&&ph>=CD_MODEL.phMin&&ph<=CD_MODEL.phMax?baseCd(ph):null;
  const x=feature(ph);
  const candidate=baseline!==null&&study.model.count>0?baseline*Math.exp(study.model.theta[0]*x[0]+study.model.theta[1]*x[1]):null;
  return {baseline,candidate:candidate!==null&&Number.isFinite(candidate)&&candidate>0?candidate:null};
}
export function evaluateIncrementalStudy(study:IncrementalStudy){
  const rows=study.samples.filter(row=>row.role==='validation');
  if(!rows.length||!study.model.count)return {count:rows.length,baseline:null,candidate:null};
  const errors=rows.map(row=>{const prediction=predictIncrementalCd(study,row.ph);return {base:prediction.baseline!-row.labCd,next:prediction.candidate===null?null:prediction.candidate-row.labCd};});
  const metric=(values:number[])=>({mae:values.reduce((s,v)=>s+Math.abs(v),0)/values.length,rmse:Math.sqrt(values.reduce((s,v)=>s+v*v,0)/values.length)});
  return {count:rows.length,baseline:metric(errors.map(e=>e.base)),candidate:errors.some(e=>e.next===null)?null:metric(errors.map(e=>e.next!))};
}
/** Ignore imported coefficients. Rebuild from the validated source ledger. */
export function restoreIncrementalStudy(value:unknown,now=Date.now()):IncrementalStudy {
  const raw=value as Partial<IncrementalStudy>|null;
  if(!raw||raw.schemaVersion!==1||raw.algorithm!==INCREMENTAL_ALGORITHM||raw.baseVersion!==CD_MODEL.version||!Array.isArray(raw.samples))throw new Error('Tệp không đúng phiên bản nghiên cứu Incremental Learning.');
  return raw.samples.length?appendIncrementalSamples(createIncrementalStudy(),raw.samples,now):createIncrementalStudy();
}
