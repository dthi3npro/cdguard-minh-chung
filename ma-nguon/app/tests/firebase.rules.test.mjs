import fs from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';

const PROJECT_ID = 'demo-cdguard-rules-test';
let env;

const profile = (name, role) => ({ name, role, createdAt: 1 });
const garden = ownerUid => ({ ownerUid, name: 'Vườn kiểm thử', crop: 'durian', createdAt: 1 });
const device = ownerUid => ({ ownerUid, fw: 'test-1', lastSeen: 1, battV: 7.4 });

function validReading(overrides = {}) {
  return {
    treeId: 'tree-01',
    sessionId: 'session-01',
    deviceId: 'esp32-01',
    ts: { '.sv': 'timestamp' },
    ph: 6.2,
    ec: 0.85,
    moisture: 55,
    temp: 29,
    raw: { n: 3, std: { ph: 0.02, ec: 0.01, moisture: 0.4, temp: 0.2 } },
    quality: {
      soilPreset: 'am', depthCm: 20, tiltDeg: 4, insertTries: 1,
      pilotUsed: false, mudFoot: false, battV: 7.4, stable: true, score: 0.92,
    },
    crs: { value: 16, level: 'xanh', version: 'rule-1' },
    simulated: false,
    ...overrides,
  };
}

async function seed() {
  await env.withSecurityRulesDisabled(async context => {
    const db = context.database();
    await db.ref('users').set({
      owner: profile('Chủ vườn', 'farmer'),
      other: profile('Người khác', 'farmer'),
      staff: profile('Cán bộ', 'staff'),
      admin: profile('Quản trị', 'admin'),
    });
    await db.ref('gardens/garden-a').set(garden('owner'));
    await db.ref('devices/esp32-01').set(device('owner'));
    await db.ref('data/legacy-01').set({ device_id: 'esp32-01', values: { ph: 6.2 } });
  });
}

before(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    database: {
      rules: fs.readFileSync(new URL('../database.rules.json', import.meta.url), 'utf8'),
    },
  });
});

beforeEach(async () => {
  await env.clearDatabase();
  await seed();
});

after(async () => {
  await env.cleanup();
});

describe('users', () => {
  test('người dùng đọc hồ sơ của mình nhưng không tự nâng quyền admin', async () => {
    const db = env.authenticatedContext('owner').database();
    await assertSucceeds(db.ref('users/owner').once('value'));
    await assertFails(db.ref('users/owner').update({ role: 'admin' }));
  });

  test('người chưa đăng nhập không đọc hồ sơ', async () => {
    const db = env.unauthenticatedContext().database();
    await assertFails(db.ref('users/owner').once('value'));
  });

  test('số pH giấy thử lưu dưới tài khoản của người đo', async () => {
    const path='users/owner/manual_ph/manual-test';
    const reading={id:'manual-test',gardenId:'garden-a',treeId:'tree-01',corner:2,ph:6,method:'Giấy thử pH (ước lượng)',timestamp:1000};
    await assertSucceeds(env.authenticatedContext('owner').database().ref(path).set(reading));
    await assertFails(env.authenticatedContext('other').database().ref(path).set(reading));
    await assertFails(env.unauthenticatedContext().database().ref(path).once('value'));
  });
});

describe('gardens và trees', () => {
  test('optional garden ring fields preserve owner access and reject invalid radii/mass/depth/density', async () => {
    const owner=env.authenticatedContext('owner').database();
    const path='gardens/garden-a/limingHistory';
    const ring={status:'applied',amountPerTreeKg:1.5,ringInnerM:0.5,ringOuterM:1,mixDepthM:0.2,bulkDensityTPerM3:1};
    await assertSucceeds(owner.ref(path).set(ring));
    await assertSucceeds(owner.ref(path).set({...ring,ringInnerM:0}));
    await assertSucceeds(owner.ref(path).set({status:'applied',ringInnerM:0}));
    await assertSucceeds(owner.ref(path).set({status:'applied',amount:12}));
    for(const patch of [{amountPerTreeKg:0},{amountPerTreeKg:-1},{ringInnerM:-1},{ringOuterM:0.5},{ringOuterM:0},{mixDepthM:0},{bulkDensityTPerM3:0},{mixDepthM:'0.2'},{extra:123}])await assertFails(owner.ref(path).set({...ring,...patch}));
    await assertFails(env.authenticatedContext('other').database().ref(path).set(ring));
    await assertFails(owner.ref('gardens/garden-a').update({ownerUid:'other',limingHistory:ring}));
  });

  test('lịch sử vôi là dữ liệu nhập tay và không mở quyền cho người khác', async () => {
    const owner = env.authenticatedContext('owner').database();
    const other = env.authenticatedContext('other').database();
    const liming = { status: 'applied', product: 'Vôi theo nhật ký', appliedOn: '2026-10-10', amount: 12, unit: 'kg', notes: 'Quanh tán' };
    await assertSucceeds(owner.ref('gardens/garden-a/limingHistory').set(liming));
    await assertFails(other.ref('gardens/garden-a/limingHistory').set(liming));
    await assertFails(owner.ref('gardens/garden-a/limingHistory').set({ ...liming, amount: -1 }));
    await assertFails(owner.ref('gardens/garden-a/limingHistory').set({ status: 'invented' }));
    await assertFails(owner.ref('gardens/garden-a').update({ ownerUid: 'other', limingHistory: liming }));
  });
  test('sa cấu nhận 12 lớp, Chưa biết và nhóm cũ, giữ quyền ownerUid', async () => {
    const owner = env.authenticatedContext('owner').database();
    const other = env.authenticatedContext('other').database();
    for (const texture of ['unknown','sand','loamy_sand','sandy_loam','loam','silt_loam','silt','sandy_clay_loam','clay_loam','silty_clay_loam','sandy_clay','silty_clay','clay','light_loam','medium_loam','heavy_loam']) {
      await assertSucceeds(owner.ref('gardens/garden-a/soilTexture').set(texture));
      await assertFails(other.ref('gardens/garden-a/soilTexture').set(texture));
    }
    await assertFails(owner.ref('gardens/garden-a/soilTexture').set('Đất phù sa'));
    await assertFails(other.ref('gardens/garden-a/soilTexture').set('sand'));
    await assertFails(owner.ref('gardens/garden-a/ownerUid').set('other'));
    await assertSucceeds(owner.ref('gardens/garden-a/soilTexture').remove());
  });
  test('chủ vườn đọc vườn và tạo cây', async () => {
    const db = env.authenticatedContext('owner').database();
    await assertSucceeds(db.ref('gardens/garden-a').once('value'));
    await assertSucceeds(db.ref('trees/garden-a/tree-01').set({ code: 'H1-C1', bed: 1 }));
  });

  test('người khác không đọc vườn và không tạo cây', async () => {
    const db = env.authenticatedContext('other').database();
    await assertFails(db.ref('gardens/garden-a').once('value'));
    await assertFails(db.ref('trees/garden-a/tree-01').set({ code: 'H1-C1' }));
  });

  test('chỉ liệt kê các vườn thuộc tài khoản đang đăng nhập', async () => {
    const db = env.authenticatedContext('owner').database();
    const snapshot = await assertSucceeds(db.ref('gardens').orderByChild('ownerUid').equalTo('owner').once('value'));
    const value = snapshot.val();
    if (!value?.['garden-a'] || Object.keys(value).length !== 1) throw new Error('Truy vấn vườn trả sai phạm vi chủ sở hữu.');
  });
});

describe('sessions', () => {
  test('chủ vườn tạo phiên đo của mình', async () => {
    const db = env.authenticatedContext('owner').database();
    await assertSucceeds(db.ref('sessions/session-01').set({
      gardenId: 'garden-a', uid: 'owner', startedAt: 1, deviceId: 'esp32-01', fw: 'test-1',
    }));
  });

  test('người khác không tạo phiên cho vườn', async () => {
    const db = env.authenticatedContext('other').database();
    await assertFails(db.ref('sessions/session-01').set({
      gardenId: 'garden-a', uid: 'other', startedAt: 1, deviceId: 'esp32-01', fw: 'test-1',
    }));
  });
});

describe('readings', () => {
  test('NPK tùy chọn nhận số không âm hoặc null, vẫn bắt buộc bốn chỉ số chính', async () => {
    const db = env.authenticatedContext('owner').database();
    await assertSucceeds(db.ref('readings/garden-a/nutrients').set(validReading({ n: null, p: 0, k: 12 })));
    await assertFails(db.ref('readings/garden-a/bad-n').set(validReading({ n: -1 })));
    await assertFails(db.ref('readings/garden-a/bad-p').set(validReading({ p: '12' })));
    const missing = validReading({ n: 12 }); delete missing.ec;
    await assertFails(db.ref('readings/garden-a/missing-ec').set(missing));
  });
  test('chủ vườn ghi số đo hợp lệ', async () => {
    const db = env.authenticatedContext('owner').database();
    await assertSucceeds(db.ref('readings/garden-a/reading-01').set(validReading()));
  });

  test('từ chối người khác và giá trị ngoài phạm vi', async () => {
    const other = env.authenticatedContext('other').database();
    const owner = env.authenticatedContext('owner').database();
    await assertFails(other.ref('readings/garden-a/reading-01').set(validReading()));
    await assertFails(owner.ref('readings/garden-a/reading-02').set(validReading({ ph: 15 })));
  });

  test('thiết bị đúng chủ được ghi, thiết bị giả mạo bị chặn', async () => {
    const validDevice = env.authenticatedContext('device-user', { device: true, deviceId: 'esp32-01' }).database();
    const wrongDevice = env.authenticatedContext('device-user-2', { device: true, deviceId: 'esp32-x' }).database();
    await assertSucceeds(validDevice.ref('readings/garden-a/reading-device').set(validReading()));
    await assertFails(wrongDevice.ref('readings/garden-a/reading-fake').set(validReading()));
  });

  test('admin được nhập bản ghi legacy với quality.score rỗng', async () => {
    const admin = env.authenticatedContext('admin').database();
    const legacy = validReading({ legacy: true });
    delete legacy.quality.score;
    await assertSucceeds(admin.ref('readings/legacy/old-01').set(legacy));
  });
});

describe('fertilizerLogs', () => {
  const row = () => ({ id: 'entry-1', gardenId: 'garden-a', dateStr: '2026-10-19', type: 'fertilizer', fertilizerType: 'kcl', productName: 'KCl', amount: 2, unit: 'kg', dosage: '2 kg', purpose: '', notes: '', createdAt: 1, updatedAt: 1 });
  test('chủ vườn thêm, đọc, sửa và xóa nhật ký; người khác và chưa đăng nhập bị chặn', async () => {
    const owner = env.authenticatedContext('owner').database();
    const other = env.authenticatedContext('other').database();
    const guest = env.unauthenticatedContext().database();
    const path = 'fertilizerLogs/garden-a/entry-1';
    await assertSucceeds(owner.ref(path).set(row()));
    await assertSucceeds(owner.ref('fertilizerLogs/garden-a').once('value'));
    await assertSucceeds(owner.ref(path).update({ amount: 3, dosage: '3 kg', updatedAt: 2 }));
    for (const db of [other, guest]) {
      await assertFails(db.ref('fertilizerLogs/garden-a').once('value'));
      await assertFails(db.ref(path).set(row())); await assertFails(db.ref(path).remove());
    }
    await assertSucceeds(owner.ref(path).remove());
  });
  test('nhật ký từ chối giả mã vườn, lượng âm, loại phân/đơn vị sai và trường lạ', async () => {
    const db = env.authenticatedContext('owner').database();
    const path = 'fertilizerLogs/garden-a/entry-1';
    for (const change of [{ gardenId: 'garden-b' }, { id: 'other' }, { amount: 0 }, { amount: -1 }, { fertilizerType: 'unreviewed' }, { unit: 'bag' }, { dateStr: '2026-13-01' }, { updatedAt: 0 }, { ownerUid: 'owner' }]) await assertFails(db.ref(path).set({ ...row(), ...change }));
  });
  test('staff và admin giữ quyền quản lý theo phân quyền hiện có', async () => {
    for (const uid of ['staff', 'admin']) {
      const db = env.authenticatedContext(uid).database();
      await assertSucceeds(db.ref('fertilizerLogs/garden-a/entry-1').set(row()));
      await assertSucceeds(db.ref('fertilizerLogs/garden-a').once('value'));
    }
  });
});

describe('labResults', () => {
  const labResult = {
    treeId: 'tree-01', readingIds: ['reading-01'], cdMgKg: 0.3,
    method: 'ICP-MS', lab: 'Phòng thử nghiệm', sampledAt: 1, fileUrl: 'https://example.test/result.pdf',
  };

  test('chủ vườn được đọc nhưng không được ghi kết quả lab', async () => {
    await env.withSecurityRulesDisabled(context => context.database().ref('labResults/garden-a/sample-01').set(labResult));
    const db = env.authenticatedContext('owner').database();
    await assertSucceeds(db.ref('labResults/garden-a/sample-01').once('value'));
    await assertFails(db.ref('labResults/garden-a/sample-02').set(labResult));
  });

  test('staff được ghi kết quả lab', async () => {
    const db = env.authenticatedContext('staff').database();
    await assertSucceeds(db.ref('labResults/garden-a/sample-01').set(labResult));
  });
});

describe('CRS theo pH chờ công thức', () => {
  const pending = () => validReading({ crs: null, indexVersion: 'ph-pending-1',
    phIndex: { version: 'ph-pending-1', status: 'awaiting_formula', score: null, source: null,
      ph: 6.2, soilTexture: 'unknown', limingHistory: { status: 'unknown' } },
    n: null, p: 0, k: 12, nutrientSources: { p: 'manual', k: 'sensor' }, sensorNutrients: { n: null, p: 0, k: 12 } });
  test('nhận bản ghi mới thiếu điểm nhưng có phiên bản và ngữ cảnh; giữ quyền chủ vườn', async () => {
    const db = env.authenticatedContext('owner').database();
    await assertSucceeds(db.ref('readings/garden-a/pending').set(pending()));
    await assertFails(env.authenticatedContext('other').database().ref('readings/garden-a/other').set(pending()));
    await assertFails(db.ref('readings/garden-a/missing-legacy').set(validReading({ crs: null })));
  });
  test('không nhận điểm giả, pH snapshot lệch, sa cấu sai hoặc nguồn NPK giả', async () => {
    const db = env.authenticatedContext('owner').database(); const row = pending();
    await assertFails(db.ref('readings/garden-a/fake-score').set({ ...row, phIndex: { ...row.phIndex, score: 0 } }));
    await assertFails(db.ref('readings/garden-a/old-score').set({ ...row, crs: { value: 0, level: 'xanh', version: 'rule-2' } }));
    await assertFails(db.ref('readings/garden-a/wrong-ph').set({ ...row, phIndex: { ...row.phIndex, ph: 5 } }));
    await assertFails(db.ref('readings/garden-a/texture').set({ ...row, phIndex: { ...row.phIndex, soilTexture: 'invented' } }));
    await assertFails(db.ref('readings/garden-a/nutrient-origin').set({ ...row, nutrientSources: { p: 'invented' } }));
  });
});

describe('devices và dữ liệu cũ', () => {
  test('/data nhận thời gian đo cũ, giữ nguyên ts và vẫn chặn timestamp lỗi hoặc ghi đè', async () => {
    const db = env.unauthenticatedContext().database();
    const packet = { device_id: 'esp32-01', values: { ph: 6.4, ec: 177, moisture: 28.3, temp: 28, n: 43, p: 28, k: 126 } };
    for (const [id, ts] of [['yesterday', Date.now() - 86400000], ['june', Date.UTC(2026, 5, 1)], ['offline-week', Date.now() - 7 * 86400000]]) {
      await assertSucceeds(db.ref(`data/${id}`).set({ ...packet, ts }));
      const stored = await db.ref(`data/${id}/ts`).once('value');
      if (stored.val() !== ts) throw new Error('Thời gian đo cũ đã bị thay đổi');
    }
    for (const [id, ts] of [['zero', 0], ['negative', -1], ['text', '2026-06-01'], ['future', Date.now() + 3600000]]) {
      await assertFails(db.ref(`data/invalid-${id}`).set({ ...packet, ts }));
    }
    await assertFails(db.ref('data/missing-ts').set(packet));
    await assertFails(db.ref('data/yesterday/ts').set(Date.now()));
    await assertFails(db.ref('data/yesterday').remove());
  });
  test('chủ đọc thiết bị nhưng chỉ admin được đổi cấu hình', async () => {
    const ownerDb = env.authenticatedContext('owner').database();
    const adminDb = env.authenticatedContext('admin').database();
    await assertSucceeds(ownerDb.ref('devices/esp32-01').once('value'));
    await assertFails(ownerDb.ref('devices/esp32-01/fw').set('hacked'));
    await assertSucceeds(adminDb.ref('devices/esp32-01').update({ fw: 'test-2' }));
  });

  test('/data công khai để đối chiếu, chỉ thêm bản ghi đúng cấu trúc; không sửa/xóa lịch sử', async () => {
    const ownerDb = env.authenticatedContext('owner').database();
    const publicDb = env.unauthenticatedContext().database();
    await assertSucceeds(ownerDb.ref('data/legacy-01').once('value'));
    await assertSucceeds(publicDb.ref('data/legacy-01').once('value'));
    await assertFails(ownerDb.ref('data/new-record').set({ test: true }));
    const reading = { device_id: 'esp32-01', ts: { '.sv': 'timestamp' }, values: { ph: 5.1, ec: 118, moisture: 65, temp: 29 } };
    await assertSucceeds(publicDb.ref('data/new-valid-record').set(reading));
    await assertSucceeds(publicDb.ref('data/nutrients').set({ ...reading, values: { ...reading.values, n: null, p: 0, k: 12 } }));
    await assertFails(publicDb.ref('data/bad-nutrients').set({ ...reading, values: { ...reading.values, k: -1 } }));
    await assertFails(publicDb.ref('data/new-valid-record/values/ph').set(6));
    await assertFails(publicDb.ref('data/new-valid-record').remove());
    await assertFails(ownerDb.ref('data/new-valid-record').set(reading));
    await assertFails(publicDb.ref('data/bad-range').set({ ...reading, values: { ...reading.values, ph: 15 } }));
    await assertSucceeds(publicDb.ref('data/old-timestamp').set({ ...reading, ts: 1 }));
    await assertFails(publicDb.ref('data/unknown-fields').set({ ...reading, ownerToken: 'not-supported' }));
  });

  test('gói đo có mã vườn/cây/phiên và góc hợp lệ, giữ tương thích dữ liệu cũ', async () => {
    const db = env.unauthenticatedContext().database();
    const bound = { device_id: 'esp32-01', ts: { '.sv': 'timestamp' }, garden_id: 'garden-a', tree_id: 'tree-01',
      session_id: 'session-01', measurement_id: 'm1', tree_num: 1, spot_num: 2, corner: 2,
      values: { ph: 5.1, ec: 118, moisture: 65, temp: 29, n: 0, p: null }, action: 'MEASURE_DONE' };
    await assertSucceeds(db.ref('data/bound').set(bound));
    await assertFails(db.ref('data/bound-bad-corner').set({ ...bound, corner: 5 }));
    await assertFails(db.ref('data/bound-bad-tree').set({ ...bound, tree_num: 1.5 }));
    await assertFails(db.ref('data/bound-bad-session').set({ ...bound, session_id: 12 }));
  });

  test('góc mục tiêu tùy chọn, chỉ nhận số nguyên 1–4, không bắt buộc bối cảnh', async () => {
    const target = env.authenticatedContext('owner').database().ref('devices/esp32-01/target');
    const base = { gardenId: 'garden-a', treeId: 'tree-01', sessionId: 'session-01', soilPreset: 'am', depthCm: 20, selectedAt: { '.sv': 'timestamp' } };
    await assertSucceeds(target.set({ ...base, corner: 2 }));
    await assertFails(target.set({ ...base, corner: 5 }));
    await assertFails(target.set({ ...base, corner: 1.5 }));
  });

  test('chủ thiết bị được chọn cây mục tiêu nhưng không sửa firmware', async () => {
    const ownerDb = env.authenticatedContext('owner').database();
    await assertSucceeds(ownerDb.ref('devices/esp32-01/target').set({
      gardenId: 'garden-a', treeId: 'tree-01', sessionId: 'session-01',
      soilPreset: 'am', depthCm: 20, selectedAt: { '.sv': 'timestamp' },
    }));
    await assertFails(ownerDb.ref('devices/esp32-01/fw').set('owner-hacked'));
  });
});


describe('F2 optional fields and owner isolation',()=>{
  test('care profile validates stage and EC verification evidence without changing owner',async()=>{
    const db=env.authenticatedContext('owner').database();
    await assertSucceeds(db.ref('gardens/garden-a/careProfile').set({stage:'ra_hoa',ecChannelVerified:false}));
    await assertFails(db.ref('gardens/garden-a/careProfile').set({stage:'made-up'}));
    await assertFails(db.ref('gardens/garden-a/careProfile').set({ecChannelVerified:true}));
    await assertSucceeds(db.ref('gardens/garden-a/careProfile').set({ecChannelVerified:true,ecVerificationReference:'unit-test evidence'}));
    await assertFails(env.authenticatedContext('other').database().ref('gardens/garden-a/careProfile').set({stage:'nuoi_trai'}));
  });
  test('water is separate and scoped; server day limits and push tokens are not client writable',async()=>{
    const db=env.authenticatedContext('owner').database();
    const water={id:'w',gardenId:'garden-a',medium:'water',ec:800,source:'manual',measuredAt:1,savedAt:2};
    await assertSucceeds(db.ref('users/owner/water_readings/garden-a/w').set(water));
    await assertFails(db.ref('users/owner/water_readings/garden-a/w').set({...water,medium:'soil'}));
    await assertFails(env.authenticatedContext('other').database().ref('users/owner/water_readings/garden-a/x').set(water));
    await assertFails(db.ref('gardenAlertNotificationDays/owner/test').set({claimedAt:1}));
    await assertFails(db.ref('gardenAlertNotificationTokens/owner/test').set({token:'test only'}));
    await assertFails(db.ref('users/owner/care_events/garden-a/x').set({id:'x',gardenId:'garden-a',type:'watering',occurredAt:0,createdAt:1}));
  });
});
