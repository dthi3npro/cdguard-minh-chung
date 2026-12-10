import type { Garden } from '../types';
import type { DetailedMeasurement } from './roomStorageService';
import type { CareStage } from '../alerts/types';
import type { SolutionIcon, SolutionSource } from './solutionDecision';
import { thresholds as T } from '../config/cdguard_rules_engine';
import { validMetricValue } from '../config/metricVisuals';
import { evaluateReadingQuality } from '../utils/crsCalculator';
import { SOP_SOURCES } from './crossModalSop';

/**
 * Checklist chăm sóc đất cá nhân hóa cho từng cây: pH, độ ẩm, EC, nhiệt độ.
 * Ngưỡng lấy từ ma trận chăm sóc sầu riêng của app (cdguard_rules_engine.json, Bảng 2 · R-01…R-08);
 * không tự đặt ngưỡng mới. Nhiệt độ đất chưa có ngưỡng trong ma trận nên chỉ để theo dõi.
 */
export const TREE_SOIL_CARE_VERSION = 'tree-soil-care-v1-20261203';
export type SoilMetric = 'ph' | 'moisture' | 'ec' | 'temperature';
export type SoilStatus = 'ok' | 'low' | 'high' | 'very-low' | 'very-high' | 'info' | 'missing';
export interface SoilSession { at: number; value: number; corners: Record<number, number> }
export interface SoilCareItem {
  metric: SoilMetric; label: string; unit: string; icon: SolutionIcon; status: SoilStatus;
  value: number | null; target: string; trend: { prev: number; delta: number; prevAt: number } | null;
  repeat: { out: number; of: number } | null; corner: number | null;
  title: string; action: string; rule: string; sources: SolutionSource[]; checkable: boolean; sessions: SoilSession[];
}
const DAY = 86400000, GAP = 3 * DAY;
const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const vi = (n: number, d = 1) => n.toLocaleString('vi-VN', { maximumFractionDigits: d, minimumFractionDigits: 0 });

function metricValue(r: DetailedMeasurement, m: SoilMetric): number | null {
  if (m === 'ph') return validMetricValue('ph', r.ph) ? r.ph : null;
  if (r.manualMethod) return null; // nhập tay / máy khác chỉ có pH
  if (m === 'moisture') return validMetricValue('moisture', r.moisture) && r.moisture > 0 ? r.moisture : null;
  if (m === 'ec') return validMetricValue('ec', r.ec) && r.ecMethod !== 'irrigation_water' && r.ecMethod !== 'saturated_paste_ECe' ? r.ec : null;
  return validMetricValue('temp', r.temperature) ? r.temperature : null;
}
/** Phiên đo của một cây cho một chỉ số: gộp các lần đo cách nhau ≤ 3 ngày, lấy trung vị theo góc rồi trung vị cây. */
export function soilSessions(garden: Garden, treeId: string, records: DetailedMeasurement[], m: SoilMetric, now = Date.now()): SoilSession[] {
  const rows = records.filter(r => r.gardenId === garden.id && r.spotId === treeId && r.timestamp > 0 && r.timestamp <= now
    && !r.researchSource && !evaluateReadingQuality(r).isSuspectReading && metricValue(r, m) !== null).sort((a, b) => a.timestamp - b.timestamp);
  const groups: DetailedMeasurement[][] = [];
  for (const r of rows) { const g = groups[groups.length - 1]; if (g && r.timestamp - g[g.length - 1].timestamp <= GAP) g.push(r); else groups.push([r]); }
  return groups.map(g => {
    const byCorner: Record<number, number[]> = {};
    g.forEach(r => { const c = r.corner ?? 0; (byCorner[c] ??= []).push(metricValue(r, m)!); });
    const corners = Object.fromEntries(Object.entries(byCorner).map(([c, v]) => [Number(c), median(v)]));
    return { at: g[g.length - 1].timestamp, value: median(Object.values(corners)), corners };
  });
}

type Band = { status: SoilStatus; target: string; title: string; action: string; rule: string; sources: SolutionSource[] };
const sop = (id: string, scope: string): SolutionSource => { const x = SOP_SOURCES.find(v => v.id === id)!; return { title: x.title, url: x.url, scope }; };
const SRC = {
  vietgap: sop('S1', 'Bón vôi, hữu cơ, tưới và thoát nước cho vườn sầu riêng'),
  flood: sop('S7', 'Khơi thông thoát nước, hoãn bón khi vườn ngập úng'),
  floral: sop('S2', 'Xiết nước làm bông chỉ cho cây khỏe, vườn thoát nước tốt'),
  saltRecover: sop('S8', 'Kiểm tra nguồn nước, dùng nước ngọt để phục hồi khi đã xác nhận hạn mặn'),
};
function phStatus(p: number): SoilStatus {
  if (p < T.acidic) return 'low';
  if (p <= 6.5) return 'ok';
  return p <= T.alkaline ? 'high' : 'very-high';
}
const VEG_STAGES = new Set<CareStage>(['sau_thu_hoach', 'ra_dot']);
function moistureBand(v: number, stage: CareStage | undefined, corner: number | null): Band {
  const at = corner ? ` (nhất là góc ${corner})` : '';
  const veg = stage && VEG_STAGES.has(stage);
  const lo = veg ? T.vegetativeVwc[0] : T.dryOutsideInduction, hi = veg ? T.vegetativeVwc[1] : T.waterlogged;
  const target = stage === 'xiet_nuoc' ? `${T.floralVwc[0]}–${T.floralVwc[1]}% khi xiết nước` : `${lo}–${hi}%`;
  if (v > T.waterlogged) return { status: 'very-high', target, rule: 'R-03', title: 'Đất quá ướt, nguy cơ úng rễ', sources: [SRC.flood, SRC.vietgap],
    action: `Khơi rãnh thoát nước${at}, tạm dừng tưới tới khi nước rút. Hoãn bón phân và vôi khi vùng rễ còn úng.` };
  if (stage === 'xiet_nuoc') {
    if (v < T.floralVwc[0]) return { status: 'very-low', target, rule: 'R-04', title: 'Khô quá mức xiết nước', sources: [SRC.floral, SRC.vietgap],
      action: `Tưới nhẹ dưới tán${at} để đất không khô kiệt; cây héo kéo dài thì dừng xiết.` };
    if (v > T.floralVwc[1]) return { status: 'high', target, rule: 'R-04', title: 'Chưa đủ khô để xiết nước', sources: [SRC.floral, SRC.flood],
      action: `Ngưng tưới; che bạt và khơi rãnh thoát${at} để nước mưa không vào vùng rễ.` };
    return { status: 'ok', target, rule: 'R-04', title: 'Đang trong dải xiết nước', action: 'Giữ nguyên quy trình xiết; không tưới ngập.', sources: [SRC.floral] };
  }
  if (v > hi) return { status: 'high', target, rule: 'R-03', title: 'Ẩm hơi cao', sources: [SRC.vietgap, SRC.flood],
    action: `Giãn lịch tưới, giữ rãnh thông${at}; không tưới thêm sau mưa.` };
  if (v < T.severeDry) return { status: 'very-low', target, rule: 'R-05', title: 'Đất rất khô', sources: [SRC.vietgap, SRC.saltRecover],
    action: `Tưới từng ít một dưới tán${at}. Đợi nước thấm rồi mới tưới tiếp, dừng khi nước bắt đầu đọng. Phủ rơm giữ ẩm.` };
  if (v < lo) return { status: 'low', target, rule: 'R-05', title: 'Đất hơi khô', sources: [SRC.vietgap],
    action: `Tăng nhẹ lượng tưới dưới tán${at}, tủ rơm giữ ẩm; tránh để khô rồi tưới ngập.` };
  return { status: 'ok', target, rule: 'R-07', title: 'Độ ẩm ổn', action: 'Giữ lịch tưới hiện tại; xem lại sau mưa lớn.', sources: [SRC.vietgap] };
}
function ecBand(v: number, ph: number | null): Band {
  const target = `${vi(T.optimalEcMin)}–${vi(T.saline_toxicity)} dS/m`;
  if (v > T.saline_toxicity) return { status: 'very-high', target, rule: ph !== null && ph < T.acidic ? 'R-02' : 'R-05', title: 'EC cao: nghi muối hoặc phân tồn',
    action: 'Tạm hoãn NPK và KCl. Rà độ mặn của nước tưới và lần bón gần nhất. Dùng nước ngọt phù hợp, tránh xả rửa liên tục khi chưa rõ nguồn muối.',
    sources: [SRC.saltRecover] };
  if (v < T.optimalEcMin) return { status: 'low', target, rule: ph !== null && ph < T.acidic ? 'R-01' : 'R-07', title: 'EC thấp: đất ít muối dinh dưỡng hòa tan',
    action: 'Giữ lịch phân của cây theo giai đoạn. Chỉ số EC từ đầu dò chưa đủ căn cứ để quyết định tăng phân.',
    sources: [SRC.vietgap] };
  return { status: 'ok', target, rule: 'R-07', title: 'EC trong dải tham chiếu', action: 'Giữ lịch phân hiện tại.', sources: [SRC.vietgap] };
}
const pickCorner = (s: SoilSession | undefined, dir: 'min' | 'max') => {
  if (!s) return null; const e = Object.entries(s.corners).filter(([c]) => c !== '0'); if (e.length < 2) return null;
  e.sort((a, b) => dir === 'min' ? a[1] - b[1] : b[1] - a[1]); return Math.abs(e[0][1] - e[e.length - 1][1]) > 0 ? Number(e[0][0]) : null;
};
const OUT = (s: SoilStatus) => s !== 'ok' && s !== 'info' && s !== 'missing';

export function treeSoilCare(garden: Garden, treeId: string, records: DetailedMeasurement[], opts: { stage?: CareStage; now?: number } = {}): SoilCareItem[] {
  const now = opts.now ?? Date.now();
  const meta: Record<SoilMetric, { label: string; unit: string; icon: SolutionIcon; d: number }> = {
    ph: { label: 'pH đất', unit: '', icon: 'lime', d: 2 }, moisture: { label: 'Độ ẩm đất', unit: '%', icon: 'water', d: 0 },
    ec: { label: 'EC (muối hòa tan)', unit: ' dS/m', icon: 'material', d: 2 }, temperature: { label: 'Nhiệt độ đất', unit: '°C', icon: 'check', d: 1 } };
  const phNow = soilSessions(garden, treeId, records, 'ph', now).at(-1)?.value ?? null;
  const ecSessions = soilSessions(garden, treeId, records, 'ec', now);
  const ecNow = ecSessions.at(-1)?.value;
  const highEc = ecNow !== undefined && ecBand(ecNow, phNow).status === 'very-high';
  return (['moisture', 'ec', 'ph', 'temperature'] as SoilMetric[]).map(metric => {
    const sessions = metric === 'ec' ? ecSessions : soilSessions(garden, treeId, records, metric, now);
    const last = sessions.at(-1), prev = sessions.at(-2);
    const { label, unit, icon } = meta[metric];
    const base = { metric, label, unit, icon, sessions, value: last?.value ?? null,
      trend: last && prev ? { prev: prev.value, delta: last.value - prev.value, prevAt: prev.at } : null };
    if (!last) return { ...base, status: 'missing' as SoilStatus, target: '', repeat: null, corner: null, checkable: false, rule: '', sources: [],
      title: `Chưa có số ${label.toLowerCase()}`, action: metric === 'ph' ? 'Nhập pH cho cây này để app chọn việc.' : 'Chỉ có khi đo bằng máy CDGuard. Nhập tay pH vẫn đủ để app chọn việc ưu tiên.' };
    if (metric === 'temperature') return { ...base, status: 'info' as SoilStatus, target: 'chưa có ngưỡng trong ma trận', repeat: null, corner: null, checkable: false, rule: '', sources: [],
      title: 'Theo dõi nhiệt độ đất', action: 'Chỉ dùng để so giữa các lần đo. Tủ gốc giúp mặt đất bớt nóng.' };
    if (metric === 'ph') {
      const status = phStatus(last.value);
      return { ...base, status, target: '5,5–6,5', corner: null, repeat: null, checkable: false, rule: '', sources: [],
        title: status === 'ok' ? 'pH đạt' : status === 'low' ? 'pH thấp: xử lý ở CRS' : 'pH cao: xử lý ở CRS',
        action: 'Việc nâng hay giữ pH, lượng vôi và loại phân nằm ở CRS → Giải pháp.' };
    }
    const dirFor = (b: Band) => b.status === 'low' || b.status === 'very-low' ? 'min' : 'max';
    const pre = metric === 'ec' ? ecBand(last.value, phNow) : moistureBand(last.value, opts.stage, null);
    const corner = pre.status === 'ok' ? null : pickCorner(last, dirFor(pre));
    const band = metric === 'moisture' ? moistureBand(last.value, opts.stage, corner) : pre;
    const recent = sessions.slice(-4), bandOf = (v: number) => metric === 'ec' ? ecBand(v, phNow) : moistureBand(v, opts.stage, null);
    const out = recent.filter(s => bandOf(s.value).status === band.status).length;
    const waterDependsOnEc = metric === 'moisture' && highEc && (band.status === 'low' || band.status === 'very-low');
    return { ...base, status: band.status, target: band.target, title: band.title,
      action: waterDependsOnEc ? `Kiểm tra nguồn nước ở mục EC cao trước khi tưới. Khi nguồn nước phù hợp: ${band.action}` : band.action,
      rule: band.rule, sources: band.sources, corner,
      repeat: OUT(band.status) && recent.length >= 2 ? { out, of: recent.length } : null, checkable: true };
  });
}
/** Sau khi tick, so lần đo kế tiếp với trạng thái lúc tick. */
export function afterTick(item: SoilCareItem, tickedAt: number) {
  const after = item.sessions.filter(s => s.at > tickedAt).at(-1);
  if (!after) return null;
  return { at: after.at, value: after.value, fixed: item.status === 'ok' };
}
export function formatSoilValue(item: SoilCareItem, v: number) { return vi(v, item.metric === 'ph' || item.metric === 'ec' ? 2 : item.metric === 'moisture' ? 0 : 1) + item.unit; }

export type CareSeverity = 0 | 1 | 2;
export interface TreeCareStatus { severity: CareSeverity | null; label: string; detail: string | null; item: SoilCareItem | null }
const SHORT: Record<string, string> = { 'moisture:very-high': 'Úng rễ', 'moisture:high': 'Ẩm cao', 'moisture:very-low': 'Rất khô', 'moisture:low': 'Hơi khô', 'ec:very-high': 'EC cao' };
/**
 * Trạng thái sức khỏe đất của cây cho bản đồ chăm sóc: lấy vấn đề nặng nhất trong độ ẩm và EC.
 * EC thấp chỉ hiện trong checklist (EC máy cắm đất thường thấp hơn EC chiết bão hòa), không tô màu bản đồ.
 */
export function treeCareStatus(items: SoilCareItem[]): TreeCareStatus {
  const m = items.find(i => i.metric === 'moisture'), e = items.find(i => i.metric === 'ec');
  if ((!m || m.status === 'missing') && (!e || e.status === 'missing')) return { severity: null, label: 'Chưa có số ẩm/EC', detail: null, item: null };
  const issues = (m?.status === 'very-high' ? [m, e] : [e, m]).filter((i): i is SoilCareItem => !!i && !!SHORT[`${i.metric}:${i.status}`])
    .map(i => ({ i, sev: (i.status.startsWith('very') ? 2 : 1) as CareSeverity })).sort((a, b) => b.sev - a.sev);
  const moist = m && m.value !== null ? `Ẩm ${formatSoilValue(m, m.value)}` : null;
  if (!issues.length) return { severity: 0, label: 'Ổn', detail: moist, item: null };
  const top = issues[0];
  return { severity: top.sev, label: SHORT[`${top.i.metric}:${top.i.status}`], detail: top.i.metric === 'ec' ? `EC ${formatSoilValue(top.i, top.i.value!)}` : moist, item: top.i };
}
