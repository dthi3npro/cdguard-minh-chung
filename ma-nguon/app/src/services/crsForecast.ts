import type { Garden } from '../types';
import type { DetailedMeasurement } from './roomStorageService';
import { aggregateCornerReadings } from './treeCornerAggregate';
import { readingPhIndex } from './phIndex';
import { normalizeLimingHistory, evaluateGardenLimeCrsPersistence } from './gardenLiming';
import { crsFromPhAndL, CD_MODEL } from '../utils/cdResearchModel';

/**
 * Dự báo CRS theo thời gian cho một cây – KỊCH BẢN, chưa kiểm định ngoài vườn.
 * pH(t) = pH_nền − a·t + ΔpH·(1 − e^(−t/τ))·e^(−k·t)   (t tính bằng ngày kể từ ngày bón vôi)
 * CRS(t) = CRS v3 (cd-ph-power-v3) tại pH(t); hệ số lấy từ tài liệu dự án "CRS theo thời gian" (19/10/2026):
 *   τ = 14/3 ngày (vôi phản ứng ~95% sau 14 ngày), k = 0,4/năm (tác dụng vôi giảm dần), a = 0,03 pH/năm (đất tự chua).
 * ΔpH không đoán: chỉ ước lượng từ số đo thật của chính cây sau ngày bón (bình phương tối thiểu, tuyến tính theo ΔpH).
 * Không ước lượng Cd trong quả, không suy liều vôi.
 */
export const FORECAST_MODEL = { version: 'crs-time-scenario-v1', tauDays: 14 / 3, kPerDay: 0.4 / 365, aPerDay: 0.03 / 365, targetPh: 5.53 } as const;
const DAY = 86_400_000;
const SESSION_GAP = 3 * DAY;

export interface TreeSession { at: number; ph: number; used: number }
/** Gom lần đo thành phiên (cách nhau > 3 ngày), mỗi phiên lấy pH đại diện 4 góc sau lọc. */
export function treeSessions(garden: Garden, treeId: string, records: DetailedMeasurement[], now = Date.now()): TreeSession[] {
  const rows = records.filter(r => r.spotId === treeId && r.gardenId === garden.id && readingPhIndex(garden, r, now).analysis?.phUsed != null)
    .sort((a, b) => a.timestamp - b.timestamp);
  const groups: DetailedMeasurement[][] = [];
  for (const r of rows) {
    const g = groups[groups.length - 1];
    if (g && r.timestamp - g[g.length - 1].timestamp <= SESSION_GAP) g.push(r); else groups.push([r]);
  }
  return groups.flatMap(g => {
    const a = aggregateCornerReadings(g, Infinity);
    return a.representativePh === null ? [] : [{ at: a.sessionAt ?? g[g.length - 1].timestamp, ph: a.representativePh, used: a.used }];
  });
}

const shape = (tDays: number) => (1 - Math.exp(-tDays / FORECAST_MODEL.tauDays)) * Math.exp(-FORECAST_MODEL.kPerDay * tDays);
export function phAtDay(base: number, deltaPh: number, tDays: number) {
  return base - FORECAST_MODEL.aPerDay * tDays + deltaPh * shape(Math.max(0, tDays));
}

export interface ForecastPoint { day: number; at: number; ph: number; crs: number | null; crsLow: number | null; crsHigh: number | null }
export interface CrsForecast {
  version: string; mode: 'after_lime' | 'waiting_after_lime' | 'no_lime' | 'lime_no_rise' | 'lime_no_baseline' | 'insufficient';
  basePh: number | null; deltaPh: number | null; startAt: number | null; L: number;
  points: ForecastPoint[]; nextCheckAt: number | null; nextCheckReason: string;
  crossBelow50At: number | null; crossBelow25At: number | null; relimeAt: number | null;
  summary: string; assumptions: string;
}
const crsAt = (ph: number, L: number) => { const v = crsFromPhAndL(ph, L); return v === null ? null : Math.max(0, Math.min(100, v)); };

export function forecastTreeCrs(garden: Garden, treeId: string, records: DetailedMeasurement[], now = Date.now(), u = 0.3): CrsForecast {
  const sessions = treeSessions(garden, treeId, records, now);
  const lime = normalizeLimingHistory(garden.limingHistory);
  const limeAt = lime.status === 'applied' && lime.appliedOn ? Date.parse(`${lime.appliedOn}T00:00:00+07:00`) : NaN;
  const sel = evaluateGardenLimeCrsPersistence(garden.limingHistory, now);
  const L = sel.formulaBranch === 'ph_and_lime' && sel.limeL ? sel.limeL : 0;
  const assumptions = `Kịch bản: vôi phản ứng ~95% sau 14 ngày, tác dụng giảm 0,4/năm, đất tự chua 0,03 pH/năm; sai số pH ±${u.toLocaleString('vi-VN')}. Chưa kiểm định ngoài vườn, không phải số đo Cd.`;
  const empty = (mode: CrsForecast['mode'], summary: string, nextCheckAt: number | null = null, nextCheckReason = ''): CrsForecast =>
    ({ version: FORECAST_MODEL.version, mode, basePh: null, deltaPh: null, startAt: null, L, points: [], nextCheckAt, nextCheckReason, crossBelow50At: null, crossBelow25At: null, relimeAt: null, summary, assumptions });
  if (!sessions.length) return empty('insufficient', 'Chưa có phiên đo đủ 4 góc để dự báo.');

  let mode: CrsForecast['mode'], base: number, deltaPh: number, start: number;
  const recentLime = Number.isFinite(limeAt) && limeAt <= now && now - limeAt <= 365 * DAY;
  const before = recentLime ? sessions.filter(s => s.at <= limeAt + DAY).pop() : undefined;
  const after = recentLime ? sessions.filter(s => s.at > limeAt + DAY) : [];
  if (recentLime && before) {
    base = before.ph; start = limeAt;
    if (after.length) {
      let num = 0, den = 0;
      for (const s of after) { const t = (s.at - limeAt) / DAY, x = shape(t), y = s.ph - (base - FORECAST_MODEL.aPerDay * t); num += x * y; den += x * x; }
      deltaPh = den > 0 ? Math.min(3, num / den) : 0; mode = 'after_lime';
      if (deltaPh < 0.1) {
        // pH sau bón không cao hơn trước: không gán hiệu quả cho vôi, chỉ chiếu từ phiên gần nhất.
        const last = after[after.length - 1];
        base = last.ph; deltaPh = 0; start = last.at; mode = 'lime_no_rise';
      }
    } else {
      const day14 = limeAt + 14 * DAY;
      return { ...empty('waiting_after_lime', `Đã bón vôi, chưa có số đo sau bón. Đo lại 4 góc từ ngày ${fmt(day14)} để app ước lượng mức tăng pH và dự báo CRS.`,
        Math.max(day14, now), 'Vôi phản ứng gần hết sau khoảng 14 ngày.'), basePh: base, startAt: start };
    }
  } else {
    const last = sessions[sessions.length - 1];
    base = last.ph; deltaPh = 0; start = last.at; mode = recentLime ? 'lime_no_baseline' : 'no_lime';
  }
  const days = mode === 'after_lime' ? [0, 14, 35, 90, 180, 365, 730] : [0, 90, 180, 365, 730];
  const points: ForecastPoint[] = days.map(day => {
    const ph = phAtDay(base, deltaPh, day), Lday = day <= sel.persistenceDays ? L : 0;
    const hi = crsAt(ph - u, Lday), lo = crsAt(ph + u, Lday);
    return { day, at: start + day * DAY, ph, crs: crsAt(ph, Lday), crsLow: lo, crsHigh: hi };
  });
  // Quét theo ngày để tìm mốc CRS < 50, < 25 và pH chạm 5,5 khi đang giảm.
  let c50: number | null = null, c25: number | null = null, relime: number | null = null, prevPh = phAtDay(base, deltaPh, 0);
  for (let d = 1; d <= 1825; d++) {
    const ph = phAtDay(base, deltaPh, d), crs = crsAt(ph, d <= sel.persistenceDays ? L : 0);
    const at = start + d * DAY;
    if (crs !== null && c50 === null && crs < 50 && (crsAt(phAtDay(base, deltaPh, 0), L) ?? 0) >= 50) c50 = at;
    if (crs !== null && c25 === null && crs < 25 && (crsAt(phAtDay(base, deltaPh, 0), L) ?? 0) >= 25) c25 = at;
    if (relime === null && ph < prevPh && ph < FORECAST_MODEL.targetPh && phAtDay(base, deltaPh, d - 1) >= FORECAST_MODEL.targetPh) relime = at;
    prevPh = ph;
  }
  const lastAt = sessions[sessions.length - 1].at;
  let nextCheckAt: number, nextCheckReason: string;
  if (mode === 'after_lime') {
    const d14 = start + 14 * DAY, d35 = start + 35 * DAY;
    nextCheckAt = now < d14 ? d14 : now < d35 ? d35 : Math.max(now, lastAt + 90 * DAY);
    nextCheckReason = now < d14 ? 'Mốc 14 ngày: vôi phản ứng gần hết.' : now < d35 ? 'Mốc 35 ngày theo lịch theo dõi vôi của app.' : 'Theo dõi định kỳ 3 tháng để thấy tác dụng vôi giảm dần.';
  } else if (mode === 'lime_no_baseline' && now < limeAt + 35 * DAY) {
    nextCheckAt = Math.max(now, limeAt + (now < limeAt + 14 * DAY ? 14 : 35) * DAY); nextCheckReason = 'Theo dõi sau bón vôi (mốc 14 và 35 ngày).';
  } else { nextCheckAt = Math.max(now, lastAt + 90 * DAY); nextCheckReason = mode === 'no_lime' ? 'Không có xử lý mới: đo lại định kỳ 3 tháng.' : 'Đo lại định kỳ 3 tháng để theo dõi pH.'; }
  if (relime !== null) { const remind = relime - 45 * DAY; if (remind > now && remind < nextCheckAt) { nextCheckAt = remind; nextCheckReason = 'Trước mốc pH dự kiến xuống dưới 5,53 (CRS lên lại mức Vừa).'; } }
  const now0 = points[0].crs, p = (d: number) => points.find(x => x.day === d)?.crs ?? null;
  const summary = mode === 'lime_no_rise'
    ? `Sau ngày bón vôi, pH đại diện chưa cao hơn trước (${before!.ph.toFixed(2).replace('.', ',')} → ${base.toFixed(2).replace('.', ',')}). Chưa dự báo được tác dụng vôi; kiểm tra vị trí rải, cách đo và ngày bón đã ghi. Nếu giữ nguyên, CRS ${r(now0)} → ${r(p(365))} sau 1 năm.`
    : mode === 'lime_no_baseline'
    ? `Vườn đã bón vôi ngày ${fmt(limeAt)} nhưng cây chưa có lần đo trước bón làm mốc, nên chưa ước được vôi nâng pH bao nhiêu. Từ lần đo mới nhất, nếu không đổi gì thì CRS ${r(now0)} → ${r(p(365))} sau 1 năm.`
    : mode === 'after_lime'
    ? `Từ số đo sau bón, pH ước tăng ${deltaPh >= 0 ? '+' : ''}${deltaPh.toFixed(2).replace('.', ',')}. CRS dự kiến ${r(p(35))} ở ngày 35, ${r(p(180))} sau 6 tháng, ${r(p(365))} sau 1 năm.`
    : `Không bón vôi mới: CRS gần như đứng yên (${r(now0)} → ${r(p(365))} sau 1 năm); muốn CRS giảm cần nâng pH.`;
  return { version: FORECAST_MODEL.version, mode, basePh: base, deltaPh, startAt: start, L, points, nextCheckAt, nextCheckReason,
    crossBelow50At: c50, crossBelow25At: c25, relimeAt: relime, summary, assumptions };
}
const r = (x: number | null) => x === null ? '–' : String(Math.round(x));
export const fmt = (t: number) => new Date(t).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' });
/** Kịch bản "nếu pH đạt mục tiêu" – chỉ thế pH vào CRS v3, không suy lượng vôi. */
export const crsIfPhReaches = (targetPh: number, L = 0) => crsAt(targetPh, L);
export { CD_MODEL };

/**
 * Kịch bản "nếu làm theo giải pháp từ hôm nay": pH tăng thêm ΔpH trong khoảng [low, high] theo cùng dạng thời gian ở trên.
 * Chỉ dùng nhánh pH của CRS (L = 0): lượng vôi dự kiến không phải là L của đợt đã bón.
 * ΔpH lấy từ phản ứng vôi trước đó của chính cây (nếu có), nếu không thì từ các thí nghiệm ĐBSCL mà app đang trích.
 */
export interface PhGain { low: number; high: number; basis: string; personal: boolean }
export interface ActionPoint { day: number; at: number; crsBest: number | null; crsWorst: number | null; phBest: number; phWorst: number }
export interface ActionScenario { startAt: number; basePh: number; baseCrs: number; gain: PhGain; points: ActionPoint[];
  below50: { early: number | null; late: number | null } | null; below25: { early: number | null; late: number | null } | null }
export const PH_CRS25 = CD_MODEL.p0 + CD_MODEL.scale * 0.25 ** (-1 / CD_MODEL.exponent);
export function actionScenario(f: CrsForecast, gain: PhGain, now = Date.now()): ActionScenario | null {
  if (f.basePh === null || f.mode === 'after_lime' || f.mode === 'waiting_after_lime' || f.mode === 'insufficient') return null;
  const lastDay = f.startAt !== null ? Math.max(0, (now - f.startAt) / DAY) : 0;
  const basePh = phAtDay(f.basePh, f.deltaPh ?? 0, lastDay), baseCrs = crsAt(basePh, 0);
  if (baseCrs === null || baseCrs < 25) return null;
  const at = (d: number, dph: number) => phAtDay(basePh, dph, d);
  const points = [30, 90, 180, 365].map(day => {
    const phBest = at(day, gain.high), phWorst = at(day, gain.low);
    return { day, at: now + day * DAY, phBest, phWorst, crsBest: crsAt(phBest, 0), crsWorst: crsAt(phWorst, 0) };
  });
  const cross = (limit: number) => {
    if (baseCrs < limit) return null;
    let early: number | null = null, late: number | null = null;
    for (let d = 1; d <= 730 && (early === null || late === null); d++) {
      if (early === null && (crsAt(at(d, gain.high), 0) ?? 100) < limit) early = now + d * DAY;
      if (late === null && (crsAt(at(d, gain.low), 0) ?? 100) < limit) late = now + d * DAY;
    }
    return { early, late };
  };
  return { startAt: now, basePh, baseCrs, gain, points, below50: cross(50), below25: cross(25) };
}
