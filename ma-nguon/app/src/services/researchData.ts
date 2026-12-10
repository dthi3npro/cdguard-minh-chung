import { gardenStorage } from './gardenAccount';
import type { DetailedMeasurement } from './roomStorageService';
import type { MeasurementMetadata } from '../types';
import { calculateCRS, CRS_RULE_VERSION, evaluateReadingQuality, calculateCRSBreakdown } from '../utils/crsCalculator';
import { isRecordedFieldMeasurement } from './soilRuleAnalysis';

export const CALIBRATION_KEY = 'cdguard-research-calibrations-v1';
export const LAB_LINK_KEY = 'cdguard-research-lab-links-v1';
export const TREATMENTS = ['ĐC', 'V1', 'V2', 'M1', 'M2'] as const;
export type PotTreatment = typeof TREATMENTS[number];
export type LabMethod = 'ICP-MS' | 'AAS_GRAPHITE' | 'AAS';
export interface CalibrationPair { sensorPh: number; referencePh: number; sensorEc: number; referenceEc: number }
export interface CalibrationLog {
  id: string; gardenId: string; pointCode: string; deviceId: string; referenceInstrument: string;
  measuredAt: number; createdAt: number; pairs: CalibrationPair[]; notes: string;
}
export interface LabLink {
  cdTotalMgKg?: number; cdLabileCaCl2UgKg?: number; cdFruitMgKgFresh?: number;
  unit?: string; sampledAt?: string; belowLoq?: boolean;
  phMethod?: MeasurementMetadata['phMethod']; ecMethod?: MeasurementMetadata['ecMethod'];
  id: string; gardenId: string; measurementId: string; treeId: string; measuredAt: number;
  bagCode: string; treatment?: PotTreatment; experimentDay?: 0 | 7 | 14; potCode?: string;
  totalCdMgKg?: number; availableCdUgKg?: number; referencePh?: number; referenceEcDsM?: number;
  method?: LabMethod; labName?: string; reportCode?: string; labReportedOn?: string;
  createdAt: number; updatedAt: number;
}
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const str = (v: unknown, max = 300): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const date = (v: unknown) => finite(v) && v > 0 && v <= 8.64e15;
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const ph = (v: unknown) => finite(v) && v >= 0 && v <= 14;
const nonnegative = (v: unknown) => finite(v) && v >= 0;
export function validCalibration(value: unknown): value is CalibrationLog {
  if (!object(value)) return false;
  return ['id', 'gardenId', 'pointCode', 'deviceId', 'referenceInstrument'].every(k => str(value[k]))
    && date(value.measuredAt) && date(value.createdAt) && typeof value.notes === 'string' && value.notes.length <= 4000
    && Array.isArray(value.pairs) && value.pairs.length === 3 && value.pairs.every(p => object(p)
      && ph(p.sensorPh) && ph(p.referencePh) && nonnegative(p.sensorEc) && nonnegative(p.referenceEc))
    && !!pairedStats((value.pairs as unknown as CalibrationPair[]).map(p => ({ sensor: p.sensorEc, reference: p.referenceEc })));
}
export function validLabLink(value: unknown): value is LabLink {
  if (!object(value)) return false;
  if (!['id', 'gardenId', 'measurementId', 'treeId', 'bagCode'].every(k => str(value[k], 500))
    || !date(value.measuredAt) || !date(value.createdAt) || !date(value.updatedAt)) return false;
  if (value.treatment !== undefined && !TREATMENTS.includes(value.treatment as PotTreatment)) return false;
  if (value.experimentDay !== undefined && ![0, 7, 14].includes(value.experimentDay as number)) return false;
  if ((value.treatment !== undefined || value.experimentDay !== undefined || value.potCode !== undefined)
    && (value.treatment === undefined || value.experimentDay === undefined || !str(value.potCode))) return false;
  if (value.method !== undefined && !['ICP-MS', 'AAS_GRAPHITE','AAS'].includes(value.method as string)) return false;
  for (const key of ['totalCdMgKg', 'availableCdUgKg', 'referenceEcDsM','cdTotalMgKg','cdLabileCaCl2UgKg','cdFruitMgKgFresh']) if (value[key] !== undefined && !nonnegative(value[key])) return false;
  if(value.belowLoq!==undefined&&typeof value.belowLoq!=='boolean')return false;
  if(value.sampledAt!==undefined&&(typeof value.sampledAt!=='string'||!Number.isFinite(Date.parse(value.sampledAt))))return false;
  if(value.unit!==undefined&&(typeof value.unit!=='string'||value.unit.length>200))return false;
  if(value.phMethod!==undefined&&!['probe_direct','water_1_5','cacl2_0_01M'].includes(String(value.phMethod)))return false;
  if(value.ecMethod!==undefined&&!['bulk_probe','saturated_paste_ECe','irrigation_water'].includes(String(value.ecMethod)))return false;
  if (value.referencePh !== undefined && !ph(value.referencePh)) return false;
  for (const key of ['labName', 'reportCode']) if (value[key] !== undefined && !str(value[key])) return false;
  if (value.labReportedOn !== undefined) {
    if (typeof value.labReportedOn !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value.labReportedOn)) return false;
    const parsed = Date.parse(`${value.labReportedOn}T00:00:00Z`);
    if (!Number.isFinite(parsed) || new Date(parsed).toISOString().slice(0, 10) !== value.labReportedOn) return false;
  }
  return true;
}
function read<T>(key: string, validate: (value: unknown) => value is T): T[] {
  const raw = gardenStorage.getItem(key);
  if (!raw) return [];
  const rows: unknown = JSON.parse(raw);
  if (!Array.isArray(rows) || !rows.every(validate)) throw new Error('Hồ sơ nghiên cứu trên máy chưa hợp lệ. Hãy giữ bản sao để kiểm tra, chưa ghi đè dữ liệu.');
  return rows;
}
export const getCalibrations = (gardenId: string) => read(CALIBRATION_KEY, validCalibration).filter(row => row.gardenId === gardenId);
export const getLabLinks = (gardenId: string) => read(LAB_LINK_KEY, validLabLink).filter(row => row.gardenId === gardenId);
function write(key: string, rows: unknown[]) {
  gardenStorage.setItem(key, JSON.stringify(rows));
  window.dispatchEvent(new Event('cdguard:research-changed'));
}
export function saveCalibration(log: Omit<CalibrationLog, 'id' | 'createdAt'>): CalibrationLog {
  const row = { ...log, id: crypto.randomUUID(), createdAt: Date.now() };
  if (!validCalibration(row)) throw new Error('Điền mã điểm, máy tham chiếu và đủ 3 cặp pH/EC hợp lệ. EC dùng dS/m; pH từ 0 đến 14.');
  write(CALIBRATION_KEY, [...read(CALIBRATION_KEY, validCalibration), row]); return row;
}
export function saveLabLink(record: DetailedMeasurement, input: Omit<LabLink, 'id' | 'gardenId' | 'measurementId' | 'treeId' | 'measuredAt' | 'createdAt' | 'updatedAt'>): LabLink {
  if (record.simulated || !str(record.id, 500) || !date(record.timestamp)) throw new Error('Chỉ ghép nhãn cho bản ghi đo có ngày giờ gốc, không phải mẫu mô phỏng.');
  const all = read(LAB_LINK_KEY, validLabLink);
  const prior = all.find(row => row.gardenId === record.gardenId && row.measurementId === record.id);
  if (prior && (prior.treeId !== record.spotId || prior.measuredAt !== record.timestamp)) throw new Error('Mã bản ghi đã liên kết với cây hoặc giờ đo khác. Hãy kiểm tra trước khi ghép.');
  const now = Date.now();
  const row: LabLink = { ...input, id: prior?.id ?? crypto.randomUUID(), gardenId: record.gardenId,
    measurementId: record.id, treeId: record.spotId, measuredAt: record.timestamp, createdAt: prior?.createdAt ?? now, updatedAt: now };
  if (!validLabLink(row)) throw new Error('Kiểm tra mã túi mẫu, đơn vị và kết quả xét nghiệm. Thí nghiệm chậu cần đủ mã chậu, nghiệm thức và ngày 0/7/14.');
  write(LAB_LINK_KEY, [...all.filter(item => item.id !== row.id), row]); return row;
}

/** Errors are sensor minus reference. SD is the sample SD of paired errors (n−1). */
export function pairedStats(pairs: { sensor: number; reference: number }[]) {
  if (!pairs.length || pairs.some(p => !finite(p.sensor) || !finite(p.reference))) return null;
  const errors = pairs.map(p => p.sensor - p.reference);
  const bias = errors.reduce((s, e) => s + e, 0) / errors.length;
  const mae = errors.reduce((s, e) => s + Math.abs(e), 0) / errors.length;
  const sd = errors.length > 1 ? Math.sqrt(errors.reduce((s, e) => s + (e - bias) ** 2, 0) / (errors.length - 1)) : null;
  if (!Number.isFinite(bias) || !Number.isFinite(mae) || (sd !== null && !Number.isFinite(sd))) return null;
  return { n: errors.length, bias, mae, sd, maxAbsError: Math.max(...errors.map(Math.abs)),
    // Tiny representation errors at exactly 0.3 must not change the boundary decision.
    allWithinPhTolerance: errors.every(e => Math.abs(e) <= 0.3 + 1e-12) };
}
export const RESEARCH_COLUMNS = ['garden_id', 'tree_id', 'record_id', 'bag_code', 'pot_code', 'treatment', 'experiment_day',
  'measured_at_original', 'saved_on_device_at', 'saved_on_firebase_at', 'measurement_source', 'imported_from_backup', 'ph_sensor', 'ec_sensor_ds_m', 'moisture_pct', 'soil_temp_c',
  'crs_original', 'crs_original_version', 'crs_recalculated', 'crs_recalculated_version', 'ph_points', 'ec_points', 'moisture_points', 'interaction_points',
  'corner', 'site_context', 'quality_flags', 'suspect_reading', 'simulated', 'total_cd_mg_kg', 'available_cd_cacl2_0_01m_ug_kg',
  'ph_reference', 'ec_reference_ds_m', 'lab_method', 'lab_name', 'lab_report_code', 'lab_reported_on', 'baseline_ph_lt_5_5',
  'internal_crs_ge_50', 'lab_link_created_at', 'lab_link_updated_at','cd_total_mg_kg','cd_labile_cacl2_ug_kg','cd_fruit_mg_kg_fresh','sampled_at','below_loq','ph_method','ec_method'] as const;
const iso = (v?: number) => date(v) ? new Date(v!).toISOString() : '';
// Quote cells and neutralize spreadsheet formulas in user-entered names/codes.
const csvCell = (v: unknown) => {
  const cell = typeof v === 'string' ? v.replace(/^[\s]*[=+@\-]/, "'$&") : String(v ?? '');
  return `"${cell.replace(/"/g, '""')}"`;
};
export function calibrationCsv(logs: CalibrationLog[]) {
  const header = ['garden_id', 'point_code', 'device_id', 'reference_instrument', 'measured_at', 'logged_at', 'replicate',
    'ph_sensor', 'ph_reference', 'ec_sensor_ds_m', 'ec_reference_ds_m', 'bias_ph', 'mae_ph', 'sd_ph', 'max_abs_ph', 'h1_all_pairs_within_0_3',
    'bias_ec_ds_m', 'mae_ec_ds_m', 'sd_ec_ds_m', 'notes'];
  const rows = logs.flatMap(log => {
    const p = pairedStats(log.pairs.map(row => ({ sensor: row.sensorPh, reference: row.referencePh })))!;
    const e = pairedStats(log.pairs.map(row => ({ sensor: row.sensorEc, reference: row.referenceEc })))!;
    return log.pairs.map((row, i) => [log.gardenId, log.pointCode, log.deviceId, log.referenceInstrument, iso(log.measuredAt), iso(log.createdAt), i + 1,
      row.sensorPh, row.referencePh, row.sensorEc, row.referenceEc, p.bias, p.mae, p.sd, p.maxAbsError, p.allWithinPhTolerance, e.bias, e.mae, e.sd, log.notes]);
  });
  return '\uFEFF' + [header, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n');
}
export function researchCsv(records: DetailedMeasurement[], labels: LabLink[]) {
  const indexed = new Map(labels.map(l => [JSON.stringify([l.gardenId, l.treeId, l.measurementId, l.measuredAt]), l]));
  const rows = records.map(r => {
    const lab = indexed.get(JSON.stringify([r.gardenId, r.spotId, r.id, r.timestamp]));
    const q = evaluateReadingQuality(r), b = r.crs == null ? null : calculateCRSBreakdown(r.ph, r.ec, r.moisture, r.temperature);
    const source = r.simulated ? 'simulation' : isRecordedFieldMeasurement(r.gardenId, r.id) ? 'field_transcribed' : r.deviceId ? 'device_tagged' : 'unlabeled';
    return [r.gardenId, r.spotId, r.id, lab?.bagCode, lab?.potCode, lab?.treatment, lab?.experimentDay, iso(r.timestamp), iso(r.savedAt), iso(r.firebaseSavedAt), source, r.importedFromBackup ?? false,
      r.ph, r.ec, r.moisture, r.temperature, r.crs, r.crsVersion, b?.score, b ? CRS_RULE_VERSION : '',
      b?.phPoints, b?.ecPoints, b?.moisturePoints, b?.interactionPoints, r.corner, r.siteContext, q.qualityFlags.join('|'), q.isSuspectReading, r.simulated ?? '',
      lab?.totalCdMgKg, lab?.availableCdUgKg, lab?.referencePh, lab?.referenceEcDsM, lab?.method, lab?.labName, lab?.reportCode, lab?.labReportedOn,
      b ? r.ph < 5.5 : '', b ? b.score >= 50 : '', iso(lab?.createdAt), iso(lab?.updatedAt),lab?.cdTotalMgKg??lab?.totalCdMgKg,lab?.cdLabileCaCl2UgKg??lab?.availableCdUgKg,lab?.cdFruitMgKgFresh,lab?.sampledAt,lab?.belowLoq,r.phMethod,r.ecMethod];
  });
  return '\uFEFF' + [RESEARCH_COLUMNS, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n');
}
