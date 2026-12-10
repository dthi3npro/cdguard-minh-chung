import { SENSOR_PH_RANGE } from '../config/phRanges';
import { PH_INDEX_CONFIG, normalizeSoilTexture, type SoilTexture } from '../config/soilParams';
import { evaluateGardenLimeCrsPersistence, limingDaysElapsed, normalizeLimingHistory, type GardenLimingHistory } from './gardenLiming';
import { calculateCdResearch, type CdResearchInput, type CdResearchResult } from '../utils/cdResearchModel';
import { isFptResearchRecord } from './fptResearchGarden';
import { PHI_YEN_GARDEN_ID, PHI_YEN_FIELD_READINGS, phiYenReview } from '../data/phiYenReadings';
import { GARDEN_C_ID, GARDEN_C_FIELD_READINGS } from '../data/gardenCSimulation';

const fieldRecordIds = new Set(PHI_YEN_FIELD_READINGS.map(reading => reading.id));
const gardenCRecordIds = new Set(GARDEN_C_FIELD_READINGS.map(reading => reading.id));
export const isRecordedFieldMeasurement = (gardenId: string, recordId: string) =>
  (gardenId === PHI_YEN_GARDEN_ID && fieldRecordIds.has(recordId))
  || (gardenId === GARDEN_C_ID && gardenCRecordIds.has(recordId));
export interface PhIndexSnapshot {
  version: string; status: 'awaiting_formula' | CdResearchResult['status']; score: number | null; source: string | null;
  ph: number | null; soilTexture: SoilTexture; limingHistory: GardenLimingHistory;
  analysis?: CdResearchResult;
}
export type PhIndexMeasurement = Pick<CdResearchInput, 'gardenId' | 'treeId' | 'measurementId' | 'measuredAt' | 'source' | 'researchSource'>;
// Keep the legacy storage version stable. A provenance-backed calculation has
// its own model version; reading an old snapshot must never migrate it implicitly.
export const PH_INDEX_VERSION = PH_INDEX_CONFIG.version;
export function preparePhIndex(ph: number | null | undefined, garden: { soilTexture?: SoilTexture; limingHistory?: GardenLimingHistory }, measurement?: PhIndexMeasurement, now = Date.now()): PhIndexSnapshot {
  const snapshot: PhIndexSnapshot = { version: PH_INDEX_VERSION, status: 'awaiting_formula', score: null, source: null,
    ph: typeof ph === 'number' && Number.isFinite(ph) && ph >= SENSOR_PH_RANGE[0] && ph <= SENSOR_PH_RANGE[1] ? ph : null,
    soilTexture: normalizeSoilTexture(garden.soilTexture), limingHistory: normalizeLimingHistory(garden.limingHistory) };
  if (!measurement) return snapshot;
  const limeSelection = evaluateGardenLimeCrsPersistence(snapshot.limingHistory, now);
  const ownLime=garden.limingHistory?.scope==='tree_override';
  const atMeasurement = ownLime&&measurement.measuredAt!=null
    ? evaluateGardenLimeCrsPersistence(snapshot.limingHistory,measurement.measuredAt) : null;
  const analysis = calculateCdResearch({ ...measurement, mode: 'measured', phMeasured: snapshot.ph,
    soilTexture: snapshot.soilTexture, limeAmount: null, limeUnit: null,
    confirmedZero: false, sameExperimentalConditions: false,
    ...(limeSelection.formulaBranch === 'ph_and_lime' && measurement.measuredAt != null
      && limingDaysElapsed(snapshot.limingHistory, measurement.measuredAt) !== null
      && (!ownLime||snapshot.limingHistory.soilTilled===true)
      && (!atMeasurement||atMeasurement.formulaBranch==='ph_and_lime')
      ? { limingL: limeSelection.limeL, limeSelectionNote: limeSelection.reason }
      : {}), }, now);
  return { ...snapshot, version: analysis.version, status: analysis.status,
    score: analysis.crsRaw, source: analysis.phUsed === null ? null : measurement.source, analysis };
}

/** Read-only derived view. Never updates a record's stored score or snapshot. */
export function readingPhIndex(garden: { id: string; soilTexture?: SoilTexture; limingHistory?: GardenLimingHistory }, reading?: {
  id: string; gardenId: string; spotId: string; ph: number; timestamp: number;
  simulated?: boolean; recordedInField?: boolean; deviceId?: string; manualMethod?: string; researchSource?: CdResearchInput['researchSource'];
}, now = Date.now()): PhIndexSnapshot {
  const recorded = !!reading && (reading.recordedInField || isRecordedFieldMeasurement(garden.id, reading.id));
  const measured = !!reading && (reading.simulated === false || !!reading.deviceId && reading.id.startsWith('sensor-'));
  if (!reading || phiYenReview(reading).excluded || reading.gardenId !== garden.id || reading.simulated === true
    || /^demo[-_]/i.test(reading.id) || !(measured || recorded || reading.researchSource)) return preparePhIndex(undefined, garden);
  if (reading.researchSource && !isFptResearchRecord(reading)) return preparePhIndex(undefined, garden);
  return preparePhIndex(reading.ph, garden, { gardenId: garden.id, treeId: reading.spotId,
    measurementId: reading.id, measuredAt: reading.timestamp > 0 ? reading.timestamp : null,
    source: reading.researchSource ? 'Dữ liệu thí nghiệm có nguồn' : reading.manualMethod || (recorded ? 'Ghi chép hiện trường đã lưu' : 'Số đo thiết bị đã lưu'),
    researchSource: reading.researchSource }, now);
}
