import { gardenStorage } from './gardenAccount';
import { Garden, SensorReading, ConfigHistoryItem, MeasurementMetadata, QualityFlag } from '../types';
import { SPOT_LOCATIONS } from './demoDataService';
import { PHI_YEN_GARDEN_ID, PHI_YEN_READINGS, PHI_YEN_FIELD_READINGS, phiYenReview } from '../data/phiYenReadings';
import { GARDEN_C, GARDEN_C_FERTILIZER_LOGS, GARDEN_C_ID, GARDEN_C_TREES, GARDEN_C_FIELD_READINGS } from '../data/gardenCSimulation';
import { CD_MODEL } from '../utils/cdResearchModel';
import { snapshotMeasurementSoil } from './measurementSoilContext';
import { calculateCRS, CRS_RULE_VERSION, evaluateReadingQuality } from '../utils/crsCalculator';
import type { NutrientEstimates } from './nutrientEstimates';
import { preparePhIndex, PH_INDEX_VERSION, type PhIndexSnapshot } from './phIndex';
import { IS_DEMO_MODE } from './demoMode';
import {completeStarterTree} from '../data/starterOrchardProfiles';
import {placeUnlocatedTrees} from './gardenLayout';
import {exampleTreeSize} from '../utils/treeLimingScenario';

export type SyncState = 'syncing' | 'updated' | 'disconnected' | 'error';

export interface TreeLocation {
  estimatedProfileFields?: ('height'|'canopyWidth'|'variety')[];
  careStage?: import('../alerts/types').CareStage;
  id: string;
  gardenId: string;
  spotNumber: number;
  name: string; // e.g., "Cây #1 - Gốc Đông"
  variety: string; // Giống cây: e.g. "Sầu riêng Ri6", "Monthong", "Musang King"
  treeAge?: number; // Tuổi cây (năm)
  height?: number; // Chiều cao (m)
  canopyWidth?: number; // Độ rộng tán (m)
  notes?: string;
  landmarkLocation?: string; // Vị trí cụ thể: Góc 1 (Đầu liếp - Trái), Ở giữa vườn, Trên gò cao, Gần mương...
  row?: number;
  col?: number;
  lastPh?: number;
  lastEc?: number;
  lastMoisture?: number;
  lastTemp?: number;
  lastCrs?: number;
  lastCrsVersion?: string;
  lastMeasuredAt?: number;
  lastQualityFlags?: QualityFlag[];
  zoneId?: string;
  soilTexture?: import("../config/soilParams").SoilTexture;
  liming?: import("../types").TreeLiming;
  limingHistory?: import('./gardenLiming').GardenLimingHistory;
  stage?: import("../alerts/types").CareStage;
}

export interface DetailedMeasurement extends MeasurementMetadata, NutrientEstimates {
  cdAnalysis?: import('../utils/cdResearchModel').CdResearchResult;
  sessionId?: string;
  importedFromBackup?: boolean;
  deviceId?: string;
  savedAt?: number;
  firebaseSavedAt?: number;
  id: string;
  gardenId: string;
  spotId: string;
  locationName: string;
  timestamp: number;
  dayStr: string; // "DD/MM" or "YYYY-MM-DD"
  timeStr: string; // "HH:mm"
  sessionName: 'Sáng' | 'Trưa' | 'Chiều' | 'Khác';
  ph: number;
  ec: number;
  moisture: number;
  temperature: number;
  crs: number | null;
  crsVersion?: string;
  indexVersion?: string;
  soilContext?: import('./measurementSoilContext').MeasurementSoilContext;
  researchSource?: import('../services/fptResearchGarden').FptResearchSource;
  phIndex?: PhIndexSnapshot;
  syncedToCloud: boolean;
  recordedInField?: boolean;
  manualMethod?: string;
  simulated?: boolean;
  synthetic?: boolean;
  manuallyAssigned?: boolean;
  quality?: {
    soilPreset: string;
    depthCm: number;
    score: number;
  };
  notes?: string;
}

export interface FertilizerLogItem {
  id: string;
  gardenId: string;
  spotId?: string;
  dateStr: string;
  type: 'fertilizer' | 'pesticide';
  productName: string; // e.g. "NPK 16-16-8", "Vôi nông nghiệp", "Axit Humic", "Trichoderma"
  dosage: string; // e.g. "500g/gốc", "2kg/công"
  purpose: string; // e.g. "Hạ chua nâng pH", "Rửa mặn", "Phòng nấm Phytophthora"
  notes?: string;
}

export interface DiseaseAnalysisResult {
  id: string;
  gardenId: string;
  timestamp: number;
  dateStr: string;
  imageUrl: string;
  diseaseName: string;
  confidence: number;
  description: string;
  treatment: string;
}

const ROOM_KEYS = {
  TREES: 'room_tree_locations',
  MEASUREMENTS: 'room_measurements',
  FERTILIZERS: 'room_fertilizer_logs',
  DISEASES: 'room_disease_scans',
  SYNC_STATUS: 'room_sync_status',
  PENDING_SYNC: 'room_pending_sync_queue',
  CONFIG_HISTORY: 'room_config_history'
};

/**
 * Room Storage Service - Simulates Room Database with Local Cache,
 * SQLite-like indexing, offline persistence, and cloud sync queue management.
 */
export const roomStorageService = {
  seedPhiYenMeasurements(): void {
    const existingTrees = this.getTreeLocations(PHI_YEN_GARDEN_ID);
    if (existingTrees.length === 0) {
      const trees: TreeLocation[] = Array.from({ length: 15 }, (_, index) => {
        const treeNumber = index + 1;
        const readings = PHI_YEN_FIELD_READINGS.filter(reading => Number(reading.treeId.slice(1)) === treeNumber && !phiYenReview({ ...reading, gardenId: PHI_YEN_GARDEN_ID }).excluded);
        const average = (key: 'ph' | 'ec' | 'moisture' | 'temperature') => readings.reduce((sum, reading) => sum + reading[key], 0) / readings.length;
        const lastMeasuredAt = Math.max(...readings.map(reading => reading.timestamp));
        const lastPh = average('ph');
        const lastEc = average('ec');
        const lastMoisture = average('moisture');
        const lastTemp = average('temperature');
        return {
        id: `${PHI_YEN_GARDEN_ID}-tree-${index + 1}`,
        gardenId: PHI_YEN_GARDEN_ID,
        spotNumber: treeNumber,
        name: `Cây ${String(treeNumber).padStart(2, '0')}`,
        variety: 'Sầu riêng Ri6', treeAge: 0, height: 0, canopyWidth: 0,
        row: Math.floor(index / 8) + 1, col: (index % 8) + 1,
        lastPh, lastEc, lastMoisture, lastTemp, lastMeasuredAt,
        lastCrs: undefined, lastCrsVersion: PH_INDEX_VERSION,
        notes: 'Dữ liệu đo ngày 05/09/2026'
      };
      });
      this.saveTreeLocations([...this.getTreeLocations(), ...trees]);
    }
    // Older demo installs can have the same trees under legacy IDs. Re-link the
    // supplied records by tree number so selecting Cây 01..15 always finds them.
    const allTrees:TreeLocation[]=this.getTreeLocations();
    const fieldTrees=placeUnlocatedTrees<TreeLocation>({},allTrees.filter(tree=>tree.gardenId===PHI_YEN_GARDEN_ID).map(tree=>completeStarterTree(tree)));
    const byId=new Map(fieldTrees.map(tree=>[tree.id,tree]));
    const completed=allTrees.map(tree=>byId.get(tree.id)??tree);
    if(completed.some((tree,i)=>tree!==allTrees[i]))this.saveTreeLocations(completed);
    const gardenTrees = completed.filter(tree=>tree.gardenId===PHI_YEN_GARDEN_ID);
    const treeForNumber = (number: number) => gardenTrees.find(tree => tree.spotNumber === number)
      || gardenTrees.find(tree => tree.name.includes(String(number).padStart(2, '0')));
    const suppliedById = new Map(PHI_YEN_READINGS.map(reading => [reading.id, reading]));
    let remapped = false;
    const allMeasurements = this.getStoredMeasurements().map(record => {
      const supplied = suppliedById.get(record.id);
      const tree = supplied && treeForNumber(Number(supplied.treeId.slice(1)));
      if (!supplied || !tree || record.spotId === tree.id) return record;
      remapped = true;
      return { ...record, spotId: tree.id, locationName: `${tree.name} — điểm ${supplied.spot}` };
    });
    const existingIds = new Set(allMeasurements.filter(record => record.gardenId === PHI_YEN_GARDEN_ID).map(record => record.id));
    const records: DetailedMeasurement[] = PHI_YEN_FIELD_READINGS
      .filter(reading => !existingIds.has(reading.id))
      .map(reading => {
      const tree = treeForNumber(Number(reading.treeId.slice(1)));
      return {
      id: reading.id, gardenId: PHI_YEN_GARDEN_ID,
      spotId: tree?.id || `${PHI_YEN_GARDEN_ID}-tree-${Number(reading.treeId.slice(1))}`,
      locationName: `${tree?.name || `Cây ${Number(reading.treeId.slice(1))}`} — điểm ${reading.spot}`,
      timestamp: reading.timestamp,
      dayStr: new Date(reading.timestamp).toLocaleDateString('vi-VN'),
      timeStr: new Date(reading.timestamp).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      sessionName: 'Trưa', ph: reading.ph, ec: reading.ec, moisture: reading.moisture,
      temperature: reading.temperature,
      crs: null, crsVersion: PH_INDEX_VERSION, recordedInField: true, corner: reading.spot as 1 | 2 | 3 | 4,
      syncedToCloud: false, notes: 'Trước mưa'
    };
    });
    if (remapped || records.length > 0) this.saveMeasurements([...allMeasurements, ...records]);
  },
  seedGardenCMeasurements(): void {
    const existingTrees = this.getTreeLocations(GARDEN_C_ID);
    if (existingTrees.length === 0) {
      const trees: TreeLocation[] = GARDEN_C_TREES.map((tree, index) => {
        const latest = tree.readings[tree.readings.length - 1];
        return {
          id: tree.id,
          gardenId: GARDEN_C_ID,
          spotNumber: index + 1,
          name: `Cây ${tree.id}`,
          stage: ({vegetative_growth:'ra_dot',floral_induction:'xiet_nuoc',flowering_fruit_set:'ra_hoa',fruit_development:'nuoi_trai',post_harvest_recovery:'sau_thu_hoach'} as const)[latest.stage],
          variety: 'Sầu riêng Ri6',
          treeAge: tree.age,
          ...exampleTreeSize(index+1),
          estimatedProfileFields:['height','canopyWidth','variety'],
          row: Math.floor(index / 3) + 1,
          col: (index % 3) + 1,
          lastPh: latest.ph,
          lastEc: latest.ec,
          lastMoisture: latest.vwc,
          lastTemp: latest.temperature,
          lastMeasuredAt: latest.measuredAt,
          lastCrs: latest.crs ?? undefined,
          lastCrsVersion: latest.crs != null ? CD_MODEL.version : PH_INDEX_VERSION,
          notes: 'Hồ sơ mô phỏng Vườn C',
        };
      });
      this.saveTreeLocations([...this.getTreeLocations(), ...trees]);
    }
    const allTrees:TreeLocation[]=this.getTreeLocations();
    const updated=allTrees.map(tree=>{
      if(tree.gardenId!==GARDEN_C_ID||tree.notes!=='Hồ sơ mô phỏng Vườn C')return tree;
      const original=GARDEN_C_TREES.find(item=>item.id===tree.id);
      if(!original||tree.estimatedProfileFields||tree.height!==original.height||tree.canopyWidth!==original.canopy)return tree;
      return {...tree,...exampleTreeSize(tree.spotNumber),estimatedProfileFields:['height','canopyWidth','variety'] as TreeLocation['estimatedProfileFields']};
    });
    if(updated.some((tree,i)=>tree!==allTrees[i]))this.saveTreeLocations(updated);
    const stored = this.getStoredMeasurements();
    const cleaned = stored.filter(record =>
      !(record.gardenId === GARDEN_C_ID && (record.simulated === true || record.id.startsWith('demo-C-')))
    );
    const removedLegacyDemo = cleaned.length !== stored.length;
    const gardenCById = new Map(GARDEN_C_FIELD_READINGS.map(reading => [reading.id, reading]));
    let upgradedExisting = false;
    const syncedCleaned = cleaned.map(record => {
      if (record.gardenId !== GARDEN_C_ID) return record;
      const supplied = gardenCById.get(record.id);
      if (!supplied) return record;
      if (record.synthetic === true && record.recordedInField === false) return record;
      upgradedExisting = true;
      return {...record, synthetic:true, recordedInField:false};
    });
    const existingIds = new Set(syncedCleaned.filter(record => record.gardenId === GARDEN_C_ID).map(record => record.id));
    const records: DetailedMeasurement[] = GARDEN_C_FIELD_READINGS
      .filter(reading => !existingIds.has(reading.id))
      .map(reading => ({
        id: reading.id,
        gardenId: GARDEN_C_ID,
        spotId: reading.treeId,
        locationName: reading.treeName,
        timestamp: reading.timestamp,
        dayStr: new Date(reading.timestamp).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' }),
        timeStr: '08:00',
        sessionName: 'Sáng',
        ph: reading.ph,
        ec: reading.ec,
        moisture: reading.moisture,
        temperature: reading.temperature,
        n: reading.n,
        p: reading.p,
        k: reading.k,
        nutrientSources: { n: 'sensor', p: 'sensor', k: 'sensor' },
        crs: reading.crs,
        crsVersion: reading.crs != null ? CD_MODEL.version : PH_INDEX_VERSION,
        indexVersion: PH_INDEX_VERSION,
        phIndex: preparePhIndex(reading.ph, GARDEN_C),
        soilContext: snapshotMeasurementSoil(GARDEN_C, reading.timestamp),
        recordedInField: false,
        simulated: false,
        synthetic: true,
        corner: reading.corner,
        syncedToCloud: false,
        notes: 'Dữ liệu minh họa Vườn C',
      }));
    if (removedLegacyDemo || upgradedExisting || records.length > 0) this.saveMeasurements([...syncedCleaned, ...records]);
    const fertSeedKey = 'cdguard:vuon-c-fert-seeded';
    if (gardenStorage.getItem(fertSeedKey) !== '1') {
      const rawFert = gardenStorage.getItem(ROOM_KEYS.FERTILIZERS);
      let existingFert: FertilizerLogItem[] = [];
      let readableFert = true;
      if (rawFert) {
        try {
          const parsed: unknown = JSON.parse(rawFert);
          if (Array.isArray(parsed)) existingFert = parsed;
          else readableFert = false;
        } catch {
          readableFert = false;
        }
      }
      if (readableFert) {
        if (!existingFert.some(item => item.gardenId === GARDEN_C_ID)) {
          this.saveFertilizerLogs([...GARDEN_C_FERTILIZER_LOGS, ...existingFert]);
          if (typeof window !== 'undefined') window.dispatchEvent(new Event('cdguard:fertilizers-changed'));
        }
        gardenStorage.setItem(fertSeedKey, '1');
      }
    }
  },
  // Four recent samples per tree make the 6/12/24-hour charts usable in demo mode.
  seedRecentDemoTimeline(gardenId: string): void {
    if (gardenId === GARDEN_C_ID || gardenId === PHI_YEN_GARDEN_ID) return;
    if (!IS_DEMO_MODE) return;
    const trees = this.getTreeLocations(gardenId);
    if (trees.length === 0) return;
    const dayKey = new Date().toISOString().slice(0, 10);
    const existing = this.getStoredMeasurements();
    const existingIds = new Set(existing.map(record => record.id));
    const now = Date.now();
    const offsets = [18, 12, 6, 0];
    const samples: DetailedMeasurement[] = [];

    trees.forEach(tree => offsets.forEach((hoursAgo, sampleIndex) => {
      const id = `demo-hourly-${gardenId}-${dayKey}-${tree.id}-${sampleIndex}`;
      if (existingIds.has(id)) return;
      const timestamp = now - hoursAgo * 3600000;
      const date = new Date(timestamp);
      const variation = ((tree.spotNumber * 7 + sampleIndex * 3) % 9) - 4;
      const ph = Number(Math.max(5.4, Math.min(7.1, (tree.lastPh ?? 6.35) + variation * 0.025)).toFixed(2));
      const ec = Number(Math.max(0.12, (tree.lastEc ?? 0.22) + variation * 0.008).toFixed(3));
      const moisture = Math.round(Math.max(52, Math.min(84, (tree.lastMoisture ?? 70) + variation * 1.2)));
      const temperature = Number(Math.max(25, Math.min(34, (tree.lastTemp ?? 29) + variation * 0.15)).toFixed(1));
      const hour = date.getHours();
      samples.push({
        id, gardenId, spotId: tree.id, deviceId: 'CDGuard Demo', locationName: tree.name,
        timestamp, savedAt: now, dayStr: date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }),
        timeStr: date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        sessionName: hour < 11 ? 'Sáng' : hour < 15 ? 'Trưa' : hour < 18 ? 'Chiều' : 'Khác',
        ph, ec, moisture, temperature, crs: null, crsVersion: PH_INDEX_VERSION, indexVersion: PH_INDEX_VERSION, phIndex: preparePhIndex(ph, {}), syncedToCloud: false, simulated: true,
        notes: 'Mẫu mô phỏng theo giờ do app tạo'
      });
    }));
    if (samples.length === 0) return;
    this.saveMeasurements([...samples, ...existing]);
    const latestByTree = new Map(samples.filter(sample => sample.timestamp > now - 60000).map(sample => [sample.spotId, sample]));
    const allTrees = this.getTreeLocations().map(tree => {
      const latest = latestByTree.get(tree.id);
      return latest ? { ...tree, lastPh: latest.ph, lastEc: latest.ec, lastMoisture: latest.moisture,
        lastTemp: latest.temperature, lastCrs: latest.crs, lastCrsVersion: latest.crsVersion, lastMeasuredAt: latest.timestamp, lastQualityFlags: evaluateReadingQuality(latest).qualityFlags } : tree;
    });
    this.saveTreeLocations(allTrees);
  },
  subscribeTreeLocations(listener: () => void): () => void {
    const onStorage = (event: StorageEvent) => {
      if (event.key === ROOM_KEYS.TREES || event.key === null) listener();
    };
    window.addEventListener('cdguard:trees-changed', listener);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('cdguard:trees-changed', listener);
      window.removeEventListener('storage', onStorage);
    };
  },

  getNextTreeNumber(gardenId: string): number {
    return this.getTreeLocations(gardenId).reduce((max, tree) => Math.max(max, tree.spotNumber), 0) + 1;
  },
  // --- TREE LOCATIONS MANAGEMENT ---
  getTreeLocations(gardenId?: string): TreeLocation[] {
    try {
      const data = gardenStorage.getItem(ROOM_KEYS.TREES);
      let list: TreeLocation[] = data ? JSON.parse(data) : [];
      const fieldGardenIds = new Set([PHI_YEN_GARDEN_ID, GARDEN_C_ID]);
      const fieldRows = this.getMeasurements().filter(r => fieldGardenIds.has(r.gardenId) && !r.simulated && !/^demo[-_]/i.test(r.id));
      list = list.map(tree => {
        if (!fieldGardenIds.has(tree.gardenId)) return tree;
        const latest = fieldRows.find(r => r.gardenId === tree.gardenId && r.spotId === tree.id);
        if (!latest) return { ...tree, lastPh: undefined, lastEc: undefined, lastMoisture: undefined, lastTemp: undefined, lastCrs: undefined, lastCrsVersion: undefined, lastMeasuredAt: undefined };
        return { ...tree, lastPh: latest.ph, lastEc: latest.ec, lastMoisture: latest.moisture, lastTemp: latest.temperature, lastCrs: undefined, lastCrsVersion: PH_INDEX_VERSION, lastMeasuredAt: latest.timestamp, lastQualityFlags: evaluateReadingQuality(latest).qualityFlags };
      });


      if (gardenId) {
        return list.filter(t => t.gardenId === gardenId);
      }
      return list;
    } catch (e) {
      console.error('[Room DB] Error loading tree locations:', e);
      return [];
    }
  },

  saveTreeLocations(trees: TreeLocation[]): void {
    try {
      gardenStorage.setItem(ROOM_KEYS.TREES, JSON.stringify(trees));
      window.dispatchEvent(new Event('cdguard:trees-changed'));
    } catch (e) {
      console.error('[Room DB] Error saving tree locations:', e);
    }
  },

  addOrUpdateTreeLocation(tree: TreeLocation): TreeLocation[] {
    const all = this.getTreeLocations();
    const idx = all.findIndex(t => t.id === tree.id);
    if (idx >= 0) {
      all[idx] = tree;
    } else {
      all.push(tree);
    }
    this.saveTreeLocations(all);
    return all.filter(t => t.gardenId === tree.gardenId);
  },

  deleteTreeLocation(id: string): void {
    const all = this.getTreeLocations();
    const updated = all.filter(t => t.id !== id);
    this.saveTreeLocations(updated);
  },

  // --- MEASUREMENTS HISTORY MANAGEMENT ---
  /** Analytical read: excludes reviewed field points and retired simulated rows. */
  getMeasurements(gardenId?: string, spotId?: string, fromDate?: string, toDate?: string): DetailedMeasurement[] {
    return this.getRawMeasurements(gardenId, spotId, fromDate, toDate).filter(r=>!phiYenReview(r).excluded);
  },
  /** Raw field view retains suspect readings; retired simulations remain storage/source only. */
  getRawMeasurements(gardenId?: string, spotId?: string, fromDate?: string, toDate?: string): DetailedMeasurement[] {
    return this.getStoredMeasurements(gardenId, spotId, fromDate, toDate).filter(r=>!phiYenReview(r).hidden);
  },
  /** Lossless storage read for append/update/backup; never use for charts or CRS. */
  getStoredMeasurements(gardenId?: string, spotId?: string, fromDate?: string, toDate?: string): DetailedMeasurement[] {
    try {
      const data = gardenStorage.getItem(ROOM_KEYS.MEASUREMENTS);
      let list: DetailedMeasurement[] = data ? JSON.parse(data) : [];

      if (gardenId) {
        list = list.filter(m => m.gardenId === gardenId);
      }
      if (spotId && spotId !== 'all') {
        list = list.filter(m => m.spotId === spotId);
      }
      if (fromDate) {
        const fromTs = new Date(`${fromDate}T00:00:00`).getTime();
        if (!isNaN(fromTs)) {
          list = list.filter(m => m.timestamp >= fromTs);
        }
      }
      if (toDate) {
        const toTs = new Date(`${toDate}T23:59:59.999`).getTime();
        if (!isNaN(toTs)) {
          list = list.filter(m => m.timestamp <= toTs);
        }
      }

      return list.sort((a, b) => b.timestamp - a.timestamp);
    } catch (e) {
      console.error('[Room DB] Error reading measurements:', e);
      return [];
    }
  },

  saveMeasurements(records: DetailedMeasurement[]): void {
    try {
      gardenStorage.setItem(ROOM_KEYS.MEASUREMENTS, JSON.stringify(records));
        if (typeof window !== 'undefined') window.dispatchEvent(new Event('cdguard:measurements-changed'));
    } catch (e) {
      console.error('[Room DB] Error saving measurements:', e);
      throw e;
    }
  },

  addMeasurement(record: DetailedMeasurement): void {
    const all = this.getStoredMeasurements();
    all.unshift(record);
    this.saveMeasurements(all);

    // Add to pending sync queue if offline
    if (!record.syncedToCloud) {
      this.enqueuePendingSync(record);
    }
  },

  deleteMeasurement(id: string): void {
    const data = gardenStorage.getItem(ROOM_KEYS.MEASUREMENTS);
    if (!data) return;
    const list: DetailedMeasurement[] = JSON.parse(data);
    const removed = list.find(m => m.id === id);
    const updated = list.filter(m => m.id !== id);
    this.saveMeasurements(updated);
    if (!removed) return;
    const tree = this.getTreeLocations(removed.gardenId).find(item => item.id === removed.spotId);
    if (!tree || tree.lastMeasuredAt !== removed.timestamp) return;
    const latest = updated.filter(item => !phiYenReview(item).excluded && item.gardenId === removed.gardenId && item.spotId === removed.spotId)
      .sort((a, b) => b.timestamp - a.timestamp)[0];
    this.addOrUpdateTreeLocation(latest ? { ...tree, lastPh: latest.ph, lastEc: latest.ec,
      lastMoisture: latest.moisture, lastTemp: latest.temperature, lastCrs: latest.crs, lastCrsVersion: latest.crsVersion, lastMeasuredAt: latest.timestamp, lastQualityFlags: evaluateReadingQuality(latest).qualityFlags }
      : { ...tree, lastPh: undefined, lastEc: undefined, lastMoisture: undefined, lastTemp: undefined, lastCrs: undefined, lastCrsVersion: undefined, lastMeasuredAt: undefined, lastQualityFlags: undefined });
  },

  // --- FERTILIZER & PESTICIDE LOGS ---
  getFertilizerLogs(gardenId?: string): FertilizerLogItem[] {
    try {
      const data = gardenStorage.getItem(ROOM_KEYS.FERTILIZERS);
      const list: FertilizerLogItem[] = data ? JSON.parse(data) : [];
      if (gardenId) {
        return list.filter(f => f.gardenId === gardenId);
      }
      return list;
    } catch (e) {
      console.error('[Room DB] Error reading fertilizer logs:', e);
      return [];
    }
  },

  saveFertilizerLogs(logs: FertilizerLogItem[]): void {
    try {
      gardenStorage.setItem(ROOM_KEYS.FERTILIZERS, JSON.stringify(logs));
    } catch (e) {
      console.error('[Room DB] Error saving fertilizer logs:', e);
    }
  },

  addFertilizerLog(log: FertilizerLogItem): void {
    const all = this.getFertilizerLogs();
    all.unshift(log);
    this.saveFertilizerLogs(all);
  },

  deleteFertilizerLog(id: string): void {
    const all = this.getFertilizerLogs();
    const updated = all.filter(f => f.id !== id);
    this.saveFertilizerLogs(updated);
  },

  // --- DISEASE SCANS ---
  getDiseaseScans(gardenId?: string): DiseaseAnalysisResult[] {
    try {
      const data = gardenStorage.getItem(ROOM_KEYS.DISEASES);
      let list: DiseaseAnalysisResult[] = data ? JSON.parse(data) : [];
      if (gardenId) {
        return list.filter(d => d.gardenId === gardenId);
      }
      return list;
    } catch (e) {
      console.error('[Room DB] Error reading disease scans:', e);
      return [];
    }
  },

  saveDiseaseScan(scan: DiseaseAnalysisResult): void {
    try {
      const all = this.getDiseaseScans();
      all.unshift(scan);
      gardenStorage.setItem(ROOM_KEYS.DISEASES, JSON.stringify(all));
    } catch (e) {
      console.error('[Room DB] Error saving disease scan:', e);
    }
  },

  // --- PENDING SYNC QUEUE FOR OFFLINE SYNC ---
  enqueuePendingSync(record: DetailedMeasurement): void {
    try {
      const queueData = gardenStorage.getItem(ROOM_KEYS.PENDING_SYNC);
      const queue: DetailedMeasurement[] = queueData ? JSON.parse(queueData) : [];
      queue.push(record);
      gardenStorage.setItem(ROOM_KEYS.PENDING_SYNC, JSON.stringify(queue));
    } catch (e) {
      console.error('[Room DB] Error queuing pending sync:', e);
    }
  },

  getPendingSyncQueue(): DetailedMeasurement[] {
    try {
      const queueData = gardenStorage.getItem(ROOM_KEYS.PENDING_SYNC);
      return queueData ? JSON.parse(queueData) : [];
    } catch (e) {
      return [];
    }
  },

  clearPendingSyncQueue(): void {
    gardenStorage.removeItem(ROOM_KEYS.PENDING_SYNC);
  },

  // --- CONFIGURATION AUDIT & HISTORY MANAGEMENT ---
  getConfigHistory(targetId?: string, type?: 'garden' | 'tree'): ConfigHistoryItem[] {
    try {
      const data = gardenStorage.getItem(ROOM_KEYS.CONFIG_HISTORY);
      let list: ConfigHistoryItem[] = data ? JSON.parse(data) : [];
      if (list.length === 0) {
        // Initial sample seed history
        list = [
          {
            id: 'hist-init-1',
            timestamp: Date.now() - 86400000 * 2,
            dateStr: new Date(Date.now() - 86400000 * 2).toLocaleDateString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
            type: 'garden',
            targetId: 'iot',
            targetName: 'Vườn 5 Cây Sầu Riêng Cai Lậy',
            action: 'create',
            summary: 'Khởi tạo cấu hình vườn (70m x 50m, 4 góc & gò đất cao ráo)'
          }
        ];
        this.saveConfigHistory(list);
      }
      if (targetId) {
        list = list.filter(h => h.targetId === targetId);
      }
      if (type) {
        list = list.filter(h => h.type === type);
      }
      return list.sort((a, b) => b.timestamp - a.timestamp);
    } catch (e) {
      console.error('[Room DB] Error loading config history:', e);
      return [];
    }
  },

  saveConfigHistory(history: ConfigHistoryItem[]): void {
    try {
      gardenStorage.setItem(ROOM_KEYS.CONFIG_HISTORY, JSON.stringify(history.slice(0, 100))); // keep latest 100 entries
    } catch (e) {
      console.error('[Room DB] Error saving config history:', e);
    }
  },

  addConfigHistory(entry: Omit<ConfigHistoryItem, 'id' | 'timestamp' | 'dateStr'>): ConfigHistoryItem {
    const now = Date.now();
    const dateObj = new Date(now);
    const dateStr = `${dateObj.toLocaleDateString('vi-VN')} ${dateObj.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`;
    const newRecord: ConfigHistoryItem = {
      ...entry,
      id: `hist-${now}-${Math.floor(Math.random() * 1000)}`,
      timestamp: now,
      dateStr
    };
    const all = this.getConfigHistory();
    all.unshift(newRecord);
    this.saveConfigHistory(all);
    return newRecord;
  }
};
