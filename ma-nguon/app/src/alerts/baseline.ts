import { ALERT_CONFIG } from './config';
import { uniqueReadings } from './adapters';
import { qualityGate } from './qualityGate';
import { hampelFlag, medianAndMad } from '../utils/robustStatistics';
import type { AlertConfig, AlertReading, GardenBaseline, Metric } from './types';
export function quantile(values: number[], fraction: number): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a,b) => a-b), at = (sorted.length - 1) * fraction, lo = Math.floor(at);
  return sorted[lo] + (sorted[Math.ceil(at)] - sorted[lo]) * (at - lo);
}
export function buildBaseline(history: AlertReading[], gardenId: string, asOf: number, excludeId?: string, config: AlertConfig = ALERT_CONFIG): GardenBaseline {
  const rows = uniqueReadings(history, gardenId, asOf).filter(r => r.medium === 'soil' && r.measuredAt >= asOf - config.policy.baselineDays * 86400000);
  const valid = rows.filter(r => r.id !== excludeId && r.source === 'sensor' && qualityGate(r, rows, config).valid);
  return Object.fromEntries((['ph','ec','moisture','temperature'] as Metric[]).map(metric => {
    const values = valid.map(r => r[metric]).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    const { median, mad } = medianAndMad(values);
    return [metric, { count: values.length, median, mad, p10: quantile(values,config.policy.lowQuantile), p90: quantile(values,config.policy.highQuantile), p95: quantile(values,config.policy.saturationQuantile), ready: values.length >= config.policy.minimumSamples }];
  })) as GardenBaseline;
}
export function deviates(value: number | undefined, base: GardenBaseline[Metric], direction: 'high' | 'low', config: AlertConfig = ALERT_CONFIG): boolean {
  if (!base.ready || base.median === null || base.mad === null || base.mad <= 0 || typeof value !== 'number' || !Number.isFinite(value)) return false;
  const result = hampelFlag(value, base.median, base.mad, config.policy.madScale, config.policy.madMultiplier);
  return !!result?.flagged && (direction === 'high' ? value > base.median : value < base.median);
}
