import { SENSOR_PH_RANGE, MODEL_PH_DOMAIN } from '../config/phRanges';
export { SENSOR_PH_RANGE, MODEL_PH_DOMAIN, CHART_PH_DOMAIN } from '../config/phRanges';
/**
 * CRS theo pH, nhánh không vôi (L = 0) của công thức CRS trong slide KHKT 26/10/2026 và file
 * "CDGUARD_CRS_gop_3_phuong_phap": CRS = 100·((pH − p0)/s)^(−b); Cd = CRS·C_ref/100.
 * Khớp trên 8 mẫu đất phèn hoạt động, sa cấu sét pha thịt (Cd hòa tan đo AAS, µg/kg).
 * Chưa kiểm định độc lập. Nhánh có vôi dùng đúng trục L của workbook trong phân tích thí nghiệm riêng.
 */
export const CD_MODEL = {
  version: 'cd-ph-power-v3-20261026', p0: 4.04972, scale: 0.39528, exponent: 1.04905,
  cRef: 4.15625, cdUnit: 'µg/kg',
  cdUnitNote: 'Cd hòa tan, µg/kg đất khô, theo thí nghiệm AAS 8 mẫu',
  phMin: MODEL_PH_DOMAIN[0], phMax: MODEL_PH_DOMAIN[1],
} as const;
export const CRS_LIME_MODEL = {
  version: 'cd-ph-lime-power-khkt-v1',
  maxDosePer20g: 0.96,
  axisFactor: 125,
  limeOffset: 0.40985,
  limeExponent: 0.47414,
  phGain: 3.38412,
  halfSaturation: 12.37517,
} as const;
/** Older research versions. Their saved numbers stay as stored; they are never recalculated in place. */
export const LEGACY_CD_MODEL_VERSIONS = ['cd-cacl2-measured-v2-20261025'] as const;
export const isCdResearchVersion = (version: unknown) =>
  version === CD_MODEL.version || (LEGACY_CD_MODEL_VERSIONS as readonly unknown[]).includes(version);
export const CRS_ILLUSTRATION = 'CRS = 100 tại đất đối chứng chưa bón vôi. Phân mức là tương đối, chưa phải ngưỡng an toàn cho cây hoặc quả.';
export type LimeUnit = 'g/20g' | 'g/kg';
export type ResearchMode = 'measured' | 'lime';
export interface CdResearchInput {
  mode: ResearchMode; phMeasured: number | null; measuredAt: number | null; source: string;
  gardenId: string; treeId: string | null; measurementId: string | null;
  soilTexture: string; clayPercent?: number | null;
  soilContext?: import('../services/measurementSoilContext').MeasurementSoilContext|null;
  researchSource?: {datasetId:string;groupId:string;replicate:string;phCell:string;fileSHA256:string};
  limeAmount: number | null; limeUnit: LimeUnit | null;
  confirmedZero: boolean; sameExperimentalConditions: boolean;
  sensors?: {ec: number; moisture: number; temperature: number};
  limingL?: number | null;
  limeSelectionNote?: string;
}
export interface CdResearchResult {
  version: string; calculatedAt: number; input: CdResearchInput; cRef: number; cdUnit: string;
  status: 'missing' | 'outside' | 'research'; reasons: string[]; L: number | null;
  phUsed: number | null; crsRaw: number | null; crsDisplay: number | null; cPred: number | null;
  phExtrapolated: boolean; band: ReturnType<typeof crsResearchBand>;
}
export function limeToL(amount: number | null, unit: string | null): number | null {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) return null;
  return unit === 'g/20g' ? amount : unit === 'g/kg' ? amount / 50 : null;
}
/** Archived v1 equation for old slide exports only. Never used by the current app calculator. */
export const phFromLime = (L: number) => 4.442240 + 0.787272 * Math.log1p(L / 0.015);
/** Workbook axis, not a conversion of the recorded field application rate. */
export function experimentalL(doseGPer20g: number): number | null {
  return Number.isFinite(doseGPer20g) && doseGPer20g >= 0 && doseGPer20g <= CRS_LIME_MODEL.maxDosePer20g
    ? doseGPer20g * CRS_LIME_MODEL.axisFactor : null;
}

/** Raw CRS(pH, L) from the KHKT report. The display clamp does not enter the equation. */
export function crsFromPhAndL(ph: number, L: number): number | null {
  if (!Number.isFinite(ph) || ph <= CD_MODEL.p0 || !Number.isFinite(L) || L < 0) return null;
  const shiftedPh = ph - CD_MODEL.p0;
  if (L === 0) return 100 * (shiftedPh / CD_MODEL.scale) ** (-CD_MODEL.exponent);

  const { limeOffset, limeExponent, phGain, halfSaturation } = CRS_LIME_MODEL;
  const multiplier = 100 * ((L + limeOffset) / limeOffset) ** (-limeExponent);
  const phScale = CD_MODEL.scale + phGain * L / (halfSaturation + L);
  const raw = multiplier * (shiftedPh / phScale) ** (-CD_MODEL.exponent);
  return Number.isFinite(raw) ? raw : null;
}

export const crsFromPH = (ph: number) => crsFromPhAndL(ph, 0);
/** Cd from raw CRS: CRS × C_ref / 100 (C_ref = Cd of the unlimed control). */
export const cdFromCRS = (raw: number, cRef = CD_MODEL.cRef as number) => raw * cRef / 100;
/** Inverse of cdFromCRS for comparing a lab Cd value on the CRS scale. */
export function crsReference(cd: number, cRef: number, unitsMatch: boolean): number | null {
  return unitsMatch && Number.isFinite(cd) && cd > 0 && Number.isFinite(cRef) && cRef > 0 ? 100 * cd / cRef : null;
}
export function crsResearchBand(raw: number | null) {
  if (raw === null || !Number.isFinite(raw)) return {label:'Chưa tính',color:'#64748b',advice:'Bổ sung dữ liệu đầu vào.'};
  if (raw < 0 || raw > 100) return {label:'Ngoài thang mô hình',color:'#64748b',advice:'Đối chiếu phạm vi mô hình, chưa diễn giải theo màu.'};
  if (raw < 25) return {label:'Chỉ số thấp',color:'#15803d',advice:'Giữ mức thấp: không bón thêm vôi, duy trì hữu cơ và phân ít làm chua.'};
  if (raw < 50) return {label:'Chỉ số vừa',color:'#a16207',advice:'Nâng pH nhẹ: vôi mức thấp và hữu cơ theo mục Giải pháp.'};
  if (raw < 75) return {label:'Chỉ số cao',color:'#c2410c',advice:'Nâng pH rõ: vôi mức giữa và hữu cơ theo mục Giải pháp.'};
  return {label:'Chỉ số rất cao',color:'#b91c1c',advice:'Ưu tiên cao: vôi mức cao và hữu cơ, làm nhiều mùa theo mục Giải pháp.'};
}
/** Caller injects calculation time; no clock, storage, sensor or network reads here. */
export function calculateCdResearch(input: CdResearchInput, now: number): CdResearchResult {
  const reasons: string[] = [];
  const activeL = input.mode === 'measured' && typeof input.limingL === 'number' && Number.isFinite(input.limingL) && input.limingL > 0 ? input.limingL : null;
  let phUsed: number | null = null;
  let status: CdResearchResult['status'] = 'research';
  if (input.mode === 'measured') {
    if (input.phMeasured === null || !Number.isFinite(input.phMeasured)) reasons.push('Thiếu pH thực đo hợp lệ.');
    else if (input.phMeasured < SENSOR_PH_RANGE[0] || input.phMeasured > SENSOR_PH_RANGE[1]) reasons.push('pH ngoài dải cảm biến 0–14.');
    const laboratorySource=input.researchSource?.datasetId==='fpt-cd-experiment-v1'&&!!input.researchSource.phCell&&!!input.researchSource.fileSHA256;
    if ((!laboratorySource&&(input.measuredAt === null || !Number.isFinite(input.measuredAt) || input.measuredAt <= 0)) || !input.source.trim()) reasons.push('Thiếu thời điểm đo hoặc nguồn dữ liệu để gắn kết quả với lần đo.');
    if (!reasons.length) phUsed = input.phMeasured;
  } else {
    reasons.push('Đã bỏ chế độ mô phỏng. Chỉ tính kết quả mới từ pH thực đo.');
  }
  if (phUsed === null) status = 'missing';
  const phExtrapolated = phUsed !== null && (phUsed < CD_MODEL.phMin || phUsed > CD_MODEL.phMax);
  if (phExtrapolated) { status = 'outside'; reasons.push('pH ngoài miền hiệu chuẩn mô hình 4,445–7,565.'); }
  const L = phUsed === null ? null : activeL;
  const raw = phUsed === null ? null : L !== null ? crsFromPhAndL(phUsed, L) : crsFromPH(phUsed);
  if (phUsed !== null && raw === null) reasons.push('pH ≤ 4,05: ngoài miền xác định của hàm CRS, không tính được CRS/Cd.');
  if (raw !== null && (raw < 0 || raw > 100)) {status = 'outside'; reasons.push('CRS ngoài thang mô hình 0–100.');}
  return {version:CD_MODEL.version,calculatedAt:now,input:structuredClone(input),cRef:CD_MODEL.cRef,cdUnit:CD_MODEL.cdUnit,
    status,reasons,L,phUsed,crsRaw:raw,crsDisplay:raw === null ? null : Math.max(0,Math.min(100,raw)),
    cPred:raw === null ? null : cdFromCRS(raw),phExtrapolated,band:crsResearchBand(raw)};
}
/** Eight calibration groups, never inserted into garden or sensor storage. */
export const CD_RESEARCH_SAMPLES = [
  [0,4.445,4.1562500000],[0.015,4.865,1.8167613636],[0.030,5.190,1.4687500000],
  [0.060,5.910,0.8821022727],[0.120,6.240,0.7798295455],[0.240,6.730,0.6867897727],
  [0.480,7.270,0.3579545455],[0.960,7.565,0.1860795455],
].map(([L,phMeasured,cMeasured])=>{const crs=crsFromPH(phMeasured)!;return {L,phMeasured,cMeasured,crs,cPred:cdFromCRS(crs)};});
/** In-sample error on the same 8 groups used to fit the curve. Not an independent validation. */
export function calibrationFit() {
  const samples=CD_RESEARCH_SAMPLES,n=samples.length;
  return {n,
    mae:samples.reduce((s,r)=>s+Math.abs(r.cPred-r.cMeasured),0)/n,
    rmse:Math.sqrt(samples.reduce((s,r)=>s+(r.cPred-r.cMeasured)**2,0)/n),
    mape:100*samples.reduce((s,r)=>s+Math.abs((r.cPred-r.cMeasured)/r.cMeasured),0)/n};
}
