export interface NutrientEstimates {
  n?: number | null; p?: number | null; k?: number | null;
  nutrientSources?: Partial<Record<'n' | 'p' | 'k', 'sensor' | 'manual'>>;
  sensorNutrients?: { n?: number | null; p?: number | null; k?: number | null };
}
export type NutrientDraft = Record<'n' | 'p' | 'k', string>;
export const emptyNutrientDraft = (): NutrientDraft => ({ n: '', p: '', k: '' });
export const nutrientDraft = (value: NutrientEstimates): NutrientDraft => ({ n: value.n == null ? '' : String(value.n), p: value.p == null ? '' : String(value.p), k: value.k == null ? '' : String(value.k) });
/** Manual entries are annotations; preserve sensor values and the origin of every edited field. */
export function applyNutrientDraft<T extends NutrientEstimates>(reading: T, draft: NutrientDraft): T & NutrientEstimates {
  const values: NutrientEstimates = {};
  const sources = { ...reading.nutrientSources };
  const sensorNutrients = { ...reading.sensorNutrients };
  for (const key of ['n', 'p', 'k'] as const) {
    const text = draft[key].trim(); const value = text === '' ? null : Number(text.replace(',', '.'));
    if (value !== null && (!Number.isFinite(value) || value < 0)) throw new Error(`${key.toUpperCase()} cần là số không âm hoặc để trống.`);
    values[key] = value;
    if (value !== (reading[key] ?? null)) {
      if (sources[key] === 'sensor' && !(key in sensorNutrients)) sensorNutrients[key] = reading[key];
      sources[key] = 'manual';
    }
  }
  return { ...reading, ...values, ...(Object.keys(sources).length ? { nutrientSources: sources } : {}),
    ...(Object.keys(sensorNutrients).length ? { sensorNutrients } : {}) };
}
export function readNutrientEstimates(value: unknown): NutrientEstimates {
  const result: NutrientEstimates = {};
  if (!value || typeof value !== 'object') return result;
  for (const key of ['n', 'p', 'k'] as const) {
    const number = (value as Record<string, unknown>)[key];
    if (number === undefined) continue;
    if (number !== null && (typeof number !== 'number' || !Number.isFinite(number) || number < 0)) throw new Error(`Ước lượng ${key.toUpperCase()} trong gói đo chưa hợp lệ.`);
    result[key] = number as number | null;
  }
  const metadata = value as NutrientEstimates;
  if (metadata.nutrientSources) {
    if (typeof metadata.nutrientSources !== 'object' || Array.isArray(metadata.nutrientSources)) throw new Error('Nguồn N/P/K chưa hợp lệ.');
    result.nutrientSources = {};
    for (const key of ['n', 'p', 'k'] as const) {
      const source = metadata.nutrientSources[key];
      if (source !== undefined && source !== 'sensor' && source !== 'manual') throw new Error('Nguồn N/P/K chưa hợp lệ.');
      if (source) result.nutrientSources[key] = source;
    }
  }
  if (metadata.sensorNutrients) {
    const originals = metadata.sensorNutrients;
    if (typeof originals !== 'object' || Array.isArray(originals)) throw new Error('Giá trị cảm biến gốc chưa hợp lệ.');
    result.sensorNutrients = {};
    for (const key of ['n', 'p', 'k'] as const) {
      const original = originals[key];
      if (original !== undefined) {
        if (original !== null && (typeof original !== 'number' || !Number.isFinite(original) || original < 0)) throw new Error('Giá trị cảm biến gốc chưa hợp lệ.');
        result.sensorNutrients[key] = original;
      }
    }
  }
  return result;
}

/** Use only at an actual hardware boundary. Historical unlabeled data stays unlabeled. */
export function readSensorNutrients(value: unknown): NutrientEstimates {
  const result = readNutrientEstimates(value);
  const sources = { ...result.nutrientSources };
  for (const key of ['n', 'p', 'k'] as const) if (result[key] != null && !sources[key]) sources[key] = 'sensor';
  return { ...result, ...(Object.keys(sources).length ? { nutrientSources: sources } : {}) };
}
