import type { Garden, CornerIndex } from '../types';
import type { FirebaseReadingResult } from './firebaseService';
import { isReadingFresh } from './deviceStatus';
import { roomStorageService } from './roomStorageService';
import { encodeKey, recordForSelectedTree, storeTreeRecord } from './treeMeasurementService';
import { preparePhIndex } from './phIndex';
import { evaluateReadingQuality } from '../utils/crsCalculator';

export const INCOMING_READING_CHANGED = 'cdguard:incoming-reading-changed';
export interface IncomingSensorReading {
  id: string;
  data: NonNullable<FirebaseReadingResult['data']>;
  receivedAt: number;
  state: 'pending' | 'saved' | 'dismissed';
}
const storageKey = (owner: string) => `cdguard_sensor_inbox_v1:${encodeURIComponent(owner)}`;
function read(owner: string): IncomingSensorReading[] {
  const raw = localStorage.getItem(storageKey(owner));
  if (!raw) return [];
  try {
    const items = JSON.parse(raw);
    if (!Array.isArray(items) || items.some(item => !item || typeof item.id !== 'string' || !item.data || !['pending', 'saved', 'dismissed'].includes(item.state))) throw new Error();
    return items;
  } catch { throw new Error('Chưa đọc được bộ nhớ số đo chờ. Dữ liệu cũ vẫn được giữ.'); }
}
function write(owner: string, items: IncomingSensorReading[]) {
  localStorage.setItem(storageKey(owner), JSON.stringify(items));
  window.dispatchEvent(new Event(INCOMING_READING_CHANGED));
}
export function incomingReadingId(data: Pick<IncomingSensorReading['data'],'deviceId'|'ts'>) {
  return `sensor-${encodeKey(data.deviceId)}-${data.ts}`;
}
const historicalPackets = new Map<string, Set<string>>();
export function registerHistoricalIncomingReadings(owner: string, deviceId: string, timestamps: number[]) {
  historicalPackets.set(owner, new Set(timestamps.map(ts => incomingReadingId({deviceId,ts}))));
  window.dispatchEvent(new Event(INCOMING_READING_CHANGED));
}
function inHistory(owner: string, item: IncomingSensorReading) {
  return historicalPackets.get(owner)?.has(item.id) === true;
}
function alreadySaved(item: IncomingSensorReading) {
  return roomStorageService.getStoredMeasurements().some(record => record.id === item.id
    || record.deviceId === item.data.deviceId && record.timestamp === item.data.ts);
}
export function pendingIncomingReadings(owner: string, deviceId: string) {
  return read(owner).filter(item => item.state === 'pending' && item.data.deviceId === deviceId && !inHistory(owner,item) && !alreadySaved(item))
    .sort((a, b) => b.data.ts - a.data.ts);
}
export function enqueueIncomingReading(owner: string, reading: FirebaseReadingResult, now = Date.now()) {
  const data = reading.data;
  if (!owner || !reading.success || !data || !data.deviceId || (!Number.isFinite(data.ts) || data.ts <= 0 || data.ts > now)
    || ![data.ph, data.ec, data.moisture, data.temp].every(Number.isFinite)
    || data.ph < 0 || data.ph > 14 || data.ec < 0 || data.ec > 10
    || data.moisture < 0 || data.moisture > 100 || data.temp < -50 || data.temp > 100) return;
  const item: IncomingSensorReading = { id: incomingReadingId(data), data, receivedAt: now, state: 'pending' };
  if (inHistory(owner,item) || alreadySaved(item)) return;
  const all = read(owner), previous = all.find(old => old.id === item.id);
  if (previous) {
    if (['ph', 'ec', 'moisture', 'temp', 'n', 'p', 'k', 'gardenId', 'treeId', 'corner'].some(key =>
      previous.data[key as keyof typeof data] !== data[key as keyof typeof data])) throw new Error('Máy gửi hai số đo khác nhau cùng giờ. Hãy kiểm tra lại trước khi lưu.');
    return;
  }
  write(owner, [...all, item]);
}
export function dismissIncomingReading(owner: string, id: string) {
  write(owner, read(owner).map(item => item.id === id && item.state === 'pending' ? { ...item, state: 'dismissed' } : item));
}
export function incomingReadingIndex(garden: Garden, item: IncomingSensorReading) {
  return preparePhIndex(item.data.ph, garden, { gardenId: garden.id, treeId: item.data.treeId || 'unassigned',
    measurementId: item.id, measuredAt: item.data.ts, source: 'Số đo thiết bị nhận từ Firebase, chưa lưu vào cây' });
}
export function saveIncomingReading(owner: string, id: string, garden: Garden, treeId: string, corner: CornerIndex, confirmedQuality: boolean, now = Date.now()) {
  const all = read(owner), item = all.find(entry => entry.id === id && entry.state === 'pending');
  if (!item || inHistory(owner,item) || alreadySaved(item)) throw new Error('Số đo này đã lưu, đã có trong lịch sử hoặc đã bỏ. Không lưu thêm lần nữa.');
  if (item.data.corner && item.data.corner !== corner) throw new Error('Số đo thuộc góc khác. Hãy chọn đúng góc máy đã gửi.');
  if (evaluateReadingQuality(item.data).isSuspectReading && !confirmedQuality) throw new Error('Số đo cần kiểm tra. Hãy xác nhận sau khi đối chiếu trên máy.');
  const tree = roomStorageService.getTreeLocations(garden.id).find(candidate => candidate.id === treeId);
  if (!tree) throw new Error('Chọn cây có trong vườn trước khi lưu.');
  // The user explicitly assigns this existing packet. Keep device/tree/corner guards and its original timestamp.
  const record = recordForSelectedTree(garden, tree, { success: true, online: false, data: item.data }, 0, now, true, { corner });
  const stored = storeTreeRecord(record);
  // A storage error here never undoes the saved record; alreadySaved also suppresses it on reload.
  try { write(owner, all.map(entry => entry.id === id ? { ...entry, state: 'saved' } : entry)); }
  catch { window.dispatchEvent(new Event(INCOMING_READING_CHANGED)); }
  return stored;
}
