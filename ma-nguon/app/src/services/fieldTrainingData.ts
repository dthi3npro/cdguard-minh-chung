import type { Garden } from '../types';
import { detectCrop } from '../data/leafDiseaseCatalog';
import type { SoilRuleAnalysis } from './soilRuleAnalysis';

/** A blank outcome form. No AI prediction becomes an expert label or a treatment success. */
export function createFieldTrainingRecord(garden: Garden, soil: SoilRuleAnalysis) {
  return {
    schemaVersion: 'field-outcome-1',
    recordId: globalThis.crypto?.randomUUID?.() || `field-${Date.now()}-${Math.random().toString(36).slice(2)}`, farmGroup: '', treeGroup: '',
    crop: detectCrop(garden.crop) || '', cultivar: '', growthStage: '', soilType: garden.soilType,
    region: 'Đồng bằng sông Cửu Long',
    consent: { trainingAllowed: false, imagesLicensed: false },
    source: soil.dataKind === 'đo bằng thiết bị' ? 'measured' : soil.dataKind === 'ghi chép hiện trường' ? 'field_recorded' : soil.dataKind === 'mô phỏng' ? 'simulated' : 'unknown',
    baseline: {
      at: soil.latestMeasuredAt ? new Date(soil.latestMeasuredAt).toISOString() : null,
      sourceRecordId: soil.latestRecordId || '', sourceOrigin: soil.latestOrigin || 'chưa rõ nguồn',
      firebaseSavedAt: soil.latestFirebaseSavedAt ? new Date(soil.latestFirebaseSavedAt).toISOString() : null,
      selectedTreeId: soil.scope?.treeId || '',
      soil: soil.current ? { ph: soil.current.ph, ec: soil.current.ec, moisture: soil.current.moisture, temperature: soil.current.temperature } : null,
      ecMethod: '', moistureCalibration: '', waterEc: null, rainfallMm: null,
      diseaseSeverityPercent: null, diagnosis: '', imageRelativePath: '',
    },
    expertReview: { verified: false, reviewerCode: '', method: '', reviewedAt: null },
    intervention: { at: null, description: '', product: '', dosage: '', dosageUnit: '', sourceUrl: '' },
    followup: { at: null, soil: null, diseaseSeverityPercent: null, imageRelativePath: '', notes: '' },
    confounders: { otherInterventions: '', weather: '', comparisonGroup: '' },
  };
}

export function downloadFieldTrainingRecord(garden: Garden, soil: SoilRuleAnalysis) {
  const record = createFieldTrainingRecord(garden, soil);
  const url = URL.createObjectURL(new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url; link.download = `field-record-${record.recordId}.json`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
