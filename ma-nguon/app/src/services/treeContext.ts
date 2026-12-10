import { roomStorageService, type DetailedMeasurement } from './roomStorageService';
import { PH_INDEX_VERSION } from './phIndex';

export function latestTreeReading(gardenId: string, treeId: string): DetailedMeasurement | undefined {
  return roomStorageService.getMeasurements(gardenId, treeId).find(row => !row.simulated && !/^demo[-_]/i.test(row.id) && !/mô phỏng/i.test(row.notes || '')
    && row.timestamp > 0 && [row.timestamp, row.ph, row.ec, row.moisture, row.temperature].every(Number.isFinite)
    && (Number.isFinite(row.crs) || row.indexVersion === PH_INDEX_VERSION && row.crs == null));
}
