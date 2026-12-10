import { gardenStorage } from './gardenAccount';
import { FERTILIZER_TYPES, FERTILIZER_UNITS, type FertilizerType, type FertilizerUnit } from '../config/fertilizerParams';
import type { FertilizerLogItem } from './roomStorageService';
export interface FertilizerEntry extends FertilizerLogItem {
  fertilizerType: FertilizerType; amount: number; unit: FertilizerUnit; createdAt: number; updatedAt: number;
}
export interface FertilizerInput {
  gardenId: string; spotId?: string; dateStr: string; fertilizerType: FertilizerType; amount: number; unit: FertilizerUnit; notes?: string;
}
export const FERTILIZER_EVENT = 'cdguard:fertilizers-changed';
const KEY = 'room_fertilizer_logs';
export function validJournalDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
function read(): FertilizerLogItem[] {
  try {
    const rows: unknown = JSON.parse(gardenStorage.getItem(KEY) || '[]');
    if (!Array.isArray(rows) || rows.some(row => !row || typeof row !== 'object' || typeof row.id !== 'string' || typeof row.gardenId !== 'string')) throw new Error();
    return rows;
  } catch { throw new Error('Không đọc được nhật ký bón phân; dữ liệu cũ vẫn được giữ.'); }
}
function write(rows: FertilizerLogItem[]) {
  try { gardenStorage.setItem(KEY, JSON.stringify(rows)); }
  catch { throw new Error('Chưa lưu được nhật ký bón phân. Hãy kiểm tra bộ nhớ thiết bị.'); }
  window.dispatchEvent(new Event(FERTILIZER_EVENT));
}
export const fertilizerJournal = {
  list(gardenId: string): FertilizerLogItem[] { return read().filter(row => row.gardenId === gardenId && row.type === 'fertilizer').sort((a, b) => b.dateStr.localeCompare(a.dateStr)); },
  save(input: FertilizerInput, id?: string): FertilizerEntry {
    if (!input.gardenId.trim() || !validJournalDate(input.dateStr)) throw new Error('Vườn hoặc ngày bón chưa hợp lệ.');
    const fertilizer = FERTILIZER_TYPES.find(option => option.value === input.fertilizerType);
    if (!fertilizer || !FERTILIZER_UNITS.includes(input.unit) || !Number.isFinite(input.amount) || input.amount <= 0) throw new Error('Hãy nhập loại phân, lượng dương và đơn vị hợp lệ.');
    if ((input.notes || '').length > 4000) throw new Error('Ghi chú tối đa 4.000 ký tự.');
    const rows = read(); const previous = id ? rows.find(row => row.id === id) : undefined;
    if (id && (!previous || previous.gardenId !== input.gardenId)) throw new Error('Không tìm thấy nhật ký trong vườn này.');
    const now = Date.now();
    const entry: FertilizerEntry = { ...previous, ...input, id: id || `fert-${crypto.randomUUID()}`, type: 'fertilizer',
      productName: fertilizer.label, dosage: `${input.amount} ${input.unit}`, purpose: previous?.purpose || '', notes: input.notes?.trim() || '',
      createdAt: (previous as FertilizerEntry)?.createdAt || now, updatedAt: now };
    write([entry, ...rows.filter(row => row.id !== entry.id)]); return entry;
  },
  remove(gardenId: string, id: string) { write(read().filter(row => !(row.gardenId === gardenId && row.id === id))); },
  subscribe(listener: () => void) {
    window.addEventListener(FERTILIZER_EVENT, listener); window.addEventListener('storage', listener);
    return () => { window.removeEventListener(FERTILIZER_EVENT, listener); window.removeEventListener('storage', listener); };
  },
};
