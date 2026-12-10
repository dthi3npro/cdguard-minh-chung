import assert from 'node:assert/strict';
import { roomStorageService, type DetailedMeasurement } from '../src/services/roomStorageService';
import { summarizeCurrentCRS } from '../src/utils/crsCalculator';

const data = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
  },
});

const oldRecord: DetailedMeasurement = {
  id: 'old', gardenId: 'garden-1', spotId: 'tree-1', locationName: 'Cây 1',
  timestamp: 1000, dayStr: '01/01', timeStr: '08:00', sessionName: 'Sáng',
  ph: 5, ec: 3, moisture: 85, temperature: 30, crs: 17,
  syncedToCloud: true,
};
roomStorageService.saveMeasurements([oldRecord]);
const loaded = roomStorageService.getMeasurements('garden-1');
assert.equal(loaded[0].crs, 17, 'Không tính lại điểm CRS cũ');
assert.equal(loaded[0].crsVersion, undefined, 'Không gán giả phiên bản mới cho bản ghi cũ');
assert.deepEqual(JSON.parse(data.get('room_measurements')!), [oldRecord], 'Đọc lịch sử không ghi đè dữ liệu');
assert.deepEqual(summarizeCurrentCRS([
  { crs: oldRecord.crs },
  { crs: 60, crsVersion: 'rule-1' },
  { crs: 20, crsVersion: 'rule-2' },
  { crs: 40, crsVersion: 'rule-2' },
]), { sampleCount: 2, average: 30 }, 'Chỉ CRS rule-2 được đưa vào trung bình');
assert.deepEqual(summarizeCurrentCRS([{ crs: oldRecord.crs }]), { sampleCount: 0, average: null }, 'Không có CRS rule-2 thì không tạo trung bình');
console.log('PASS: CRS cũ giữ nguyên điểm/phiên bản và không bị gộp vào CRS rule-2.');
