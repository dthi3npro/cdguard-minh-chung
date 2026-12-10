import { gardenStorage } from './gardenAccount';
import { localStorageService } from './localStorageService';
import { manualPhId } from './manualPhStorage';
import {effectiveTreeGarden} from './treeCareContext';
import {snapshotMeasurementSoil} from './measurementSoilContext';
import { fetchLatestFirebaseReading, measurementDatabaseUrl, FirebaseReadingResult, authenticatedDatabaseUrl, ensureFirebaseIdentity, ensureFirebaseUserProfile } from './firebaseService';
import { roomStorageService, DetailedMeasurement, TreeLocation } from './roomStorageService';
import { Garden, MeasurementMetadata } from '../types';
import { evaluateReadingQuality, normalizeMeasurementMetadata } from '../utils/crsCalculator';
import { isReadingFresh } from './deviceStatus';
import { readNutrientEstimates } from './nutrientEstimates';
import { preparePhIndex, PH_INDEX_VERSION } from './phIndex';
import { IS_DEMO_MODE } from './demoMode';

export function recordForSelectedTree(garden: Garden, tree: TreeLocation, reading: FirebaseReadingResult, selectedAt: number, now = Date.now(), allowExisting = false, metadata: MeasurementMetadata = {}): DetailedMeasurement {
  const data = reading.data;
  if (tree.gardenId !== garden.id) throw new Error('Cây không thuộc vườn đang chọn.');
  if (!garden.deviceId?.trim()) throw new Error('Chọn máy đo của vườn trước khi lấy số đo.');
  if (!reading.success || !data) throw new Error(reading.errorMsg || 'Chưa lấy được số đo từ Firebase. Kiểm tra mạng rồi thử lại.');
  if (data.deviceId !== garden.deviceId) throw new Error(`Vườn đang chọn máy ${garden.deviceId}, nhưng bản đo thuộc máy ${data.deviceId}. Chọn đúng máy đo trước khi lưu.`);
  if (data.ts > now + 60_000) throw new Error('Thời gian đo của thiết bị nằm trong tương lai. Hãy kiểm tra đồng hồ của máy trước khi lưu.');
  if (!allowExisting && (!isReadingFresh(data.ts, now) || data.ts < selectedAt)) throw new Error('Chưa có số đo mới sau khi chọn cây. Hãy đo cây này rồi bấm lưu.');
  if ((data.gardenId && data.gardenId !== garden.id) || (data.treeId && data.treeId !== tree.id) ||
      (!data.treeId && data.treeName && data.treeName !== tree.name)) throw new Error('Gói đo đang gắn với cây/vườn khác. Chưa lưu vào cây này.');
  if (![data.ph, data.ec, data.moisture, data.temp].every(Number.isFinite)) throw new Error('Gói đo thiếu thông số.');
  if ((data.corner && metadata.corner && data.corner !== metadata.corner) ||
      (data.siteContext && metadata.siteContext && data.siteContext !== metadata.siteContext)) throw new Error('Góc hoặc bối cảnh trên máy khác lựa chọn hiện tại. Hãy kiểm tra lại.');
  const details = { ...normalizeMeasurementMetadata(data), ...normalizeMeasurementMetadata(metadata) };
  const qualityFlags = evaluateReadingQuality({ ...data, qualityFlags: [...(data.qualityFlags || []), ...(details.qualityFlags || [])] }).qualityFlags;
  const profile=effectiveTreeGarden(garden,tree);
  const date = new Date(data.ts);
  const hour = date.getHours();
  return {
    ...details, qualityFlags, ...readNutrientEstimates(data),
    id: `sensor-${encodeKey(data.deviceId)}-${data.ts}`, gardenId: garden.id, spotId: tree.id,
    deviceId: data.deviceId, ...(data.sessionId ? {sessionId: data.sessionId} : {}), locationName: tree.name, timestamp: data.ts, savedAt: now,
    dayStr: date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }),
    timeStr: date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
    sessionName: hour < 11 ? 'Sáng' : hour < 15 ? 'Trưa' : hour < 18 ? 'Chiều' : 'Khác',
    ph: data.ph, ec: data.ec, moisture: data.moisture, temperature: data.temp,
    crs: null, crsVersion: PH_INDEX_VERSION, indexVersion: PH_INDEX_VERSION,
    soilContext:snapshotMeasurementSoil(profile,now), phIndex: preparePhIndex(data.ph, profile), syncedToCloud: false,
    simulated: false, manuallyAssigned: allowExisting,
  };
}

// Reversible encoding, including Firebase-forbidden punctuation.
export function encodeKey(value: string) { return Array.from(value).map(c => c.codePointAt(0)!.toString(16)).join('-'); }
export function measurementPath(record: DetailedMeasurement) {
  return `/tree_measurements/${encodeKey(record.gardenId)}/${encodeKey(record.spotId)}/${record.id}.json`;
}

export function manualSoilRecord(garden: Garden, tree: TreeLocation, corner: 1 | 2 | 3 | 4, form: FormData, now = Date.now()): DetailedMeasurement {
  if (tree.gardenId !== garden.id || ![1, 2, 3, 4].includes(corner)) throw new Error('Chọn đúng cây và góc đo.');
  const number = (key: string, label: string, min: number, max: number, optional = false) => {
    const raw = String(form.get(key) ?? '').trim();
    if (!raw && optional) return null;
    const value = /^-?\d+(?:[.,]\d+)?$/.test(raw) ? Number(raw.replace(',', '.')) : NaN;
    if (!Number.isFinite(value) || value < min || value > max) throw new Error(`${label} phải nằm trong khoảng ${min}–${max}.`);
    return value;
  };
  const ph = number('ph', 'pH', 0, 14)!;
  const ec = number('ec', 'EC', 0, 10)!;
  const moisture = number('moisture', 'Độ ẩm', 0, 100)!;
  const temperature = number('temperature', 'Nhiệt độ', -50, 100)!;
  const n = number('n', 'N', 0, Number.MAX_SAFE_INTEGER, true);
  const p = number('p', 'P', 0, Number.MAX_SAFE_INTEGER, true);
  const k = number('k', 'K', 0, Number.MAX_SAFE_INTEGER, true);
  const date = new Date(now);
  const profile = effectiveTreeGarden(garden, tree);
  return {
    id: manualPhId().replace(/^manual-/, 'manual-soil-'), gardenId: garden.id, spotId: tree.id,
    locationName: tree.name, timestamp: now, savedAt: now, corner,
    dayStr: date.toLocaleDateString('vi-VN'), timeStr: date.toLocaleTimeString('vi-VN'), sessionName: 'Khác',
    ph, ec, moisture, temperature, n, p, k,
    nutrientSources: { ...(n === null ? {} : { n: 'manual' }), ...(p === null ? {} : { p: 'manual' }), ...(k === null ? {} : { k: 'manual' }) },
    crs: null, crsVersion: PH_INDEX_VERSION, indexVersion: PH_INDEX_VERSION, phIndex: preparePhIndex(ph, profile),
    soilContext: snapshotMeasurementSoil(profile, now), qualityFlags: evaluateReadingQuality({ ph, ec, moisture }).qualityFlags,
    syncedToCloud: false, simulated: false, recordedInField: true, manualMethod: 'Nhập số đo đất bằng tay',
  };
}

export function storeTreeRecord(record: DetailedMeasurement) {
  if (record.simulated === true && !IS_DEMO_MODE) throw new Error('Chế độ thiết bị thật không cho tạo số đo mô phỏng.');
  const tree = roomStorageService.getTreeLocations(record.gardenId).find(t => t.id === record.spotId);
  if (!tree) throw new Error('Cây đã bị xóa. Chưa lưu số đo.');
  const raw = gardenStorage.getItem('room_measurements');
  try { if (raw && !Array.isArray(JSON.parse(raw))) throw new Error('format'); }
  catch { throw new Error('Không đọc được lịch sử trên điện thoại. Dữ liệu cũ vẫn được giữ; chưa ghi đè lịch sử.'); }
  const records = roomStorageService.getStoredMeasurements();
  const duplicate = records.find(r => r.id === record.id);
  if (duplicate && (duplicate.gardenId !== record.gardenId || duplicate.spotId !== record.spotId)) throw new Error('Gói đo này đã lưu cho cây khác. Hãy thực hiện phép đo mới.');
  if (duplicate && (duplicate.corner !== record.corner || duplicate.siteContext !== record.siteContext)) throw new Error('Số đo này đã lưu cho góc hoặc bối cảnh khác. Hãy thực hiện lần đo mới.');
  const stored = { ...(duplicate || record), qualityFlags: evaluateReadingQuality(duplicate || record).qualityFlags };
  if (!duplicate) roomStorageService.saveMeasurements([stored, ...records]);
  if (!tree.lastMeasuredAt || stored.timestamp >= tree.lastMeasuredAt) {
    roomStorageService.addOrUpdateTreeLocation({ ...tree, lastPh: stored.ph, lastEc: stored.ec,
      lastMoisture: stored.moisture, lastTemp: stored.temperature, lastCrs: stored.crs,
      lastCrsVersion: stored.crsVersion, lastMeasuredAt: stored.timestamp, lastQualityFlags: stored.qualityFlags });
  }
  return stored;
}

export async function syncTreeRecord(record: DetailedMeasurement, identity = ensureFirebaseIdentity,
  services = { ensureProfile: ensureFirebaseUserProfile, authorizeUrl: authenticatedDatabaseUrl }): Promise<boolean> {
  if (record.simulated === true || record.synthetic === true || record.gardenId==='demo-vuon-c'&&record.id.startsWith('vuon-c-')) return false;
  const owner = localStorageService.getUserProfile();
  const ownerId = owner && !owner.isDemo ? owner.id : undefined;
  const accountChanged = () => !!ownerId && localStorageService.getUserProfile()?.id !== ownerId;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  let rejectOnAbort: () => void = () => undefined;
  try {
    const sync = async () => {
      // Deterministic PUT makes retries idempotent. Local timestamp is never replaced.
      const uid = await identity();
      if (controller.signal.aborted || accountChanged() || (ownerId && uid !== ownerId)) return false;
      await services.ensureProfile(uid);
      if (controller.signal.aborted || accountChanged()) return false;
      const url = await services.authorizeUrl(measurementDatabaseUrl.replace(/\/$/, '') + `/users/${encodeURIComponent(uid)}` + measurementPath(record));
      if (controller.signal.aborted || accountChanged()) return false;
      const response = await fetch(url, {
        method: 'PUT', signal: controller.signal, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...record, syncedToCloud: true, firebaseSavedAt: record.firebaseSavedAt || { '.sv': 'timestamp' } }),
      });
      if (!response.ok) return false;
      const saved = await response.json() as DetailedMeasurement;
      if (accountChanged()) return true;
      const all = roomStorageService.getStoredMeasurements();
      roomStorageService.saveMeasurements(all.map(r => r.id === record.id ? {
        ...r, syncedToCloud: true, firebaseSavedAt: saved.firebaseSavedAt,
      } : r));
      return true;
    };
    return await Promise.race([sync(), new Promise<never>((_, reject) => {
      rejectOnAbort = () => reject(new Error('Timeout saving measurement'));
      controller.signal.addEventListener('abort', rejectOnAbort, { once: true });
      if (controller.signal.aborted) rejectOnAbort();
    })]);
  } catch { return false; }
  finally { clearTimeout(timeout); controller.signal.removeEventListener('abort', rejectOnAbort); }
}

let retrying = false;
export async function retryPendingTreeMeasurements(manualOnly = false) {
  if (retrying) return;
  retrying = true;
  try {
    const pending = roomStorageService.getStoredMeasurements().filter(r => r.simulated !== true && !r.importedFromBackup && !r.syncedToCloud
      && (r.id.startsWith('manual-soil-') || (!manualOnly && r.deviceId && r.id.startsWith('sensor-'))));
    for (const record of pending) { if (!await syncTreeRecord(record)) break; }
  } finally { retrying = false; }
}

export async function saveSelectedTree(garden: Garden, tree: TreeLocation, selectedAt: number) {
  const reading = await fetchLatestFirebaseReading();
  const record = storeTreeRecord(recordForSelectedTree(garden, tree, reading, selectedAt));
  const synced = record.syncedToCloud || await syncTreeRecord(record);
  return { record, synced };
}
