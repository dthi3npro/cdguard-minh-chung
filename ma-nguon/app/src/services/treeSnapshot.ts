import type { Garden, MeasurementMetadata } from '../types';
import type { TreeLocation, DetailedMeasurement } from './roomStorageService';
import { evaluateReadingQuality, normalizeMeasurementMetadata } from '../utils/crsCalculator';
import { PH_INDEX_VERSION } from './phIndex';

export interface TreeSnapshot {
  version: 1; gardenId: string; gardenName: string; treeId: string; name: string; variety: string;
  row?: number; col?: number; createdAt: number;
  reading?: MeasurementMetadata & { ph: number; ec: number; moisture: number; temp: number; crs: number | null; measuredAt: number; crsVersion?: string; indexVersion?: string };
}
const MAX_PAYLOAD = 1800;
export function createTreeSnapshotUrl(garden: Garden, tree: TreeLocation, reading?: DetailedMeasurement): string {
  const snapshot: TreeSnapshot = { version: 1, gardenId: garden.id, gardenName: garden.name.slice(0, 160), treeId: tree.id,
    name: tree.name.slice(0, 120), variety: tree.variety.slice(0, 120), row: tree.row, col: tree.col, createdAt: Date.now(),
    ...(reading ? { reading: { ph: reading.ph, ec: reading.ec, moisture: reading.moisture, temp: reading.temperature, crs: reading.crs,
      measuredAt: reading.timestamp, crsVersion: reading.crsVersion, indexVersion: reading.indexVersion, ...normalizeMeasurementMetadata(reading), qualityFlags: evaluateReadingQuality(reading).qualityFlags } } : {}),
  };
  const packed = { v: 1, g: snapshot.gardenId, gn: snapshot.gardenName, t: snapshot.treeId, n: snapshot.name, c: snapshot.variety,
    r: snapshot.row, p: snapshot.col, at: snapshot.createdAt, s: snapshot.reading };
  const bytes = new TextEncoder().encode(JSON.stringify(packed));
  const payload = btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  if (payload.length > MAX_PAYLOAD) throw new Error('Tên hoặc mã cây quá dài để tạo QR. Hãy rút gọn tên cây/vườn trước khi tạo mã.');
  // Native WebView localhost links cannot be opened on a second phone.
  const origin = /^(capacitor|ionic):|^https?:\/\/localhost(?:[:/]|$)/.test(window.location.href)
    ? 'https://cdguard-vuon.thenpc47.chatgpt.site' : window.location.origin;
  const url = new URL('/', origin); url.searchParams.set('garden', snapshot.gardenId); url.searchParams.set('tree', snapshot.treeId); url.searchParams.set('snapshot', payload);
  if (url.toString().length > 2200) throw new Error('Thông tin quá dài để in QR rõ nét. Hãy rút gọn tên/mã cây và tạo lại.');
  readTreeSnapshot(url);
  return url.toString();
}
export function readTreeSnapshot(url: URL): TreeSnapshot | null {
  const payload = url.searchParams.get('snapshot');
  if (payload === null) return null;
  try {
    if (!/^[\w-]+$/.test(payload) || payload.length > MAX_PAYLOAD) throw new Error('size');
    const binary = atob(payload.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - payload.length % 4) % 4));
    const v = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, c => c.charCodeAt(0))));
    const string = (value: unknown, max: number, empty = false): value is string => typeof value === 'string' && (empty || !!value.trim()) && value.length <= max;
    const position = (value: unknown) => value === undefined || typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 999;
    if (!v || v.v !== 1 || !string(v.g, 300) || !string(v.t, 500) || !string(v.gn, 160) || !string(v.n, 120) || !string(v.c, 120, true)
      || !position(v.r) || !position(v.p) || !Number.isFinite(v.at) || v.at <= 0 || v.at > Date.now() + 60_000
      || url.searchParams.get('garden') !== v.g || url.searchParams.get('tree') !== v.t) throw new Error('fields');
    let reading: TreeSnapshot['reading'];
    if (v.s !== undefined) {
      const s = v.s;
      if (!s || ![s.ph, s.ec, s.moisture, s.temp, s.measuredAt].every(Number.isFinite)
        || !(Number.isFinite(s.crs) || s.crs === null && s.indexVersion === PH_INDEX_VERSION)
        || s.ph < 0 || s.ph > 14 || s.ec < 0 || s.ec > 10 || s.moisture < 0 || s.moisture > 100 || s.temp < -50 || s.temp > 100 || s.crs < 0 || s.crs > 100
        || s.measuredAt <= 0 || s.measuredAt > v.at + 60_000) throw new Error('reading');
      const metadata = normalizeMeasurementMetadata(s);
      if (s.corner !== undefined && metadata.corner !== s.corner || s.siteContext !== undefined && metadata.siteContext !== s.siteContext
        || s.qualityFlags !== undefined && (!Array.isArray(s.qualityFlags) || s.qualityFlags.length !== metadata.qualityFlags?.length)) throw new Error('metadata');
      reading = { ph: s.ph, ec: s.ec, moisture: s.moisture, temp: s.temp, crs: s.crs, measuredAt: s.measuredAt,
        crsVersion: string(s.crsVersion, 40) ? s.crsVersion : undefined, indexVersion: string(s.indexVersion, 40) ? s.indexVersion : undefined, ...metadata, qualityFlags: evaluateReadingQuality(s).qualityFlags };
    }
    return { version: 1, gardenId: v.g, gardenName: v.gn, treeId: v.t, name: v.n, variety: v.c, row: v.r, col: v.p, createdAt: v.at, reading };
  } catch { throw new Error('Thẻ QR thiếu dữ liệu, bị sửa hoặc không còn đúng định dạng. Hãy nhờ người tạo xuất mã mới.'); }
}
