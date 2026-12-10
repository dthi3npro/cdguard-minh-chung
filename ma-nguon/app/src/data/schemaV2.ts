import type { MeasurementMetadata } from '../types';
import type { SoilTexture } from '../config/soilParams';
import type { NutrientEstimates } from '../services/nutrientEstimates';
import type { FertilizerType, FertilizerUnit } from '../config/fertilizerParams';
import type { GardenLimingHistory } from '../services/gardenLiming';
import type { PhIndexSnapshot } from '../services/phIndex';

export type UserRole = 'farmer' | 'staff' | 'admin';
export type SoilPreset = 'kho' | 'cung' | 'am' | 'nut' | 'uot' | 'mem';
export type CRSV2Level = 'xanh' | 'vang' | 'cam' | 'do';

export interface GardenV2 {
  careProfile?: import('../alerts/types').CareProfile;
  ownerUid: string;
  name: string;
  crop: string;
  /** User description (e.g. acid sulfate/alluvial), separate from particle texture. */
  soilType?: string;
  soilTexture?: SoilTexture;
  limingHistory?: GardenLimingHistory;
  lat?: number;
  lng?: number;
  areaM2?: number;
  createdAt: number;
}

export interface TreeV2 {
  careStage?: import('../alerts/types').CareStage;
  code: string;
  bed?: number;
  lat?: number;
  lng?: number;
  plantedYear?: number;
  note?: string;
}

export interface MeasurementSessionV2 {
  gardenId: string;
  uid: string;
  startedAt: number;
  endedAt?: number;
  deviceId: string;
  fw: string;
}

export interface ReadingQualityV2 {
  soilPreset: SoilPreset;
  depthCm: number;
  tiltDeg: number;
  insertTries: number;
  pilotUsed: boolean;
  mudFoot: boolean;
  battV: number;
  stable: boolean;
  score: number;
}

export interface ReadingV2 extends MeasurementMetadata, NutrientEstimates {
  measurementId?: string;
  treeId: string;
  sessionId: string;
  deviceId: string;
  ts: number;
  tsDevice?: number;
  ph: number;
  ec: number;
  moisture: number;
  temp: number;
  raw: { n: number; std: { ph: number; ec: number; moisture: number; temp: number } };
  quality: ReadingQualityV2;
  crs?: { value: number; level: CRSV2Level; version: 'rule-1' | string } | null;
  indexVersion?: string;
  phIndex?: PhIndexSnapshot;
  simulated: boolean;
  legacy?: boolean;
}

/** /fertilizerLogs/{gardenId}/{entryId}; old diary rows can remain in device backups. */
export interface FertilizerLogV2 {
  id: string; gardenId: string; spotId?: string; dateStr: string; type: 'fertilizer';
  fertilizerType: FertilizerType; productName: string; amount: number; unit: FertilizerUnit;
  dosage: string; purpose: string; notes?: string; createdAt: number; updatedAt: number;
}

export interface DeviceTargetV2 {
  corner?: import('../types').CornerIndex;
  gardenId: string;
  treeId: string;
  sessionId: string;
  soilPreset: SoilPreset;
  depthCm: number;
  selectedAt: number;
}

export interface FirebaseRecord<T> {
  id: string;
  value: T;
}

export function crsLevelV2(score: number): CRSV2Level {
  if (score >= 80) return 'do';
  if (score >= 50) return 'cam';
  if (score >= 20) return 'vang';
  return 'xanh';
}

/** F2 extensions: independent from soil readings and CRS history. */
export type {CareEvent as CareEventV2, GardenAlert as GardenAlertV2} from '../alerts/types';
export interface WaterReadingV2 {
  id:string; gardenId:string; medium:'water'; ec:number; ecUnit?:'µS/cm'; source:'sensor'|'manual'; measuredAt:number; savedAt:number;
}
