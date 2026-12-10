import test from 'node:test';
import assert from 'node:assert/strict';
import { sensorUsageReply } from '../src/services/sensorUsageReply';
test('assistant explains pending readings and explicit save/discard without claiming cloud deletion',()=>{
 const answer=sensorUsageReply('Số đo mới chưa lưu vào cây thì làm sao?')!;
 assert.match(answer,/Lưu ngay/);assert.match(answer,/Bỏ số đo/);assert.match(answer,/không xóa dữ liệu gốc Firebase/);
});
test('assistant distinguishes wifi, Firebase reception and missing sensor nutrients',()=>{
 assert.match(sensorUsageReply('Máy có wifi mà app chưa nhận số đo')!,/WiFi.*chưa/);
 assert.match(sensorUsageReply('Sao NPK chưa lên app')!,/firmware/);
 assert.match(sensorUsageReply('Lỗi Firebase 401 là gì')!,/token.*quyền/);
 assert.equal(sensorUsageReply('Bón bao nhiêu kg vôi'),null);
 assert.equal(sensorUsageReply('CRS cây đang bao nhiêu'),null);
});
