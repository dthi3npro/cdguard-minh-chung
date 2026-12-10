import { calculateLimingRing, type LimingRingInput } from '../utils/limingRing';
import { CRS_LIME_MODEL } from '../utils/cdResearchModel';

export const DEFAULT_LIME_PERSISTENCE_DAYS = 180;
export const MAX_FIELD_LIME_DENSITY = 0.035;

export interface GardenLimingHistory extends LimingRingInput {
  scope?: 'garden_shared' | 'tree_override';
  status: 'unknown' | 'never' | 'applied';
  product?: string; appliedOn?: string; amount?: number | null; unit?: 'kg' | 'g' | null; notes?: string;
  soilTilled?: boolean | null;
  persistenceDays?: number | null;
}
/** Explicit supported fields only; no inferred kg or dropped remote legacy fields. */
export function gardenLimingPatch(value:GardenLimingHistory){
  return Object.fromEntries(['status','product','appliedOn','amount','unit','notes','amountPerTreeKg','ringInnerM','ringOuterM','mixDepthM','bulkDensityTPerM3','soilTilled','persistenceDays'].filter(key=>Object.hasOwn(value,key)).map(key=>[key,(value as unknown as Record<string,unknown>)[key]]));
}
export function normalizeLimingHistory(value: unknown): GardenLimingHistory {
  if (!value || typeof value !== 'object') return { status: 'unknown' };
  const row = value as Record<string, unknown>;
  const status = row.status === 'never' || row.status === 'applied' ? row.status : 'unknown';
  if (status !== 'applied') return { status };
  const ring: LimingRingInput = {};
  for (const key of ['amountPerTreeKg','ringInnerM','ringOuterM','mixDepthM','bulkDensityTPerM3'] as const) {
    if (Object.hasOwn(row,key)) ring[key] = typeof row[key] === 'number' && Number.isFinite(row[key]) ? row[key] : null;
  }
  const extra: Pick<GardenLimingHistory, 'soilTilled' | 'persistenceDays'> = {};
  if (Object.hasOwn(row, 'soilTilled')) extra.soilTilled = typeof row.soilTilled === 'boolean' ? row.soilTilled : null;
  if (Object.hasOwn(row, 'persistenceDays')) {
    extra.persistenceDays = typeof row.persistenceDays === 'number' && Number.isFinite(row.persistenceDays) && row.persistenceDays >= 30 && row.persistenceDays <= 365
      ? Math.round(row.persistenceDays) : null;
  }
  return { status, ...ring, ...extra, product: typeof row.product === 'string' ? row.product.slice(0, 200) : '',
    appliedOn: typeof row.appliedOn === 'string' ? row.appliedOn : '',
    amount: typeof row.amount === 'number' && Number.isFinite(row.amount) && row.amount > 0 ? row.amount : null,
    unit: row.unit === 'g' || row.unit === 'kg' ? row.unit : undefined, notes: typeof row.notes === 'string' ? row.notes.slice(0, 4000) : '' };
}
export function limingDaysElapsed(value: unknown, now = Date.now()): number | null {
  const history = normalizeLimingHistory(value);
  if (history.status !== 'applied') return null;
  const day = history.appliedOn || '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const at = Date.parse(`${day}T00:00:00Z`);
  if (!Number.isFinite(at) || new Date(at).toISOString().slice(0, 10) !== day) return null;
  const today = new Date(now).toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
  const days = Math.floor((Date.parse(`${today}T00:00:00Z`) - at) / 86400000);
  return days >= 0 ? days : null;
}

export interface LimeCrsSelection {
  applied: boolean;
  daysElapsed: number | null;
  persistenceDays: number;
  stillPersists: boolean;
  soilTilled: boolean | null;
  gramsPerCm2: number | null;
  gramsPerCm3: number | null;
  limeL: number | null;
  overExperimentMax: boolean;
  formulaBranch: 'ph_and_lime' | 'ph_only';
  statusLabel: string;
  reason: string;
}

/** Evaluates lime persistence from applied date + surface/tilled conversion (g/cm² → g/cm³) to choose CRS branch. */
export function evaluateGardenLimeCrsPersistence(value: unknown, now = Date.now()): LimeCrsSelection {
  const history = normalizeLimingHistory(value);
  const persistenceDays = typeof history.persistenceDays === 'number' && Number.isFinite(history.persistenceDays) && history.persistenceDays > 0
    ? history.persistenceDays : DEFAULT_LIME_PERSISTENCE_DAYS;
  const daysElapsed = limingDaysElapsed(history, now);
  const soilTilled = typeof history.soilTilled === 'boolean' ? history.soilTilled : null;
  const ring = calculateLimingRing(history);
  const gramsPerCm2 = ring.gramsPerCm2;
  const gramsPerCm3 = soilTilled === false ? null : ring.gramsPerCm3;
  if (history.status !== 'applied') {
    return {
      applied: false, daysElapsed: null, persistenceDays, stillPersists: false, soilTilled: null,
      gramsPerCm2: null, gramsPerCm3: null, limeL: null, overExperimentMax: false, formulaBranch: 'ph_only',
      statusLabel: history.status === 'never' ? 'Chưa bón vôi · dùng CRS theo pH' : 'Chưa rõ lịch sử vôi · dùng CRS theo pH',
      reason: 'Chưa có dữ liệu bón vôi còn tồn lưu dưới đất → hệ thống chọn công thức CRS theo pH (L = 0).',
    };
  }
  if (daysElapsed === null) {
    return {
      applied: true, daysElapsed: null, persistenceDays, stillPersists: false, soilTilled,
      gramsPerCm2, gramsPerCm3, limeL: null, overExperimentMax: false, formulaBranch: 'ph_only',
      statusLabel: 'Thiếu ngày bón hợp lệ · dùng CRS theo pH',
      reason: 'Chưa ghi ngày bón hợp lệ nên chưa tính được vôi còn tồn lưu dưới đất → tạm chọn công thức CRS theo pH (L = 0).',
    };
  }
  const stillPersists = daysElapsed <= persistenceDays;
  if (!stillPersists) {
    return {
      applied: true, daysElapsed, persistenceDays, stillPersists: false, soilTilled,
      gramsPerCm2, gramsPerCm3, limeL: null, overExperimentMax: false, formulaBranch: 'ph_only',
      statusLabel: `Đã bón ${daysElapsed} ngày (> ${persistenceDays} ngày) · hết ngưỡng tồn lưu`,
      reason: `Thời gian từ lúc bón (${daysElapsed} ngày) đã vượt ngưỡng ${persistenceDays} ngày → vôi không còn tồn lưu đủ để tính nhánh có vôi → chọn công thức CRS theo pH (L = 0).`,
    };
  }
  if (soilTilled === false) {
    return {
      applied: true, daysElapsed, persistenceDays, stillPersists: true, soilTilled,
      gramsPerCm2, gramsPerCm3: null, limeL: null, overExperimentMax: false, formulaBranch: 'ph_only',
      statusLabel: `Còn trong ${persistenceDays} ngày · ${soilTilled === false ? 'chỉ rải mặt (không xới)' : 'chưa ghi có xới đất'}`,
      reason: `Đã bón ${daysElapsed}/${persistenceDays} ngày nhưng ${soilTilled === false ? 'chỉ rải mặt, chưa xới trộn xuống tầng đất' : 'chưa xác nhận có xới đất hay không'} → chưa có lượng g vôi/cm³ trộn đất → chọn công thức CRS theo pH (L = 0).`,
    };
  }
  if (gramsPerCm3 === null || gramsPerCm3 <= 0 || gramsPerCm3 > MAX_FIELD_LIME_DENSITY) {
    const overExperimentMax = gramsPerCm3 !== null && gramsPerCm3 > MAX_FIELD_LIME_DENSITY;
    return {
      applied: true, daysElapsed, persistenceDays, stillPersists: true, soilTilled,
      gramsPerCm2, gramsPerCm3, limeL: null, overExperimentMax, formulaBranch: 'ph_only',
      statusLabel: overExperimentMax ? 'Mật độ vượt miền 0,035 g/cm³ · dùng CRS theo pH' : 'Thiếu số liệu tính mật độ · dùng CRS theo pH',
      reason: overExperimentMax ? 'Đối chiếu lượng vôi, vòng rải và độ sâu đã ghi.' : 'Cần đủ lượng kg/gốc, vòng bón và độ sâu đã xới để tính mật độ.',
    };
  }
  const dosePer20Cm3 = gramsPerCm3 * 20;
  const overExperimentMax = dosePer20Cm3 > CRS_LIME_MODEL.maxDosePer20g;
  const limeL = dosePer20Cm3 * CRS_LIME_MODEL.axisFactor;
  return {
    applied: true, daysElapsed, persistenceDays, stillPersists: true, soilTilled,
    gramsPerCm2, gramsPerCm3, limeL, overExperimentMax, formulaBranch: 'ph_and_lime',
    statusLabel: `Vôi còn tồn lưu (${daysElapsed}/${persistenceDays} ngày) · chọn CRS có vôi`,
    reason: `Đã bón ${daysElapsed} ngày (≤ ${persistenceDays} ngày), có xới trộn đạt ${gramsPerCm3.toLocaleString('vi-VN', { maximumFractionDigits: 5 })} g vôi/cm³ → chọn công thức CRS kết hợp pH + vôi (L = ${limeL.toLocaleString('vi-VN', { maximumFractionDigits: 3 })}).`,
  };
}
/** Elapsed calendar days only; this does not estimate lime effectiveness. */
export function limingElapsed(value: unknown, now = Date.now()): string {
  const history = normalizeLimingHistory(value);
  if (history.status === 'never') return 'Chưa bón vôi';
  if (history.status !== 'applied') return 'Chưa ghi nhận việc bón vôi';
  const day = history.appliedOn || '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return 'Đã bón vôi · chưa ghi ngày bón';
  const at = Date.parse(`${day}T00:00:00Z`);
  if (!Number.isFinite(at) || new Date(at).toISOString().slice(0, 10) !== day) return 'Ngày bón chưa hợp lệ';
  const today = new Date(now).toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });
  const days = Math.floor((Date.parse(`${today}T00:00:00Z`) - at) / 86400000);
  return days < 0 ? 'Ngày bón nằm trong tương lai · hãy kiểm tra lại' : days === 0 ? 'Đã bón vôi hôm nay' : `Đã bón vôi cách đây ${days} ngày`;
}
export function limingSummary(value: unknown): string {
  const history = normalizeLimingHistory(value);
  if (history.status === 'unknown') return 'Chưa ghi lịch sử bón vôi';
  if (history.status === 'never') return 'Người dùng ghi nhận chưa bón vôi';
  const tillage = history.soilTilled === true ? 'có xới trộn đất' : history.soilTilled === false ? 'rải mặt (không xới)' : '';
  return [history.product || 'Đã bón vôi, chưa ghi loại', history.amount === null ? (history.amountPerTreeKg != null ? '' : 'chưa ghi lượng') : `${history.amount} ${history.unit||'(chưa ghi đơn vị)'}`,
    history.appliedOn || 'chưa ghi ngày',
    history.amountPerTreeKg != null ? `${history.amountPerTreeKg} kg/gốc (chung cả vườn)` : '',
    history.ringInnerM != null && history.ringOuterM != null ? `vòng bón ${history.ringInnerM}–${history.ringOuterM} m từ gốc` : '',
    tillage, history.notes].filter(Boolean).join(' · ');
}
