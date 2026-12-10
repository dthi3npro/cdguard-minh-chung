import { Garden } from '../types';
import { ExpectedReading, RealtimeReading, fetchRealtimeReading } from './realtimeReading';
import { roomStorageService, TreeLocation } from './roomStorageService';
import { recordForSelectedTree, storeTreeRecord, syncTreeRecord } from './treeMeasurementService';
import { isReadingFresh } from './deviceStatus';
import { readNutrientEstimates, applyNutrientDraft, type NutrientDraft } from './nutrientEstimates';

// Commit locally first so displaying the measured values never waits for cloud backup.
export function applyRealtimeToTree(garden: Garden, tree: TreeLocation, reading: RealtimeReading, now = Date.now(), expected?: ExpectedReading, manualNutrients?: NutrientDraft) {
  if (expected && (reading.deviceId !== expected.deviceId || reading.gardenId !== expected.gardenId
    || reading.treeId !== expected.treeId || reading.sessionId !== expected.sessionId
    || !reading.measurementId || reading.ts <= expected.selectedAt)) {
    throw new Error('Số đo không thuộc cây và phiên đang chọn. Chưa lưu bản ghi.');
  }
  if (expected?.corner && reading.corner !== expected.corner) throw new Error('Số đo không thuộc góc đang chọn.');
  const measurementRecordId = reading.measurementId ? `sensor-${reading.deviceId}-${reading.measurementId}` : undefined;
  const duplicate = measurementRecordId && roomStorageService.getMeasurements().find(item => item.id === measurementRecordId);
  if (duplicate) {
    if (duplicate.corner !== reading.corner) throw new Error('Gói đo đã lưu cho góc khác.');
    if (duplicate.gardenId !== garden.id || duplicate.spotId !== tree.id) throw new Error('Gói đo này đã lưu cho cây khác. Hãy thực hiện phép đo mới.');
    return duplicate;
  }
  if (!isReadingFresh(reading.ts, now)) throw new Error('Chưa có số đo mới. Hãy đo cây này rồi lấy lại.');
  const current = roomStorageService.getTreeLocations(garden.id).find(t => t.id === tree.id);
  if (!current) throw new Error('Cây này không còn trong vườn. Hãy chọn lại cây.');
  if (current.lastMeasuredAt && reading.ts <= current.lastMeasuredAt) throw new Error('Cây đã có số đo này. Hãy thực hiện lần đo mới.');
  const record = recordForSelectedTree(garden, current, {
    success: true, online: true,
    data: { ...readNutrientEstimates(reading), corner: reading.corner, siteContext: reading.siteContext, qualityFlags: reading.qualityFlags,
      gardenId: expected ? garden.id : reading.gardenId, treeId: expected ? current.id : reading.treeId,
      deviceId: reading.deviceId, sessionId: reading.sessionId, ts: reading.ts, ph: reading.ph, ec: reading.ec / 1000,
      moisture: reading.moisture, temp: reading.temp },
  }, expected?.selectedAt ?? 0, now);
  if (measurementRecordId) record.id = measurementRecordId;
  return storeTreeRecord(manualNutrients ? applyNutrientDraft(record, manualNutrients) : record);
}

export async function receiveRealtimeForTree(garden: Garden, tree: TreeLocation, expected: ExpectedReading) {
  const reading = await fetchRealtimeReading(undefined, expected);
  const record = applyRealtimeToTree(garden, tree, reading, Date.now(), expected);
  void syncTreeRecord(record);
  return record;
}
