import type { NutrientEstimates } from './nutrientEstimates';
import { validJournalDate } from './fertilizerJournal';

type MonitoringTree = { id: string; spotNumber: number };
export function monitoringTreeId(row: { spotId?: string; locationName: string }, trees: MonitoringTree[]): string | undefined {
  if (row.spotId) return trees.some(tree => tree.id === row.spotId) ? row.spotId : undefined;
  // Only unbound legacy records may resolve by an exact tree number in their name.
  return trees.find(tree => new RegExp(`Cây\\s*0*${tree.spotNumber}(?!\\d)`, 'i').test(row.locationName))?.id;
}
export function inMonitoringScope(row: { gardenId?: string; spotId?: string; locationName: string }, gardenId: string, treeId: string, trees: MonitoringTree[]) {
  return (!row.gardenId || row.gardenId === gardenId) && (treeId === 'all' || monitoringTreeId(row, trees) === treeId);
}

export function monitoringDay(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function inMonitoringWindow(timestamp: number, options: { now: number; hours?: number; from?: string; to?: string; day?: string }) {
  if (!Number.isFinite(timestamp) || timestamp <= 0) return false;
  if (options.from && !validJournalDate(options.from) || options.to && !validJournalDate(options.to)) return false;
  if (options.hours && (timestamp < options.now - options.hours * 3600000 || timestamp > options.now)) return false;
  const from = options.from ? new Date(`${options.from}T00:00:00`).getTime() : -Infinity;
  const to = options.to ? new Date(`${options.to}T23:59:59.999`).getTime() : Infinity;
  if (Number.isNaN(from) || Number.isNaN(to) || from > to || timestamp < from || timestamp > to) return false;
  return !options.day || options.day === 'all' || monitoringDay(timestamp) === options.day;
}

interface ExportReading extends NutrientEstimates {
  id: string; timestamp: number; gardenId?: string; spotId?: string; locationName: string;
  ph: number; ec: number; moisture: number; temperature: number;
  crs: number | null; crsVersion?: string; corner?: number; savedAt?: number; firebaseSavedAt?: number;
}
const numeric = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : '';
const nutrient = (value: unknown) => typeof value === 'number' && value >= 0 ? numeric(value) : '';
function csvCell(value: unknown): string {
  const text = String(value ?? '');
  // Text from tree names/notes must not become spreadsheet formulas.
  const safe = typeof value === 'string' && /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}
export function monitoringCSV(readings: ExportReading[], gardenId: string): string {
  const headers = ['Mã bản ghi', 'Vườn', 'Mã cây', 'Tên cây', 'Góc', 'Thời gian đo gốc (ms)', 'Ngày giờ đo', 'Lưu trên máy (ms)', 'Lưu hệ thống (ms)',
    'pH', 'EC (dS/m)', 'Độ ẩm (%)', 'Nhiệt độ (°C)', 'N', 'P', 'K', 'Nguồn N', 'Nguồn P', 'Nguồn K',
    'N cảm biến ban đầu', 'P cảm biến ban đầu', 'K cảm biến ban đầu', 'Đơn vị N/P/K', 'CRS lịch sử', 'Phiên bản CRS'];
  const rows = readings.filter(row => !row.gardenId || row.gardenId === gardenId).map(row => [
    row.id, row.gardenId || gardenId, row.spotId || '', row.locationName, row.corner ?? '', row.timestamp,
    new Date(row.timestamp).toLocaleString('vi-VN'), numeric(row.savedAt), numeric(row.firebaseSavedAt),
    numeric(row.ph), numeric(row.ec), numeric(row.moisture), numeric(row.temperature),
    ...(['n', 'p', 'k'] as const).map(key => nutrient(row[key])),
    ...(['n', 'p', 'k'] as const).map(key => nutrient(row[key]) === '' ? '' : row.nutrientSources?.[key] === 'sensor' ? 'Cảm biến' : row.nutrientSources?.[key] === 'manual' ? 'Nhập tay' : 'Chưa ghi nguồn'),
    ...(['n', 'p', 'k'] as const).map(key => nutrient(row.sensorNutrients?.[key])),
    'Chưa ghi đơn vị', numeric(row.crs), row.crsVersion || '',
  ]);
  return '\uFEFF' + [headers, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n');
}
