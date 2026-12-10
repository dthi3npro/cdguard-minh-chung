const databaseUrl = (process.env.FIREBASE_DATABASE_URL
  || 'https://cdguard-7700a-default-rtdb.asia-southeast1.firebasedatabase.app').replace(/\/$/, '');
const token = process.env.FIREBASE_ID_TOKEN;
const apply = process.argv.includes('--apply');

if (!token) {
  console.error('Thiếu FIREBASE_ID_TOKEN của tài khoản staff/admin. Không có dữ liệu nào được thay đổi.');
  process.exit(1);
}

const withAuth = path => `${databaseUrl}${path}${path.includes('?') ? '&' : '?'}auth=${encodeURIComponent(token)}`;
const safeKey = value => String(value).replace(/[.#$/\[\]]/g, '_');
const level = score => score >= 80 ? 'do' : score >= 50 ? 'cam' : score >= 20 ? 'vang' : 'xanh';

function calculateCRS(ph, ec, moisture, temp) {
  const p = ph <= 4.5 ? 1 : ph >= 7 ? 0 : (7 - ph) / 2.5;
  const e = ec <= 0.5 ? 0 : ec >= 4 ? 1 : (ec - 0.5) / 3.5;
  const m = Math.max(0, 1 - Math.abs(moisture - 30) / 30);
  const t = ph >= 7 ? 0 : Math.min(1, Math.max(0, (temp - 20) / 20));
  return Math.min(100, Math.max(0, Math.round(100 * (0.45 * p + 0.25 * e + 0.2 * m + 0.1 * t))));
}

const response = await fetch(withAuth('/data.json'));
if (!response.ok) throw new Error(`Không đọc được /data: HTTP ${response.status}`);
const source = await response.json() || {};
let valid = 0;
let skipped = 0;

for (const [oldId, record] of Object.entries(source)) {
  const values = record?.values;
  if (!values || ![values.ph, values.ec, values.moisture, values.temp].every(Number.isFinite)) {
    skipped += 1;
    continue;
  }
  const ec = values.ec > 20 ? values.ec / 1000 : values.ec;
  const crs = calculateCRS(values.ph, ec, values.moisture, values.temp);
  const payload = {
    treeId: safeKey(record.tree_id || record.treeId || 'unknown'),
    sessionId: 'legacy-import',
    deviceId: record.device_id || 'unknown',
    ts: { '.sv': 'timestamp' },
    tsDevice: Number.isFinite(record.ts) ? record.ts : 0,
    ph: values.ph, ec, moisture: values.moisture, temp: values.temp,
    raw: { n: 1, std: { ph: 0, ec: 0, moisture: 0, temp: 0 } },
    quality: {
      soilPreset: 'am', depthCm: 20, tiltDeg: 0, insertTries: 1,
      pilotUsed: false, mudFoot: false, battV: 0, stable: false,
    },
    crs: { value: crs, level: level(crs), version: 'rule-1' },
    simulated: record.simulated === true,
    legacy: true,
  };
  valid += 1;
  if (!apply) continue;
  const write = await fetch(withAuth(`/readings/legacy/${safeKey(oldId)}.json`), {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  });
  if (!write.ok) throw new Error(`Không nhập được ${oldId}: HTTP ${write.status}`);
}

console.log(`${apply ? 'Đã nhập' : 'Dry-run'}: ${valid} bản ghi hợp lệ; bỏ qua ${skipped} bản ghi lỗi.`);
if (!apply) console.log('Chưa ghi Firebase. Thêm --apply sau khi kiểm tra kết quả dry-run.');
