import {phiYenReview} from '../data/phiYenReadings';
import type { Garden } from '../types';
import type { ReadingV2 } from '../data/schemaV2';
import { firebaseKey } from '../data/firebaseRepository';
import { authenticatedDatabaseUrl, ensureFirebaseIdentity, measurementDatabaseUrl, parseFirebaseTimestamp } from './firebaseService';
import { roomStorageService, type DetailedMeasurement } from './roomStorageService';
import { encodeKey } from './treeMeasurementService';
import { isRecordedFieldMeasurement, type SoilObservation } from './soilRuleAnalysis';
import { evaluateReadingQuality, normalizeMeasurementMetadata } from '../utils/crsCalculator';

export interface AnalysisMeasurements {
  observations: SoilObservation[];
  cloudCount: number;
  cloudStatus: 'connected' | 'partial' | 'unavailable';
}

function localObservations(gardenId: string): SoilObservation[] {
  return roomStorageService.getMeasurements(gardenId).map(record => ({
    ...normalizeMeasurementMetadata(record), qualityFlags: evaluateReadingQuality(record).qualityFlags,
    id: record.id,
    treeId: record.spotId,
    ph: record.ph, ec: record.ec, moisture: record.moisture, temperature: record.temperature,
    timestamp: record.timestamp, crs: record.crs, crsVersion: record.crsVersion,
    simulated: record.simulated === true || /^demo[-_]/i.test(record.id) || /mô phỏng/i.test(record.notes || '')
      ? true : record.simulated === false || !!record.deviceId && record.id.startsWith('sensor-') ? false : undefined,
    quality: record.quality ? { score: record.quality.score } : undefined,
    recordedInField: isRecordedFieldMeasurement(gardenId, record.id),
    origin: 'Thiết bị này',
  }));
}

async function readCloud<T>(path: string, signal: AbortSignal): Promise<T> {
  const url = await authenticatedDatabaseUrl(`${measurementDatabaseUrl.replace(/\/$/, '')}${path}`);
  const response = await fetch(url, { signal, cache: 'no-store' });
  if (!response.ok) throw new Error(`Firebase HTTP ${response.status}`);
  return await response.json() as T;
}

function v2Observations(garden: Garden, records: Record<string, ReadingV2> | null): SoilObservation[] {
  return Object.entries(records || {}).flatMap(([key, row]): SoilObservation[] => {
    if (!row || typeof row !== 'object' || typeof row.treeId !== 'string') return [];
    if ([key,row.measurementId || ''].some(id=>phiYenReview({gardenId:garden.id,id}).excluded)) return [];
    const timestamp = parseFirebaseTimestamp(row.tsDevice) || parseFirebaseTimestamp(row.ts);
    if (!timestamp || ![row.ph, row.ec, row.moisture, row.temp].every(Number.isFinite)) return [];
    return [{
      id: `firebase:${garden.id}:${key}`, treeId: row.treeId,
      ...normalizeMeasurementMetadata(row), qualityFlags: evaluateReadingQuality(row).qualityFlags,
      ph: row.ph, ec: row.ec, moisture: row.moisture, temperature: row.temp,
      timestamp, firebaseSavedAt: parseFirebaseTimestamp(row.ts),
      crs: row.crs?.value, crsVersion: row.crs?.version,
      quality: row.quality ? { score: row.quality.score } : undefined,
      simulated: row.simulated, recordedInField: isRecordedFieldMeasurement(garden.id, key)
        || isRecordedFieldMeasurement(garden.id, row.measurementId || ''), origin: 'Firebase',
    }];
  });
}

function treeObservations(garden: Garden, records: Record<string, Record<string, DetailedMeasurement>> | null): SoilObservation[] {
  return Object.values(records || {}).flatMap(treeRecords => Object.entries(treeRecords || {}).flatMap(([key, row]): SoilObservation[] => {
    if (!row || typeof row !== 'object' || row.gardenId !== garden.id || typeof row.spotId !== 'string') return [];
    if ([key,row.id].some(id=>phiYenReview({gardenId:garden.id,id}).excluded)) return [];
    const timestamp = parseFirebaseTimestamp(row.timestamp);
    if (!timestamp || ![row.ph, row.ec, row.moisture, row.temperature].every(Number.isFinite)) return [];
    return [{
      id: `firebase:tree:${garden.id}:${key}`, treeId: row.spotId,
      ...normalizeMeasurementMetadata(row), qualityFlags: evaluateReadingQuality(row).qualityFlags,
      ph: row.ph, ec: row.ec, moisture: row.moisture, temperature: row.temperature,
      timestamp, firebaseSavedAt: parseFirebaseTimestamp(row.firebaseSavedAt),
      crs: row.crs, crsVersion: row.crsVersion,
      quality: row.quality ? { score: row.quality.score } : undefined,
      simulated: row.simulated === false ? false : row.simulated === true ? true : undefined,
      recordedInField: isRecordedFieldMeasurement(garden.id, key) || isRecordedFieldMeasurement(garden.id, row.id),
      origin: 'Firebase',
    }];
  }));
}

/** Reads saved measurements from both CDGuard Firebase schemas. /latest is only a device cache. */
export async function getAnalysisMeasurements(garden: Garden): Promise<AnalysisMeasurements> {
  const local = localObservations(garden.id);
  const controller = new AbortController();
  const fallback: AnalysisMeasurements = { observations: local, cloudCount: 0, cloudStatus: 'unavailable' };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return fallback;
  let timeout: ReturnType<typeof setTimeout>;
  try {
    const cloudRead = (async (): Promise<AnalysisMeasurements> => {
      const uid = await ensureFirebaseIdentity();
      if (controller.signal.aborted) return fallback;
      const [v2, perTree] = await Promise.allSettled([
        readCloud<Record<string, ReadingV2> | null>(`/readings/${firebaseKey(garden.id)}.json?orderBy=${encodeURIComponent('"ts"')}&limitToLast=500`, controller.signal),
        readCloud<Record<string, Record<string, DetailedMeasurement>> | null>(`/users/${encodeURIComponent(uid)}/tree_measurements/${encodeKey(garden.id)}.json`, controller.signal),
      ]);
      const cloud = [
        ...(v2.status === 'fulfilled' ? v2Observations(garden, v2.value) : []),
        ...(perTree.status === 'fulfilled' ? treeObservations(garden, perTree.value) : []),
      ];
      const seen = new Set<string>();
      const uniqueCloud = cloud.filter(row => {
        const key = `${row.treeId}:${row.timestamp}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      return {
        observations: [...uniqueCloud, ...local.filter(row => !seen.has(`${row.treeId}:${row.timestamp}`))],
        cloudCount: uniqueCloud.length,
        cloudStatus: v2.status === 'fulfilled' && perTree.status === 'fulfilled' ? 'connected'
          : v2.status === 'fulfilled' || perTree.status === 'fulfilled' ? 'partial' : 'unavailable',
      };
    })();
    return await Promise.race([
      cloudRead,
      new Promise<AnalysisMeasurements>(resolve => {
        timeout = setTimeout(() => { controller.abort(); resolve(fallback); }, 6000);
      }),
    ]);
  } catch {
    return fallback;
  } finally { clearTimeout(timeout!); }
}
