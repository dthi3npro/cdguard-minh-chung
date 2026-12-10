import { fieldJournal, type FieldNote } from './fieldJournalService';

/**
 * Ô tick của Giải pháp CRS và Chăm sóc ghi thành ghi chép trong nhật ký vườn (theo tài khoản, có trong bản sao lưu),
 * để phần cá nhân hóa, trợ lý và "trước/sau xử lý" dùng lại được. Bỏ tick thì xóa đúng ghi chép đó.
 */
export type CareSource = NonNullable<FieldNote['careAction']>['source'];
export interface TickInput { gardenId: string; treeId: string; source: CareSource; id: string; label: string; status?: string; limeReadingId?: string; afterReadingAt?: number }
const DAY = 86_400_000;

export function careTicks(gardenId: string, treeId: string, source: CareSource): Map<string, FieldNote> {
  let notes: FieldNote[] = [];
  try { notes = fieldJournal.listNotes(gardenId); } catch { return new Map(); }
  const map = new Map<string, FieldNote>();
  for (const n of notes) if (n.treeId === treeId && n.careAction?.source === source && !map.has(n.careAction.id)) map.set(n.careAction.id, n);
  return map;
}
/** Mốc kiểm tra của app sau khi tick bón vôi. */
export function limeFollowUps(gardenId: string, treeId: string, treeName: string, at: number) {
  const key = (k: string) => `lime-followup:${treeId}:${new Date(at).toISOString().slice(0, 10)}:${k}`;
  return [
    { key: key('organic'), title: `Rà lịch hữu cơ của ${treeName}`, detail: 'Ngày 15 là mốc nhắc xem lịch của cây. Nếu áp dụng quy trình trái vụ Nam Bộ, bón hữu cơ hoai riêng đợt sau vôi 15–20 ngày, theo lượng đã lên kế hoạch.', dueAt: at + 15 * DAY },
    { key: key('d14'), title: `Đo 4 góc ${treeName} (mốc 14 ngày sau vôi)`, detail: 'Mốc theo dõi của app. Dùng lại vị trí, độ sâu và phương pháp đo cũ để đối chiếu pH.', dueAt: at + 14 * DAY },
    { key: key('d35'), title: `Đo 4 góc ${treeName} (mốc 35 ngày sau vôi)`, detail: 'Mốc xem lại của app. Đối chiếu pH, lịch vôi và điều kiện vùng rễ trước khi tính đợt khác.', dueAt: at + 35 * DAY },
  ].map(t => ({ ...t, gardenId, treeId }));
}
export function setCareTick(input: TickInput, on: boolean, treeName = 'cây này') {
  const existing = careTicks(input.gardenId, input.treeId, input.source).get(input.id);
  if (!on) {
    if (existing) {
      const sameDay = (at: number) => new Date(at).toISOString().slice(0, 10);
      const otherLime = existing.solutionAction?.kind === 'lime' && fieldJournal.listNotes(input.gardenId).some(n => n.id !== existing.id
        && n.treeId === input.treeId && n.solutionAction?.kind === 'lime' && sameDay(n.createdAt) === sameDay(existing.createdAt));
      const taskKeys = existing.solutionAction?.kind === 'lime' && !otherLime
        ? limeFollowUps(input.gardenId, input.treeId, treeName, existing.createdAt).map(t => t.key) : [];
      fieldJournal.removeNote(existing.id, input.gardenId, input.treeId, taskKeys);
    }
    return null;
  }
  if (existing && existing.careAction?.status === input.status && existing.createdAt >= (input.afterReadingAt ?? 0)) return existing;
  return fieldJournal.addNote({ gardenId: input.gardenId, treeId: input.treeId, kind: 'note', text: `Đã làm: ${input.label}`,
    careAction: { source: input.source, id: input.id, status: input.status },
    ...(input.limeReadingId ? { solutionAction: { readingId: input.limeReadingId, kind: 'lime' as const } } : {}) },
    input.limeReadingId ? at => limeFollowUps(input.gardenId, input.treeId, treeName, at).map(({ key, ...task }) => ({
      ...task, source: 'ai', recommendationKey: key,
    })) : undefined);
}
