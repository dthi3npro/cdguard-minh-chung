import type { Garden } from '../types';
import type { DetailedMeasurement } from './roomStorageService';
import type { FieldNote } from './fieldJournalService';
import { phSensitivity } from '../utils/phSensitivity';
import { calculateLimingRing } from '../utils/limingRing';
import { CRS_LIME_MODEL } from '../utils/cdResearchModel';
import { evaluateGardenLimeCrsPersistence } from './gardenLiming';
import { readingPhIndex } from './phIndex';
import type { TreeCrsSummary } from './treeCornerAggregate';
import { phUncertaintyFor } from './treeCornerAggregate';

/* ---------- Đợt 2a: CRS dạng khoảng theo sai số pH của nguồn đo ---------- */
export interface CrsInterval { center: number; low: number; high: number | null; u: number; L: number; unbounded: boolean; extrapolated: boolean }
export function crsIntervalForTree(summary: TreeCrsSummary): CrsInterval | null {
  const ph = summary.representativePh, crs = summary.index?.analysis?.crsRaw;
  if (ph === null || crs == null) return null;
  const L = summary.index?.analysis?.L ?? 0, u = phUncertaintyFor(summary.phSource);
  const s = phSensitivity(ph, u, L);
  if (s.status === 'invalid' || s.status === 'undefined' || s.crsLower === null) return null;
  return { center: crs, low: s.crsLower, high: s.crsUpper, u, L, unbounded: s.status === 'unbounded', extrapolated: s.extrapolated };
}
const clamp = (x: number) => Math.max(0, Math.min(100, x));
export const formatCrsInterval = (i: CrsInterval) =>
  i.high === null ? `${Math.round(clamp(i.low))}–100+` : `${Math.round(clamp(i.low))}–${Math.round(clamp(i.high))}`;

/* ---------- Đợt 2b: Máy tính vôi – L dự kiến (chưa bón) tách khỏi L đã bón ---------- */
export interface LimePlanInput { amountPerTreeKg: number; ringInnerM: number; ringOuterM: number; mixDepthCm: number }
/** Cùng quy ước với nhánh vôi đang chạy: g vôi/cm³ × 20 × 125. Không phải khuyến nghị liều. */
export function plannedLimeL(input: LimePlanInput) {
  const ring = calculateLimingRing({ amountPerTreeKg: input.amountPerTreeKg, ringInnerM: input.ringInnerM, ringOuterM: input.ringOuterM, mixDepthM: input.mixDepthCm / 100 } as never);
  if (ring.gramsPerCm3 === null || ring.areaM2 === null) return { ok: false as const, reason: ring.reasons.gramsPerCm3 || ring.reasons.areaM2 || 'Thiếu số liệu' };
  const dosePer20 = ring.gramsPerCm3 * 20;
  return { ok: true as const, areaM2: ring.areaM2, gramsPerCm3: ring.gramsPerCm3, L: dosePer20 * CRS_LIME_MODEL.axisFactor,
    overExperimentMax: dosePer20 > CRS_LIME_MODEL.maxDosePer20g };
}
export function appliedLimeL(garden: Garden, now = Date.now()) {
  const sel = evaluateGardenLimeCrsPersistence(garden.limingHistory, now);
  return { L: sel.limeL, branch: sel.formulaBranch, label: sel.statusLabel };
}

/* ---------- Đợt 2c: Ghi đã xử lý → nhắc đo lại cùng góc 7–14 ngày → so CRS ---------- */
export const RECHECK_EARLIEST_DAYS = 7;
export const RECHECK_LATEST_DAYS = 14;
const DAY = 86_400_000;
export type FollowUpState = 'waiting' | 'due' | 'overdue' | 'compared';
export interface TreeFollowUp {
  noteId: string; kind: string; doneAt: number; corner: number | null; state: FollowUpState;
  dueFrom: number; dueTo: number; before: DetailedMeasurement | null; after: DetailedMeasurement | null;
  crsBefore: number | null; crsAfter: number | null; delta: number | null;
  verdict: 'improved' | 'worse' | 'within_noise' | null; message: string;
}
const KIND_LABEL: Record<string, string> = { drainage: 'khơi thoát nước', lime: 'bón vôi', other: 'xử lý' };
export function treeFollowUps(garden: Garden, treeId: string, notes: FieldNote[], records: DetailedMeasurement[], now = Date.now(), u = 0.3): TreeFollowUp[] {
  const rows = records.filter(r => r.gardenId === garden.id && r.spotId === treeId);
  const crsOf = (r: DetailedMeasurement | null) => r ? readingPhIndex(garden, r, now).analysis?.crsRaw ?? null : null;
  return notes.filter(n => n.gardenId === garden.id && n.treeId === treeId && n.solutionAction).map(note => {
    const before = rows.find(r => r.id === note.solutionAction!.readingId) ?? null;
    const corner = before?.corner ?? null;
    const dueFrom = note.createdAt + RECHECK_EARLIEST_DAYS * DAY, dueTo = note.createdAt + RECHECK_LATEST_DAYS * DAY;
    const after = corner === null ? null : rows.filter(r => r.corner === corner && r.timestamp >= dueFrom && crsOf(r) !== null)
      .sort((a, b) => a.timestamp - b.timestamp)[0] ?? null;
    const crsBefore = crsOf(before), crsAfter = crsOf(after);
    const delta = crsBefore !== null && crsAfter !== null ? crsAfter - crsBefore : null;
    let verdict: TreeFollowUp['verdict'] = null;
    if (delta !== null && before && after) {
      // Ngưỡng ý nghĩa = nửa độ rộng dải CRS của lần trước do sai số pH ±u (không tuyên bố Cd đã giảm).
      const s = phSensitivity(before.ph, u, 0);
      const noise = s.crsUpper !== null && s.crsLower !== null ? (s.crsUpper - s.crsLower) / 2 : Infinity;
      verdict = Math.abs(delta) <= noise ? 'within_noise' : delta < 0 ? 'improved' : 'worse';
    }
    const state: FollowUpState = after ? 'compared' : now < dueFrom ? 'waiting' : now <= dueTo ? 'due' : 'overdue';
    const what = KIND_LABEL[note.solutionAction!.kind] ?? 'xử lý';
    const cornerText = corner ? `góc ${corner}` : 'đúng góc đã đo';
    const day = (t: number) => new Date(t).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
    const message = state === 'waiting' ? `Đã ${what}. Đo lại ${cornerText} từ ${day(dueFrom)} đến ${day(dueTo)}.`
      : state === 'due' ? `Đến lúc đo lại ${cornerText} (hạn ${day(dueTo)}).`
      : state === 'overdue' ? `Quá hạn đo lại ${cornerText}. Đo lại để so kết quả sau khi ${what}.`
      : verdict === 'improved' ? `CRS ${cornerText} giảm ${Math.abs(delta!).toFixed(0)} điểm, vượt sai số đo. Tiếp tục theo dõi, chưa bón thêm.`
      : verdict === 'worse' ? `CRS ${cornerText} tăng ${delta!.toFixed(0)} điểm. Rà lại thoát nước, vật tư và cách đo; chưa tự bón lặp.`
      : `CRS ${cornerText} thay đổi trong phạm vi sai số đo. Giữ cách chăm sóc, đo lại lần sau để chắc chắn.`;
    return { noteId: note.id, kind: note.solutionAction!.kind, doneAt: note.createdAt, corner, state, dueFrom, dueTo, before, after, crsBefore, crsAfter, delta, verdict, message };
  }).sort((a, b) => b.doneAt - a.doneAt);
}
