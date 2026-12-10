import { MONITORING_NOTES, type MonitoringNote } from '../config/gardenMonitoring';
import { summarizeCurrentCRS } from '../utils/crsCalculator';
import { CD_MODEL } from '../utils/cdResearchModel';
import { PH_INDEX_VERSION } from './phIndex';
import type { FertilizerLogItem } from './roomStorageService';
import { validJournalDate } from './fertilizerJournal';
import type { NutrientEstimates } from './nutrientEstimates';
interface MonitoringReading extends NutrientEstimates { timestamp: number; ph: number; ec: number; moisture: number; temperature: number; crs: number | null; crsVersion?: string }
export function summarizeMonitoringCRS(readings: Array<{ crs: number | null; crsVersion?: string }>) {
  const current = summarizeCurrentCRS(readings.filter((r): r is { crs: number; crsVersion?: string } => typeof r.crs === 'number' && Number.isFinite(r.crs)));
  if (current.sampleCount > 0) return current;
  const modelRows = readings.filter((r): r is { crs: number; crsVersion?: string } =>
    typeof r.crs === 'number' && Number.isFinite(r.crs) && (r.crsVersion === CD_MODEL.version || r.crsVersion === PH_INDEX_VERSION));
  return {
    sampleCount: modelRows.length,
    average: modelRows.length ? Math.round(modelRows.reduce((sum, r) => sum + r.crs, 0) / modelRows.length) : null,
  };
}
export function summarizeMonitoringNutrient(readings: NutrientEstimates[], key: 'n' | 'p' | 'k') {
  const valid = readings.filter(row => typeof row[key] === 'number' && Number.isFinite(row[key]) && row[key]! >= 0);
  return { average: valid.length ? Number((valid.reduce((sum, row) => sum + row[key]!, 0) / valid.length).toFixed(3)) : null,
    count: valid.length,
    manualCount: valid.filter(row => row.nutrientSources?.[key] === 'manual').length,
    sensorCount: valid.filter(row => row.nutrientSources?.[key] === 'sensor').length,
    unlabeledCount: valid.filter(row => !row.nutrientSources?.[key]).length };
}
export function monitoringBucket(timestamp: number, hourly: boolean): number {
  const d = new Date(timestamp);
  if (hourly) d.setMinutes(0, 0, 0); else d.setHours(0, 0, 0, 0);
  return d.getTime();
}
/** Groups only the already-filtered tree/garden readings. Never fills missing samples. */
export function buildMonitoringSeries(readings: MonitoringReading[], hourly: boolean, byReadingTime = false) {
  const groups = new Map<number, MonitoringReading[]>();
  for (const row of readings) {
    if (!Number.isFinite(row.timestamp) || row.timestamp <= 0) continue;
    const bucket = byReadingTime ? row.timestamp : monitoringBucket(row.timestamp, hourly);
    groups.set(bucket, [...(groups.get(bucket) || []), row]);
  }
  return [...groups.entries()].sort(([a], [b]) => a - b).map(([timestamp, rows]) => {
    const mean = (key: 'ph' | 'ec' | 'moisture' | 'temperature') => {
      const valid = rows.map(row => row[key]).filter(value => typeof value === 'number' && Number.isFinite(value)
        && (key === 'ph' ? value >= 0 && value <= 14 : key === 'moisture' ? value >= 0 && value <= 100
          : key === 'temperature' ? value >= -50 && value <= 100 : value >= 0));
      return valid.length ? Number((valid.reduce((sum, value) => sum + value, 0) / valid.length).toFixed(3)) : null;
    };
    const crs = summarizeMonitoringCRS(rows);
    const nutrientStats = { n: summarizeMonitoringNutrient(rows, 'n'), p: summarizeMonitoringNutrient(rows, 'p'), k: summarizeMonitoringNutrient(rows, 'k') };
    return { timestamp, ph: mean('ph'), ec: mean('ec'), moisture: mean('moisture'), temp: mean('temperature'),
      n: nutrientStats.n.average, p: nutrientStats.p.average, k: nutrientStats.k.average, nutrientStats,
      crs: crs.average, crsCount: crs.sampleCount, count: rows.length };
  });
}
export function fertilizerMarkers(logs: FertilizerLogItem[], gardenId: string, treeId: string,
  from: number, to: number) {
  if (!Number.isFinite(from) || !Number.isFinite(to) || from > to) return [];
  const days = new Map<number, FertilizerLogItem[]>();
  for (const row of logs) {
    if (row.gardenId !== gardenId || row.type !== 'fertilizer' || treeId !== 'all' && row.spotId && row.spotId !== treeId || !validJournalDate(row.dateStr)) continue;
    const at = new Date(`${row.dateStr}T00:00:00`).getTime();
    // Date-only entries have no invented application hour; show only overlapping days.
    if (at > to || monitoringBucket(from, false) > at) continue;
    days.set(at, [...(days.get(at) || []), row]);
  }
  return [...days.entries()].sort(([a], [b]) => a - b).map(([timestamp, entries]) => ({ timestamp,
    date: entries[0].dateStr, entries, label: entries.map(row => row.productName).join(', ') }));
}
export function monitoringAdvice(reading: { ec: number; moisture: number } | undefined, config: MonitoringNote[] = MONITORING_NOTES): MonitoringNote[] {
  if (!reading) return [];
  return config.filter(rule => rule.enabled && rule.source?.trim() && rule.text.trim() && rule.threshold !== null
    && Number.isFinite(rule.threshold) && Number.isFinite(reading[rule.metric])
    && (rule.direction === 'above' ? reading[rule.metric] > rule.threshold : reading[rule.metric] < rule.threshold));
}
