import type { Garden } from '../types';
import type { DetailedMeasurement } from './roomStorageService';
import type { FieldNote } from './fieldJournalService';
import type { TreeSession } from './crsForecast';
import { aggregateCornerReadings } from './treeCornerAggregate';
import { readingPhIndex } from './phIndex';
import { median } from '../utils/robustStatistics';
import { normalizeLimingHistory } from './gardenLiming';

/**
 * Cá nhân hóa từ lịch sử đo của chính cây: xu hướng pH qua các phiên 4 góc, phản ứng với đợt vôi trước,
 * góc hay chua nhất, số lần úng. Chỉ dùng số liệu đã lưu; không tạo số đo.
 */
export interface TreeHistoryInsight {
  sessions: TreeSession[];
  trend: { from: number; to: number; deltaPh: number; days: number } | null;
  limeResponse: { before: number; after: number; delta: number; at: number } | null;
  weakCorner: { corner: number; times: number; of: number } | null;
  lowestCorner: { corner: number; ph: number } | null;
  wetSessions: number;
  limeRounds: number;
  lines: { kind: 'trend' | 'lime' | 'corner' | 'water' | 'first'; text: string }[];
}
const DAY = 86_400_000;
const n2 = (x: number) => x.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
const d = (t: number) => new Date(t).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' });

export function treeHistoryInsight(garden: Garden, treeId: string, records: DetailedMeasurement[], notes: FieldNote[] = [], now = Date.now()): TreeHistoryInsight {
  const rows = records.filter(r => r.gardenId === garden.id && r.spotId === treeId && r.timestamp > 0 && r.timestamp <= now
    && !r.researchSource && readingPhIndex(garden, r, now).analysis?.phUsed != null).sort((a,b) => a.timestamp - b.timestamp);
  const latest = rows.at(-1);
  const byDay = new Map<number, DetailedMeasurement[]>();
  for (const row of rows) {
    if (row.manualMethod !== latest?.manualMethod || (row.phMethod ?? 'probe_direct') !== (latest?.phMethod ?? 'probe_direct')) continue;
    const day = Math.floor((row.timestamp + 7 * 60 * 60 * 1000) / DAY);
    const group = byDay.get(day);
    if (group) group.push(row); else byDay.set(day, [row]);
  }
  const profiles = [...byDay.values()].map(rows => aggregateCornerReadings(rows)).filter(p => p.used > 0);
  const sessions = profiles.map(p => ({ at: p.sessionAt!, ph: p.representativePh!, used: p.used }));
  const first = sessions[0], last = sessions.at(-1);
  const earliest = profiles[0], latestProfile = profiles.at(-1);
  const from: number[] = [], to: number[] = [];
  for (const point of latestProfile?.corners ?? []) {
    const old = earliest?.corners.find(c => c.corner === point.corner);
    if (point.status === 'ok' && old?.status === 'ok') { from.push(old.ph!); to.push(point.ph!); }
  }
  const then = median(from), current = median(to);
  const trend = first && last && then !== null && current !== null && from.length >= 2 && last.at - first.at >= 14 * DAY
    ? { from: then, to: current, deltaPh: current - then, days: Math.round((last.at - first.at) / DAY) } : null;
  const lowestCorner = latestProfile && latestProfile.used >= 2 && latestProfile.worstCorner !== null && latestProfile.worstPh !== null
    ? { corner: latestProfile.worstCorner, ph: latestProfile.worstPh } : null;
  // Các mốc bón vôi: hồ sơ vôi vườn + "Ghi đã xử lý → Bón vôi" của cây này.
  const lime = normalizeLimingHistory(garden.limingHistory);
  const limeTimes = [...(lime.status === 'applied' && lime.appliedOn ? [Date.parse(`${lime.appliedOn}T00:00:00+07:00`)] : []),
    ...notes.filter(x => x.gardenId === garden.id && x.treeId === treeId && x.solutionAction?.kind === 'lime').map(x => x.createdAt)].filter(Number.isFinite).sort((a, b) => b - a);
  let limeResponse: TreeHistoryInsight['limeResponse'] = null;
  for (const at of limeTimes) {
    const before = [...sessions].reverse().find(s => s.at < at), after = sessions.find(s => s.at >= at + 14 * DAY);
    if (before && after) { limeResponse = { before: before.ph, after: after.ph, delta: after.ph - before.ph, at }; break; }
  }
  // Góc chua nhất lặp lại qua các phiên.
  const counts = new Map<number, number>(); let considered = 0;
  for (const profile of profiles) {
    const corner = profile.worstCorner;
    if (profile.used < 3 || corner === null || profile.spread === 0) continue;
    counts.set(corner, (counts.get(corner) ?? 0) + 1);
    considered++;
  }
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  const weakCorner = top && considered >= 2 && top[1] >= Math.ceil(considered * 0.6) ? { corner: top[0], times: top[1], of: considered } : null;
  const wetSessions = [...byDay.values()].filter(g => g.some(r => r.standingWater === true || (Number.isFinite(r.moisture) && r.moisture > 80))).length;
  const lines: TreeHistoryInsight['lines'] = [];
  if (!sessions.length) lines.push({ kind: 'first', text: 'Cây chưa có phiên đo đủ góc; việc dưới đây dựa trên lần đo đang chọn.' });
  else if (sessions.length === 1) lines.push({ kind: 'first', text: `Mới có 1 phiên đo (${d(first.at)}, pH ${n2(first.ph)}). Chưa đủ dữ liệu để kết luận xu hướng pH.` });
  if (trend) lines.push({ kind: 'trend', text: `${sessions.length} phiên đo trong ${trend.days} ngày: pH ${n2(trend.from)} → ${n2(trend.to)} (${trend.deltaPh >= 0 ? '+' : ''}${n2(trend.deltaPh)}). ${trend.deltaPh <= -0.3 ? 'Đất cây này đang chua dần.' : trend.deltaPh >= 0.3 ? 'pH đang lên.' : 'pH gần như đứng yên.'}` });
  if (limeResponse) lines.push({ kind: 'lime', text: `Đợt vôi ${d(limeResponse.at)}: pH ${n2(limeResponse.before)} → ${n2(limeResponse.after)} (${limeResponse.delta >= 0 ? '+' : ''}${n2(limeResponse.delta)}). ${limeResponse.delta < 0.3 ? 'Cây này phản ứng yếu với vôi.' : 'Cây này phản ứng tốt với vôi.'}` });
  if (weakCorner) lines.push({ kind: 'corner', text: `Góc ${weakCorner.corner} chua nhất ở ${weakCorner.times}/${weakCorner.of} phiên đo hợp lệ.` });
  if (wetSessions >= 2) lines.push({ kind: 'water', text: `${wetSessions} phiên đo ghi đất rất ướt hoặc đọng nước: gốc này hay úng, giữ rãnh thông thường xuyên.` });
  return { sessions, trend, limeResponse, weakCorner, lowestCorner, wetSessions, limeRounds: limeTimes.length, lines };
}
