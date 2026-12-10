export type Metric = 'ph' | 'ec' | 'moisture' | 'temperature';
export type CareStage = 'unknown' | 'sau_thu_hoach' | 'ra_dot' | 'xiet_nuoc' | 'ra_hoa' | 'nuoi_trai' | 'truoc_thu_hoach';
export interface CareProfile {
  soilRisk?: 'unknown' | 'phen' | 'other'; coastal?: boolean; stage?: CareStage;
  ecChannelVerified?: boolean; ecVerificationReference?: string;
  waterProbeSupported?: boolean; waterProbeReference?: string;
  saturation?: { value: number; measuredAt: number; readingId: string };
  harvestAt?: number;
}
export interface AlertReading {
  id: string; gardenId: string; treeId?: string; sessionId?: string; deviceId?: string;
  medium: 'soil' | 'water'; ecUnit?: 'µS/cm'; measuredAt: number;
  ph?: number; ec?: number; moisture?: number; temperature?: number; // EC: µS/cm, explicit adapter only.
  corner?: number; legacyFlags?: string[]; simulated?: boolean;
  source: 'sensor' | 'manual' | 'unknown';
}
export type QualityCode = 'PH_NGOAI_DAI' | 'CHUA_CAM_DAT' | 'EC_0' | 'LAP_Y_HET' | 'NHIET_LA' | 'DU_LIEU_LOI' | 'CO_NGHI_NGO_CU';
export interface QualityResult { valid: boolean; flags: QualityCode[] }
export interface CareEvent {
  id: string; gardenId: string; treeId?: string; occurredAt: number; createdAt: number;
  type: 'lime' | 'fertilizer' | 'watering' | 'flood' | 'drought' | 'flood_ended';
  precision?: 'day' | 'instant'; product?: string; amount?: number; unit?: string; note?: string;
}
export interface AlertSource {
  id: string; name: string; year: number | null; url: string | null;
  type: 'binh_duyet' | 'co_quan' | 'doanh_nghiep' | 'nen_vuon' | 'quy_tac_app';
  reviewed: boolean; note: string;
}
export interface AlertRule {
  id: string; enabled: boolean; level: 'info' | 'chu_y' | 'canh_bao';
  sourceIds: string[]; confidence: 'nguon' | 'nen_vuon';
  params: Record<string, number | null>; message: string; actions: string[];
}
export interface AlertConfig {
  version: string;
  policy: { baselineDays: number; minimumSamples: number; madScale: number; madMultiplier: number; dedupeDays: number; aggregateFraction: number; clearReadings: number; dryMonths: number[]; notificationDays: number; notificationPollSeconds:number; sparklineDays:number; lowQuantile:number; highQuantile:number; saturationQuantile:number; sourceIds: string[] };
  quality: { phLow: number; phHigh: number; moistureLow: number; ecZero: number; repeats: number; temperatureLow: number; temperatureHigh: number; sourceIds: string[]; messages: Record<QualityCode, string> };
  water: { factor: number | null; minEC: number; maxEC: number; sourceIds: string[] };
  labels: { learning: string; ecUnverified: string; noDispersion: string; npk: string; disclaimer: string };
  stages: Record<CareStage, string>; rules: AlertRule[];
}
export interface MetricBaseline { count: number; median: number | null; mad: number | null; p10: number | null; p90: number | null; p95: number | null; ready: boolean }
export type GardenBaseline = Record<Metric, MetricBaseline>;
export interface GardenAlert {
  id: string; ruleId: string; level: AlertRule['level']; scope: { gardenId: string; treeId?: string };
  trigger: { param: string; value: number; ref: number; refType: 'nguong' | 'nen_vuon' }[];
  message: string; actions: string[]; sourceIds: string[]; confidence: 'nguon' | 'nen_vuon';
  createdAt: string; updatedAt: string; measuredAt: number;
  status: 'mo' | 'da_xu_ly' | 'tam_an'; snoozeUntil?: string; resolvedAt?: string;
  readingId: string; clearReadingIds: string[]; lastEvaluatedAt: number;
  childIds?: string[]; affectedTreeIds?: string[]; doneAt?: string;
}
export interface AlertContext { gardenId: string; profile: CareProfile; stage?: CareStage; events: CareEvent[]; now: number }
export interface Evaluation { reading: AlertReading; quality: QualityResult; baseline: GardenBaseline; alerts: GardenAlert[]; evaluable: string[] }
