import { median } from './robustStatistics';

export const KNN_FEATURES = ['ph', 'ec_ds_m', 'moisture_pct', 'soil_temp_c'] as const;
const ranges = [[0, 14], [0, 10], [0, 100], [-10, 70]];
type Features = [number, number, number, number];
type Row = { features: Features; label: number };

function validFeatures(features: unknown): features is Features {
  return Array.isArray(features) && features.length === KNN_FEATURES.length
    && ranges.every(([min, max], i) => Number.isFinite(features[i]) && features[i] >= min && features[i] <= max);
}

export function readKnnCandidate(value: unknown) {
  if (!value || typeof value !== 'object') throw new Error('Tệp ứng viên kNN không hợp lệ.');
  const model = value as Record<string, unknown>;
  const method = model.extraction_method;
  const rawRows = model.training_rows;
  if (model.kind !== 'cd-available-knn-pilot-1' || model.target !== 'lab_available_cd_mg_kg'
    || !Array.isArray(model.features) || model.features.length !== KNN_FEATURES.length
    || !KNN_FEATURES.every((name, i) => (model.features as unknown[])[i] === name)
    || typeof method !== 'string' || !method.trim() || !Array.isArray(rawRows) || rawRows.length < 80) {
    throw new Error('Cần tệp candidate-model.json từ script kNN, có ít nhất 80 cặp số đo và Cd lab.');
  }
  const metric = model.metric as Record<string, unknown> | undefined;
  const mae = metric?.mae_mg_kg, baselineMae = metric?.median_baseline_mae_mg_kg;
  if (metric?.validation !== 'leave-one-garden-out' || metric.holdout_count !== rawRows.length
    || typeof mae !== 'number' || typeof baselineMae !== 'number' || !Number.isFinite(mae)
    || !Number.isFinite(baselineMae) || mae < 0 || mae >= baselineMae) {
    throw new Error('Ứng viên phải vượt đường cơ sở khi giữ riêng từng vườn.');
  }
  const samples = new Set<string>(), readings = new Set<string>(), gardens = new Map<string, number>();
  const rows: Row[] = rawRows.map(row => {
    if (!row || !validFeatures(row.features) || !Number.isFinite(row.label) || row.label < 0 || row.label > 10000
      || row.method !== method || typeof row.sample_id !== 'string' || !row.sample_id.trim() || samples.has(row.sample_id)
      || typeof row.reading_id !== 'string' || !row.reading_id.trim() || readings.has(row.reading_id)
      || typeof row.garden_group_id !== 'string' || !row.garden_group_id.trim()) {
      throw new Error('Tệp chứa mẫu trùng, sai miền hoặc khác phương pháp chiết Cd.');
    }
    samples.add(row.sample_id);
    readings.add(row.reading_id);
    gardens.set(row.garden_group_id, (gardens.get(row.garden_group_id) ?? 0) + 1);
    return { features: row.features, label: row.label };
  });
  if (gardens.size < 3 || [...gardens.values()].some(count => rows.length - count < 5)) {
    throw new Error('Cần ít nhất ba vườn, với đủ mẫu huấn luyện mỗi lượt giữ riêng vườn.');
  }
  const scales = KNN_FEATURES.map((_, i) => {
    const sorted = rows.map(row => row.features[i]).sort((a, b) => a - b);
    const last = sorted.length - 1;
    const spread = sorted[Math.floor(3 * last / 4)] - sorted[Math.floor(last / 4)];
    return spread > 0 ? spread : Math.max(Math.abs(median(sorted)!), 1);
  });
  return { rows, scales, method, mae, baselineMae };
}

export function predictKnnCd(candidate: ReturnType<typeof readKnnCandidate>, features: unknown) {
  if (!validFeatures(features)) return null;
  const nearest = candidate.rows.map(row => ({
    label: row.label,
    distance: row.features.reduce((sum, feature, i) => sum + ((feature - features[i]) / candidate.scales[i]) ** 2, 0),
  })).sort((a, b) => a.distance - b.distance).slice(0, 5);
  return median(nearest.map(row => row.label));
}
