import { authenticatedDatabaseUrl, measurementDatabaseUrl } from './firebaseService';
import type { MeasurementMetadata } from '../types';
import { evaluateReadingQuality, normalizeMeasurementMetadata } from '../utils/crsCalculator';
import { readSensorNutrients, type NutrientEstimates } from './nutrientEstimates';

export interface RealtimeReading extends MeasurementMetadata, NutrientEstimates {
  key: string;
  deviceId: string;
  measurementId?: string;
  gardenId?: string;
  treeId?: string;
  sessionId?: string;
  sampleCount?: number;
  ts: number;
  ph: number;
  ec: number; // µS/cm, exactly as sent by the sensor
  moisture: number;
  temp: number;
}

export interface ExpectedReading {
  corner?: import('../types').CornerIndex;
  deviceId: string;
  gardenId: string;
  treeId: string;
  sessionId: string;
  selectedAt: number;
}

export function parseRealtimeReading(json: unknown, expected?: ExpectedReading): RealtimeReading {
  if (!json || typeof json !== 'object' || Array.isArray(json)) throw new Error('Chưa nhận được số đo. Hãy đo rồi lấy lại.');
  const entries = Object.entries(json as Record<string, unknown>).sort(([a], [b]) => b.localeCompare(a));
  const match = expected ? entries.find(([, value]) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    const record = value as Record<string, unknown>;
    return record.device_id === expected.deviceId && record.garden_id === expected.gardenId
      && record.tree_id === expected.treeId && record.session_id === expected.sessionId;
  }) : entries[0];
  const key = match?.[0];
  if (!key) throw new Error(expected
    ? 'Máy chưa gửi bản ghi mang đúng mã cây và phiên. Cần cập nhật firmware rồi đo lại.'
    : 'Chưa nhận được số đo. Hãy đo rồi lấy lại.');
  const record = match[1] as Record<string, unknown>;
  const v = record.values as Record<string, unknown> | undefined;
  if (record.device_id !== (expected?.deviceId || 'esp32-01')) throw new Error('Bản ghi không thuộc đúng máy đo.');
  if (expected && (typeof record.measurement_id !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(record.measurement_id)
    || typeof record.ts !== 'number' || record.ts <= expected.selectedAt)) {
    throw new Error('Chưa có lần đo mới đúng cây và phiên đã chọn. Hãy bấm nút máy rồi lấy lại.');
  }
  if (!v || ![v.ph, v.ec, v.moisture, v.temp, record.ts].every(value => typeof value === 'number' && Number.isFinite(value))) {
    throw new Error('Gói đo thiếu thông số hoặc có giá trị không hợp lệ. Hãy đo lại.');
  }
  const values = v as { ph: number; ec: number; moisture: number; temp: number };
  const ts = record.ts as number;
  if (ts <= 0 || values.ph < 0 || values.ph > 14 || values.ec < 0 || values.ec > 10000
    || values.moisture < 0 || values.moisture > 100 || values.temp < -50 || values.temp > 100) {
    throw new Error('Gói đo thiếu thông số hoặc có giá trị không hợp lệ. Hãy đo lại.');
  }
  const metadata = normalizeMeasurementMetadata(record as MeasurementMetadata);
  if (expected?.corner && metadata.corner && metadata.corner !== expected.corner) throw new Error('Số đo thuộc góc khác. Hãy kiểm tra máy.');
  if (expected?.corner) metadata.corner = expected.corner;
  return { ...metadata, qualityFlags: evaluateReadingQuality({ ...values, ...metadata, ecUnit: 'µS/cm' }).qualityFlags,
    key, deviceId: record.device_id as string, ts,
    measurementId: record.measurement_id as string | undefined,
    gardenId: record.garden_id as string | undefined, treeId: record.tree_id as string | undefined,
    sessionId: record.session_id as string | undefined,
    sampleCount: typeof record.sample_count === 'number' && Number.isInteger(record.sample_count) && record.sample_count > 0
      ? record.sample_count : undefined,
    ...readSensorNutrients({ ...v, nutrientSources: record.nutrientSources ?? v.nutrientSources, sensorNutrients: record.sensorNutrients ?? v.sensorNutrients }), ph: values.ph, ec: values.ec, moisture: values.moisture, temp: values.temp };
}

export async function fetchRealtimeReading(signal?: AbortSignal, expected?: ExpectedReading): Promise<RealtimeReading> {
  if (!expected) throw new Error('Hãy chọn cây và chuẩn bị phiên đo trước khi lấy số từ máy.');
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  if (signal?.aborted) controller.abort();
  const timer = setTimeout(abort, 10000);
  try {
    const url = await authenticatedDatabaseUrl(`${measurementDatabaseUrl.replace(/\/$/, '')}/data.json?orderBy=%22%24key%22&limitToLast=20`);
    const response = await fetch(url, {
      signal: controller.signal, cache: 'no-store', headers: { Accept: 'application/json' },
    });
    if (!response.ok) throw new Error('Chưa lấy được số đo. Kiểm tra kết nối và thử lại.');
    return parseRealtimeReading(await response.json(), expected);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}
