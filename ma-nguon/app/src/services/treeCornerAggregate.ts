import type { Garden } from '../types';
import type { DetailedMeasurement, TreeLocation } from './roomStorageService';
import { effectiveTreeGarden } from './treeCareContext';
import { evaluateReadingQuality } from '../utils/crsCalculator';
import { hampelFlag, median, medianAndMad } from '../utils/robustStatistics';
import { preparePhIndex, readingPhIndex, type PhIndexSnapshot } from './phIndex';
import { meterPhMethod, paperPhMethod } from './manualPhStorage';

/**
 * Đợt 1 – pH đại diện của một cây từ 4 góc đo.
 * Lớp 1: cờ chất lượng (ngưỡng trong alertRules.json, cùng hàm evaluateReadingQuality của app).
 * Lớp 2: Hampel median/MAD trên các góc còn lại của cùng phiên: |x − m| > 3 · 1,4826 · MAD.
 * MAD = 0 khi nhiều góc trùng số, nên dùng sàn σ tối thiểu 0,1 pH (độ phân giải đầu dò) để không gắn cờ các chênh lệch rất nhỏ.
 * pH đại diện = trung vị các góc giữ lại; góc thấp nhất được giữ để cảnh báo riêng.
 */
export const TREE_CORNER_METHOD = 'tree-corners-quality-hampel-median-v1';
export const CORNER_SESSION_WINDOW_MS = 3 * 86_400_000;
export const MIN_ROBUST_SIGMA_PH = 0.1;
export const HAMPEL_MULTIPLIER = 3;

export type CornerStatus = 'ok' | 'quality' | 'outlier' | 'missing';
export interface CornerPoint {
  corner: 1 | 2 | 3 | 4;
  reading?: DetailedMeasurement;
  ph: number | null;
  status: CornerStatus;
  note: string;
}
export interface TreeCornerAggregate {
  method: string;
  corners: CornerPoint[];
  used: number;
  representativePh: number | null;
  worstPh: number | null;
  worstCorner: number | null;
  spread: number | null;
  robustSigma: number | null;
  sessionAt: number | null;
  phSource: 'device' | 'meter' | 'paper' | 'mixed' | null;
}

const isManual = (r: DetailedMeasurement) => !!r.manualMethod;
/** Số nhập tay không có EC/ẩm, nên chỉ xét biên pH. */
export function cornerQualityIssue(r: DetailedMeasurement): string | null {
  if (!Number.isFinite(r.ph)) return 'Thiếu pH';
  if (isManual(r)) {
    const flags = evaluateReadingQuality({ ph: r.ph, ec: 1, moisture: 50 }).qualityFlags;
    return flags.some(f => f.startsWith('BOUNDARY_PH')) ? 'pH chạm biên đo' : null;
  }
  const q = evaluateReadingQuality({ ph: r.ph, ec: r.ec, moisture: r.moisture, qualityFlags: r.qualityFlags });
  if (!q.isSuspectReading) return null;
  if (q.qualityFlags.some(f => f.startsWith('BOUNDARY_PH'))) return 'pH chạm biên đo';
  return 'Đất khô hoặc EC = 0';
}

/** Pure: no storage reads. `eligible` lets the caller apply the app's own record rules. */
export function aggregateCornerReadings(readings: DetailedMeasurement[], windowMs = CORNER_SESSION_WINDOW_MS): TreeCornerAggregate {
  const rows = readings.filter(r => r.corner != null && r.corner >= 1 && r.corner <= 4 && Number.isFinite(r.ph) && Number.isFinite(r.timestamp));
  const latest = rows.reduce((m, r) => Math.max(m, r.timestamp), -Infinity);
  const inSession = Number.isFinite(latest) ? rows.filter(r => r.timestamp >= latest - windowMs) : [];
  const corners: CornerPoint[] = ([1, 2, 3, 4] as const).map(corner => {
    const reading = inSession.filter(r => r.corner === corner).sort((a, b) => b.timestamp - a.timestamp)[0];
    if (!reading) return { corner, ph: null, status: 'missing', note: 'Chưa đo trong phiên này' };
    const issue = cornerQualityIssue(reading);
    return issue ? { corner, reading, ph: reading.ph, status: 'quality', note: issue } : { corner, reading, ph: reading.ph, status: 'ok', note: '' };
  });
  const valid = corners.filter(c => c.status === 'ok');
  let robustSigma: number | null = null;
  if (valid.length >= 3) {
    const { median: m, mad } = medianAndMad(valid.map(c => c.ph!));
    if (m !== null && mad !== null) {
      const effectiveMad = Math.max(mad, MIN_ROBUST_SIGMA_PH / 1.4826);
      robustSigma = 1.4826 * effectiveMad;
      for (const c of valid) {
        const flag = hampelFlag(c.ph!, m, effectiveMad, 1.4826, HAMPEL_MULTIPLIER);
        if (flag?.flagged) { c.status = 'outlier'; c.note = `Lệch xa các góc khác (trung vị ${m.toFixed(2)})`; }
      }
    }
  }
  const kept = corners.filter(c => c.status === 'ok');
  const phs = kept.map(c => c.ph!);
  const representativePh = median(phs);
  const worst = kept.length ? kept.reduce((a, b) => (b.ph! < a.ph! ? b : a)) : null;
  const sources = new Set(kept.map(c => c.reading!.manualMethod === paperPhMethod ? 'paper' : c.reading!.manualMethod ? 'meter' : 'device'));
  return {
    method: TREE_CORNER_METHOD, corners, used: kept.length, representativePh,
    worstPh: worst?.ph ?? null, worstCorner: worst?.corner ?? null,
    spread: phs.length ? Math.max(...phs) - Math.min(...phs) : null, robustSigma,
    sessionAt: kept.length ? Math.max(...kept.map(c => c.reading!.timestamp)) : Number.isFinite(latest) ? latest : null,
    phSource: sources.size === 0 ? null : sources.size > 1 ? 'mixed' : ([...sources][0] as 'device' | 'meter' | 'paper'),
  };
}

export interface TreeCrsSummary extends TreeCornerAggregate { index: PhIndexSnapshot | null; worstIndex: PhIndexSnapshot | null }
/** Tree-level CRS = CRS(pH đại diện), same model and lime branch as single readings. Never overwrites stored scores. */
export function treeCrsFromCorners(garden: Garden, treeId: string, records: DetailedMeasurement[], now = Date.now()): TreeCrsSummary {
  const eligible = records.filter(r => r.spotId === treeId && r.gardenId === garden.id && readingPhIndex(garden, r, now).analysis?.phUsed != null);
  const agg = aggregateCornerReadings(eligible);
  const meta = (ph: number) => preparePhIndex(ph, garden, {
    gardenId: garden.id, treeId, measurementId: `tree-corners:${treeId}:${agg.sessionAt}`,
    measuredAt: agg.sessionAt, source: `Trung vị ${agg.used} góc sau lọc`,
  }, now);
  return {
    ...agg,
    index: agg.representativePh === null ? null : meta(agg.representativePh),
    worstIndex: agg.worstPh === null ? null : meta(agg.worstPh),
  };
}
export const PH_UNCERTAINTY = { device: 0.3, meter: 0.1, paper: 0.5, mixed: 0.3 } as const;
export const phUncertaintyFor = (source: TreeCornerAggregate['phSource']) => source ? PH_UNCERTAINTY[source] : PH_UNCERTAINTY.device;
export { meterPhMethod };

/**
 * Phiên đo cấp cây dùng làm đầu vào cho Giải pháp: pH = pH đại diện (trung vị các góc sau lọc), không gắn góc.
 * Giữ id của lần đo góc chua nhất để ghi nhật ký và nối với lịch sử, nhưng việc chọn ra là việc cho cả cây.
 */
export function treeLevelReading(garden: Garden, treeId: string, records: DetailedMeasurement[], now = Date.now()): { reading: DetailedMeasurement; summary: TreeCrsSummary } | null {
  const summary = treeCrsFromCorners(garden, treeId, records, now);
  if (summary.representativePh === null) return null;
  const kept = summary.corners.filter(c => c.reading && c.status === 'ok');
  const base = kept.find(c => c.corner === summary.worstCorner)?.reading ?? kept[0]?.reading;
  if (!base) return null;
  return { summary, reading: { ...base, ph: summary.representativePh, corner: undefined, crs: null, phIndex: undefined } as DetailedMeasurement };
}
/** CRS cấp cây cho cả vườn, xếp từ cao xuống thấp. */
export function gardenTreeCrs(garden: Garden, trees: TreeLocation[], records: DetailedMeasurement[], now = Date.now()) {
  return trees.map(tree => { const s = treeCrsFromCorners(effectiveTreeGarden(garden, tree), tree.id, records, now);
    return { tree, summary: s, ph: s.representativePh, crs: s.index?.analysis?.crsRaw ?? null }; })
    .sort((a, b) => (b.crs ?? -1) - (a.crs ?? -1));
}
