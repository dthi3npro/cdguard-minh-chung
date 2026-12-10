import { gardenStorage } from './gardenAccount';
import { addReading } from '../data/firebaseRepository';
import type { ReadingV2 } from '../data/schemaV2';
import { ensureFirebaseIdentity } from './firebaseService';
import { roomStorageService } from './roomStorageService';

export interface PendingMeasurement {
  id: string;
  ownerUid: string;
  gardenId: string;
  recordId: string;
  payload: Omit<ReadingV2, 'ts'>;
  queuedAt: number;
}
const KEY = 'cdguard_measurement_outbox_v1';
const EVENT = 'cdguard:outbox-changed';
let syncing: Promise<number> | null = null;

export function pendingMeasurements(): PendingMeasurement[] {
  const value = JSON.parse(gardenStorage.getItem(KEY) || '[]');
  if (!Array.isArray(value) || value.some(item => !item || typeof item.ownerUid !== 'string' || typeof item.recordId !== 'string' || typeof item.gardenId !== 'string' || !item.payload?.measurementId || typeof item.payload.treeId !== 'string')) throw new Error('Chưa đọc được danh sách chờ đồng bộ.');
  return value;
}
function write(entries: PendingMeasurement[]) {
  gardenStorage.setItem(KEY, JSON.stringify(entries));
  window.dispatchEvent(new Event(EVENT));
}
export function queueMeasurement(input: Omit<PendingMeasurement, 'id' | 'queuedAt'>) {
  if (!input.ownerUid || !input.payload.measurementId) throw new Error('Thiếu thông tin phiên đo để lưu dữ liệu.');
  const id = `${input.ownerUid}:${input.recordId}`;
  const entries = pendingMeasurements();
  if (!entries.some(item => item.id === id)) write([...entries, { ...input, id, queuedAt: Date.now() }]);
}
export function subscribeOutbox(listener: () => void) {
  window.addEventListener(EVENT, listener);
  const storage = (event: StorageEvent) => { if (event.key === KEY) listener(); };
  window.addEventListener('storage', storage);
  return () => { window.removeEventListener(EVENT, listener); window.removeEventListener('storage', storage); };
}

// Only records explicitly saved by the user enter this queue. The same measurement
// ID is sent on every retry, so a lost acknowledgement cannot create duplicates.
export function syncMeasurementOutbox(dependencies:{online?:()=>boolean;identity?:()=>Promise<string>;send?:typeof addReading}={}): Promise<number> {
  if (syncing) return syncing;
  const online=dependencies.online??(()=>navigator.onLine),identity=dependencies.identity??ensureFirebaseIdentity,send=dependencies.send??addReading;
  syncing = (async () => {
    if (!online() || !pendingMeasurements().length) return 0;
    const uid = await identity();
    let count = 0;
    for (const entry of pendingMeasurements().filter(item => item.ownerUid === uid)) {
      if (!online()) break;
      const record = roomStorageService.getStoredMeasurements().find(item => item.id === entry.recordId);
      if (!record) { write(pendingMeasurements().filter(item => item.id !== entry.id)); continue; }
      if (record.gardenId !== entry.gardenId || record.spotId !== entry.payload.treeId) throw new Error('Bản ghi chờ lưu không khớp vườn hoặc cây. Chưa gửi dữ liệu.');
      await send(entry.gardenId, entry.payload);
      roomStorageService.saveMeasurements(roomStorageService.getStoredMeasurements().map(item =>
        item.id === entry.recordId ? { ...item, syncedToCloud: true } : item));
      write(pendingMeasurements().filter(item => item.id !== entry.id));
      window.dispatchEvent(new Event('cdguard:trees-changed'));
      count++;
    }
    return count;
  })().finally(() => { syncing = null; });
  return syncing;
}
