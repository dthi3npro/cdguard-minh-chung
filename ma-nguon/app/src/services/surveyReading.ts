import type { HardwareIncomingPayload } from './firebaseService';
import { readSensorNutrients } from './nutrientEstimates';
import type { Garden, CornerIndex } from '../types';
import { roomStorageService } from './roomStorageService';
import { recordForSelectedTree, storeTreeRecord } from './treeMeasurementService';
import { IS_DEMO_MODE } from './demoMode';

export function validateSurveyReading(payload: HardwareIncomingPayload, expected: {
  deviceId: string; gardenId: string; sessionId: string; treeIndex: number; spotIndex: number;
}, now = Date.now()) {
  const raw = payload.raw || {};
  if (payload.deviceId !== expected.deviceId || raw.garden_id !== expected.gardenId || raw.session_id !== expected.sessionId
    || raw.tree_num !== expected.treeIndex || raw.spot_num !== expected.spotIndex) {
    throw new Error('Chưa nhận đúng vườn, cây, góc và phiên khảo sát. Máy cần gửi lại đầy đủ mã trước khi lưu.');
  }
  if (!Number.isFinite(payload.ts) || payload.ts <= 0 || payload.ts > now + 60000) throw new Error('Gói đo thiếu thời gian gốc hợp lệ. Chưa lưu.');
  if (![payload.ph, payload.ec, payload.moisture, payload.temp].every(value => typeof value === 'number' && Number.isFinite(value))
    || payload.ph < 0 || payload.ph > 14 || payload.ec < 0 || payload.ec > 10 || payload.moisture < 0 || payload.moisture > 100
    || payload.temp < -50 || payload.temp > 100) throw new Error('Thông số khảo sát chưa hợp lệ. Hãy đo lại.');
  return readSensorNutrients(payload);
}

/** A survey counter must resolve to an existing tree in this garden before any write. */
export function persistSurveyReading(payload: HardwareIncomingPayload, garden: Garden, sessionId: string,
  treeIndex: number, corner: CornerIndex, now = Date.now(), simulated = false) {
  if (simulated && !IS_DEMO_MODE) throw new Error('Chế độ thiết bị thật không cho tạo số đo mô phỏng.');
  const nutrients = validateSurveyReading(payload, { deviceId: simulated ? 'CDGuard Demo' : garden.deviceId,
    gardenId: garden.id, sessionId, treeIndex, spotIndex: corner }, now);
  const tree = roomStorageService.getTreeLocations(garden.id).find(row => row.spotNumber === treeIndex);
  if (!tree) throw new Error('Chưa có hồ sơ cây này trong vườn. Hãy thêm hoặc chọn đúng cây trước khi đo.');
  const record = recordForSelectedTree(simulated ? { ...garden, deviceId: 'CDGuard Demo' } : garden, tree,
    { success: true, online: true, data: { ...nutrients, deviceId: payload.deviceId, gardenId: garden.id, treeId: tree.id,
      corner, ts: payload.ts, ph: payload.ph, ec: payload.ec, moisture: payload.moisture, temp: payload.temp } }, 0, now);
  return storeTreeRecord({ ...record, simulated });
}
