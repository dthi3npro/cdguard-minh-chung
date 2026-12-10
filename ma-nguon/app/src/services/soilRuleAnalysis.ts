import type { Garden, MeasurementMetadata } from '../types';
import { preparePhIndex, isRecordedFieldMeasurement, type PhIndexSnapshot } from './phIndex';
import { roomStorageService } from './roomStorageService';
export { isRecordedFieldMeasurement } from './phIndex';

export interface SoilObservation extends MeasurementMetadata {
  id?: string;
  treeId?: string; origin?: 'Firebase' | 'Thiết bị này'; firebaseSavedAt?: number;
  ph: number; ec: number; moisture: number; temperature: number; timestamp: number;
  crs?: number; crsVersion?: string; simulated?: boolean; recordedInField?: boolean; quality?: { score: number };
}
export interface SoilAnalysisScope {
  treeId?: string; fromTimestamp?: number; toTimestamp?: number; sampleLimit?: number;
}
export type SoilMetricValues = { ph: number; ec: number; moisture: number; temperature: number };
export interface SoilRuleAnalysis {
  hasData: boolean;
  sampleCount: number;
  current?: { ph: number; ec: number; moisture: number; temperature: number; crs: number | null };
  phIndex?: PhIndexSnapshot;
  level?: string;
  drivers: string[];
  trend: 'tăng' | 'giảm' | 'ổn định' | 'chưa đủ dữ liệu';
  summary: string;
  dataKind?: 'đo bằng thiết bị' | 'ghi chép hiện trường' | 'mô phỏng' | 'chưa rõ nguồn';
  latestMeasuredAt?: number;
  latestRecordId?: string;
  latestOrigin?: 'Firebase' | 'Thiết bị này';
  latestFirebaseSavedAt?: number;
  stale?: boolean;
  excludedCount?: number;
  legacyCrsCount?: number;
  currentCrsSampleCount?: number;
  variability?: { ph: number; ec: number; moisture: number; temperature: number };
  statistics?: { min: SoilMetricValues; max: SoilMetricValues; median: SoilMetricValues; firstMeasuredAt: number };
  recentComparison?: { recentCount: number; earlierCount: number; recentFrom: number; earlierFrom: number; earlierTo: number; delta: SoilMetricValues };
  sourceCounts?: { measured: number; recorded: number; simulated: number; unknown: number };
  scope?: SoilAnalysisScope;
}

export const isValidSoilObservation = (reading: Pick<SoilObservation, 'ph' | 'ec' | 'moisture' | 'temperature'>) =>
  Number.isFinite(reading.ph) && reading.ph >= 0 && reading.ph <= 14 &&
  Number.isFinite(reading.ec) && reading.ec >= 0 && reading.ec <= 10 &&
  Number.isFinite(reading.moisture) && reading.moisture >= 0 && reading.moisture <= 100 &&
  Number.isFinite(reading.temperature) && reading.temperature >= -50 && reading.temperature <= 100;

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function analyzeSoilObservations(observations: SoilObservation[], scope: SoilAnalysisScope = {}, now = Date.now(), garden: Pick<Garden, 'soilTexture' | 'limingHistory'> & Partial<Pick<Garden, 'id'>> = {}): SoilRuleAnalysis {
  const seen = new Set<string>();
  const valid = observations.filter(reading => isValidSoilObservation(reading) && Number.isFinite(reading.timestamp)
    && reading.timestamp > 0 && reading.timestamp <= now + 5 * 60 * 1000
    && (reading.simulated === undefined || typeof reading.simulated === 'boolean')
    && (!reading.quality || Number.isFinite(reading.quality.score) && reading.quality.score >= 50 && reading.quality.score <= 100))
    .sort((a, b) => b.timestamp - a.timestamp)
    .filter(reading => {
      if (!reading.id) return true;
      if (seen.has(reading.id)) return false;
      seen.add(reading.id);
      return true;
    });
  const sourceKind = (row: SoilObservation) => row.simulated === true ? 'simulated'
    : row.simulated === false ? 'measured' : row.recordedInField ? 'recorded' : 'unknown';
  const sourceCounts = { measured: valid.filter(row => sourceKind(row) === 'measured').length,
    recorded: valid.filter(row => sourceKind(row) === 'recorded').length,
    simulated: valid.filter(row => sourceKind(row) === 'simulated').length,
    unknown: valid.filter(row => sourceKind(row) === 'unknown').length };
  // Keep one source category per analysis. Never average demo data into measured records.
  const category = sourceCounts.measured ? 'measured' : sourceCounts.recorded ? 'recorded'
    : sourceCounts.unknown ? 'unknown' : 'simulated';
  const limit = Number.isFinite(scope.sampleLimit) ? Math.max(1, Math.min(500, Math.floor(scope.sampleLimit!))) : 30;
  const history = valid.filter(row => sourceKind(row) === category).slice(0, limit);
  const excludedCount = observations.length - valid.length;
  if (!history.length) return { hasData: false, sampleCount: 0, drivers: [], trend: 'chưa đủ dữ liệu',
    summary: 'Chưa có số đo hợp lệ trong phạm vi đã chọn.', excludedCount, sourceCounts, scope };
  const latest = history[0];
  const current = { ph: latest.ph, ec: latest.ec, moisture: latest.moisture, temperature: latest.temperature };
  const phIndex = preparePhIndex(current.ph, garden,
    garden.id && latest.id && (category === 'measured' || category === 'recorded') ? {
      gardenId: garden.id, treeId: latest.treeId ?? null, measurementId: latest.id,
      measuredAt: latest.timestamp, source: category === 'measured' ? 'Số đo thiết bị đã lưu' : 'Ghi chép hiện trường đã lưu',
    } : undefined, now);
  const byTree = !scope.treeId ? ' Toàn vườn: không suy ra xu hướng của một cây khi chưa chọn cây.' : '';
  const trend: SoilRuleAnalysis['trend'] = 'chưa đủ dữ liệu';
  const dataKind = category === 'measured' ? 'đo bằng thiết bị' : category === 'recorded' ? 'ghi chép hiện trường'
    : category === 'simulated' ? 'mô phỏng' : 'chưa rõ nguồn';
  const stale = now - latest.timestamp > 7 * 86400000;
  const variability = Object.fromEntries(['ph', 'ec', 'moisture', 'temperature'].map(key => {
    const values = history.map(row => row[key as keyof typeof current]);
    return [key, Math.max(...values) - Math.min(...values)];
  })) as SoilRuleAnalysis['variability'];
  const metrics: (keyof SoilMetricValues)[] = ['ph', 'ec', 'moisture', 'temperature'];
  const values = (rows: SoilObservation[], aggregate: (items: number[]) => number): SoilMetricValues =>
    Object.fromEntries(metrics.map(key => [key, aggregate(rows.map(row => row[key]))])) as SoilMetricValues;
  const statistics = {
    min: values(history, items => Math.min(...items)),
    max: values(history, items => Math.max(...items)),
    median: values(history, median),
    firstMeasuredAt: history[history.length - 1].timestamp,
  };
  const recentRows = scope.treeId && history.length >= 6 ? history.slice(0, 3) : [];
  const earlierRows = recentRows.length ? history.slice(3, 6) : [];
  const recentMedian = recentRows.length ? values(recentRows, median) : undefined;
  const earlierMedian = earlierRows.length ? values(earlierRows, median) : undefined;
  const recentComparison = recentMedian && earlierMedian ? {
    recentCount: recentRows.length, earlierCount: earlierRows.length,
    recentFrom: recentRows[recentRows.length - 1].timestamp,
    earlierFrom: earlierRows[earlierRows.length - 1].timestamp,
    earlierTo: earlierRows[0].timestamp,
    delta: Object.fromEntries(metrics.map(key => [key, recentMedian[key] - earlierMedian[key]])) as SoilMetricValues,
  } : undefined;
  const drivers = [
    `pH ${current.ph.toFixed(1)}; ${phIndex.analysis?.crsRaw == null ? 'chưa đủ dữ liệu để tính CRS nghiên cứu.' : `CRS nghiên cứu ${phIndex.analysis.crsRaw.toFixed(2)} · ${phIndex.version}. ${phIndex.analysis.reasons.join(' ')} Phân mức minh họa, không phải ngưỡng an toàn.`}`,
    `EC ${current.ec.toFixed(2)} dS/m chỉ dùng theo dõi, không tham gia CRS mới.`,
    `Độ ẩm đầu dò ${current.moisture.toFixed(0)}%; cần hiệu chuẩn và hiện trạng nước để quyết định tưới.`,
  ];
  return { hasData: true, sampleCount: history.length, current: { ...current, crs: null }, phIndex, level: 'chưa có số liệu', drivers, trend,
    dataKind, latestMeasuredAt: latest.timestamp, latestRecordId: latest.id, latestOrigin: latest.origin,
    latestFirebaseSavedAt: latest.firebaseSavedAt, stale, variability, statistics, recentComparison, excludedCount, sourceCounts, scope,
    legacyCrsCount: history.filter(row => Number.isFinite(row.crs)).length, currentCrsSampleCount: 0,
    summary: `Số đo mới nhất: pH ${current.ph.toFixed(1)}, EC ${current.ec.toFixed(2)} dS/m, ẩm ${current.moisture.toFixed(0)}%, nhiệt ${current.temperature.toFixed(1)}°C. ${drivers[0]} Giữ nguyên điểm lịch sử cũ.${byTree}${stale ? ' Dữ liệu quá 7 ngày, cần đo mới trước khi xử lý.' : ''}` };
}

/** Crop advice and chat share the same scoped, source-aware measured data. */
export function buildSoilRuleAnalysis(garden: Garden, scope: SoilAnalysisScope = {}, observations?: SoilObservation[]): SoilRuleAnalysis {
  const history = (observations || roomStorageService.getMeasurements(garden.id).map(row => ({
    ...row, treeId: row.spotId, origin: 'Thiết bị này' as const,
    recordedInField: isRecordedFieldMeasurement(garden.id, row.id),
    simulated: row.simulated === true || /^demo[-_]/i.test(row.id) || /mô phỏng/i.test(row.notes || '')
      ? true : row.simulated === false || !!row.deviceId && row.id.startsWith('sensor-') ? false : undefined,
  })))
    .filter(row => !scope.treeId || row.treeId === scope.treeId)
    .filter(row => scope.fromTimestamp === undefined || row.timestamp >= scope.fromTimestamp)
    .filter(row => scope.toTimestamp === undefined || row.timestamp <= scope.toTimestamp);
  if (!observations && !history.length && !scope.treeId && scope.fromTimestamp === undefined && scope.toTimestamp === undefined
    && garden.hasVerifiedReading && isValidSoilObservation(garden) && Number.isFinite(garden.lastUpdated)
    && garden.lastUpdated > 0 && garden.lastUpdated <= Date.now() + 5 * 60 * 1000) {
    // A verified live snapshot has no persisted source flag; do not relabel it as device data.
    return analyzeSoilObservations([{ ...garden, timestamp: garden.lastUpdated }], scope, Date.now(), garden);
  }
  return analyzeSoilObservations(history, scope, Date.now(), garden);
}
