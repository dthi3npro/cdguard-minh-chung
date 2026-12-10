import { readingPhIndex } from './phIndex';
import type { AnalysisMeasurements } from './analysisMeasurements';
import { isValidSoilObservation } from './soilRuleAnalysis';
import { analyzeSoilObservations, type SoilObservation, type SoilAnalysisScope } from './soilRuleAnalysis';
import type { MeasurementMetadata } from '../types';
import { normalizeMeasurementMetadata } from '../utils/crsCalculator';

/** Resolve the displayed CRS from the exact record selected by the report analysis. */
export function analyzeReportMeasurements(garden: Parameters<typeof readingPhIndex>[0],
  rows: (Omit<SoilObservation, 'crs'> & {crs?: number | null; gardenId?: string; spotId?: string})[],
  scope: SoilAnalysisScope = {}, now = Date.now()) {
  const observations = rows.filter(row => !row.gardenId || row.gardenId === garden.id)
    .map(row => ({...row, treeId: row.treeId || row.spotId, crs: row.crs ?? undefined}));
  const analysis = analyzeSoilObservations(observations, scope, now, garden);
  const row = observations.find(row => row.id === analysis.latestRecordId && row.timestamp === analysis.latestMeasuredAt);
  const reading = row?.id ? {...row, id: row.id, gardenId: garden.id, spotId: row.treeId || ''} : undefined;
  return {analysis, reading};
}

export interface ReportMeasurement extends MeasurementMetadata {
  id?: string;
  spotId: string;
  timestamp: number;
  ph: number;
  ec: number;
  moisture: number;
  temperature: number;
  origin: 'Firebase' | 'Thiết bị này' | 'Chưa rõ nguồn';
  simulated?: boolean;
}

/** Keep only plausible, non-demo samples and prefer Firebase over a local copy. */
export function prepareReportMeasurements(snapshot: AnalysisMeasurements, now = Date.now()): ReportMeasurement[] {
  const seen = new Set<string>();
  return [...snapshot.observations]
    .filter(row => typeof row.treeId === 'string' && row.treeId.length > 0 && row.simulated !== true
      && Number.isFinite(row.timestamp) && row.timestamp > 0 && row.timestamp <= now + 5 * 60_000
      && isValidSoilObservation(row))
    .sort((a, b) => (a.origin === 'Firebase' ? -1 : 1) - (b.origin === 'Firebase' ? -1 : 1))
    .filter(row => {
      const key = `${row.treeId}:${row.timestamp}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .map(row => ({
      id: row.id, spotId: row.treeId!, timestamp: row.timestamp,
      ...normalizeMeasurementMetadata(row),
      ph: row.ph, ec: row.ec, moisture: row.moisture, temperature: row.temperature,
      origin: row.origin || 'Chưa rõ nguồn', simulated: row.simulated,
    }));
}

/** Current calculation from one source record; never from a round mean. */
export function reportCurrentCrs(garden: Parameters<typeof readingPhIndex>[0], row?: AnalysisMeasurements['observations'][number]) {
  const model = row && readingPhIndex(garden, { ...row, id: row.id || '', gardenId: garden.id, spotId: row.treeId || '' }).analysis;
  return {
    current: model?.crsRaw != null ? `CRS tính hiện tại: ${model.crsDisplay!.toLocaleString('vi-VN', {minimumFractionDigits:2,maximumFractionDigits:2})}/100 · ${model.band.label} · ${model.version}`
      : model ? `Chưa tính được CRS: ${model.reasons.join(' ')}` : 'Chưa có số liệu đủ nguồn/thời điểm để tính CRS hiện tại.',
    saved: typeof row?.crs === 'number' && Number.isFinite(row.crs) ? `Điểm đã lưu: ${row.crs} · ${row.crsVersion || 'chưa rõ phiên bản'}` : 'Chưa lưu điểm CRS',
    timestamp: row?.timestamp, ph: row?.ph,
  };
}
