import test from 'node:test';
import assert from 'node:assert/strict';
import { choosePrioritySolution, solutionText, SOLUTION_FORBIDDEN, type PrioritySolution } from '../src/services/solutionDecision';
import type { DetailedMeasurement, TreeLocation } from '../src/services/roomStorageService';
import type { Garden } from '../src/types';

const NOW = Date.parse('2026-12-02T09:00:00+07:00'), DAY = 86400000;
const tree = { id: 'T1', gardenId: 'g', spotNumber: 1, name: 'Cây H1C1', variety: 'Ri6', canopyWidth: 6 } as TreeLocation;
const garden = (lime: object = { status: 'never' }, stage = 'unknown') => ({ id: 'g', name: 'Vườn thử', crop: 'Sầu riêng', soilTexture: 'clay_loam', limingHistory: lime, careProfile: { stage } }) as unknown as Garden;
const reading = (ph: number, extra: Partial<DetailedMeasurement> = {}): DetailedMeasurement => ({ id: 'r1', gardenId: 'g', spotId: 'T1', locationName: 'Cây H1C1',
  timestamp: NOW - DAY, dayStr: '', timeStr: '', sessionName: 'Sáng', corner: 2, ph, ec: 0.3, moisture: 45, temperature: 29, crs: null, syncedToCloud: false, simulated: false,
  manualMethod: 'Máy đo pH (nhập tay)', ...extra });
const sheet = { treeId: tree.id, bufferMgKgPh: 400, initialPh: 4.8, targetPh: 5.8, depthCm: 10, densityTPerM3: 1.2, envPercent: 85, innerM: 0.5, outerM: 3, product: 'vôi nông nghiệp CaCO₃', savedAt: NOW };

const cases: Record<string, PrioritySolution> = {
  'gốc úng dù pH phù hợp': choosePrioritySolution({ garden: garden(), tree, reading: reading(6.1), standingWater: true, now: NOW }),
  'đất chua vừa bón vôi': choosePrioritySolution({ garden: garden({ status: 'applied', appliedOn: '2026-11-20', amountPerTreeKg: 1.5, ringInnerM: 0.6, ringOuterM: 1.8, soilTilled: true }), tree, reading: reading(4.9), now: NOW }),
  'đất chua sau thu hoạch có phiếu đất': choosePrioritySolution({ garden: garden({ status: 'never' }, 'sau_thu_hoach'), tree, reading: reading(4.8), soilSheet: sheet, now: NOW }),
  'đất chua đang nuôi trái': choosePrioritySolution({ garden: garden({ status: 'never' }, 'nuoi_trai'), tree, reading: reading(4.9, { moisture: 30 }), now: NOW }),
  'pH cao': choosePrioritySolution({ garden: garden({ status: 'applied', appliedOn: '2026-03-01', ringInnerM: 0.5, ringOuterM: 2 }), tree, reading: reading(7.4), now: NOW }),
  'pH ngoài miền (4,2)': choosePrioritySolution({ garden: garden(), tree, reading: reading(4.2), now: NOW }),
};

test('6 ca cho ra 6 việc ưu tiên khác nhau', () => {
  const kinds = Object.values(cases).map(c => c.case);
  assert.deepEqual(kinds, ['drainage', 'after-lime', 'lime-plan', 'protect-roots', 'high-ph', 'lime-plan-pending']);
  assert.equal(new Set(Object.values(cases).map(c => c.title)).size, 6);
});
test('mỗi việc 3–4 bước, đủ làm gì / ở đâu / làm thế nào / xong khi nào', () => {
  for (const [name, c] of Object.entries(cases)) {
    assert.ok(c.steps.length >= 3 && c.steps.length <= 4, name);
    for (const s of c.steps) assert.ok(s.what && s.where && s.how && s.doneWhen, `${name}: ${s.what}`);
    assert.ok(c.sources.length > 0, name);
  }
});
test('màn Giải pháp không còn giao việc đo, lấy mẫu hay vệ sinh đầu dò', () => {
  for (const [name, c] of Object.entries(cases)) assert.doesNotMatch(solutionText(c), SOLUTION_FORBIDDEN, name);
});
test('úng ưu tiên dù pH phù hợp; vừa bón vôi không lặp khuyến nghị bón', () => {
  assert.equal(cases['gốc úng dù pH phù hợp'].careKind, 'drainage');
  const a = cases['đất chua vừa bón vôi'];
  assert.match(a.why, /20\/11\/2026/); assert.match(solutionText(a), /Hoãn bón thêm vôi/); assert.doesNotMatch(solutionText(a), /Rải \d/);
  assert.match(a.steps[0].where, /0,6–1,8 m/); assert.match(a.steps[2].doneWhen, /25\/12\/2026/);
});
test('ẩm bão hòa và EC cao khóa vôi, phân ngay cả khi chưa chọn nước đọng', () => {
  const g = garden({ status: 'never' }, 'sau_thu_hoach');
  const sensor = reading(4.8, { manualMethod: undefined, moisture: 92, ec: 1.8 });
  const solve = (sample: DetailedMeasurement, history = [sample], stage?: 'xiet_nuoc') =>
    choosePrioritySolution({ garden: g, tree, reading: sample, history, stage, soilSheet: sheet, now: NOW });
  for (const stage of [undefined, 'xiet_nuoc'] as const) {
    const wet = solve(sensor, [sensor], stage);
    assert.equal(wet.case, 'drainage');
    assert.match(wet.why, /92%/);
    assert.match(wet.why, /EC 1,8/);
    assert.equal(wet.limePlan, null);
    assert.equal(wet.crsGoal?.expected, null);
  }
  const saline = solve({ ...sensor, moisture: 60 });
  assert.equal(saline.case, 'salinity');
  assert.equal(saline.limePlan, null);
  assert.match(solutionText(saline), /Hoãn bón/);
  const fresh = { ...sensor, id: 'fresh', timestamp: NOW - 60_000, moisture: 60, ec: 0.5 };
  const earlier = { ...sensor, timestamp: NOW - 8 * DAY };
  assert.equal(solve(fresh, [earlier, fresh]).case, 'lime-plan');
  assert.equal(solve({ ...fresh, ec: 1.8, ecMethod: 'irrigation_water' }).case, 'lime-plan');
  assert.equal(solve(fresh, [fresh, { ...sensor, id: 'another-tree', spotId: 'T2', timestamp: NOW - 5_000 }]).case, 'lime-plan');
});
test('có phiếu đất: dùng lượng dự kiến của công cụ hiện có; thiếu phiếu: ghi rõ phần đang chờ', () => {
  const p = cases['đất chua sau thu hoạch có phiếu đất'];
  assert.ok(p.limePlan && p.limePlan.productKg > 0); assert.match(p.steps[1].what, /^Rải theo phiếu · khoảng [\d,]+ kg/); assert.equal(p.pending, null);
  const q = cases['pH ngoài miền (4,2)'];
  assert.equal(q.limePlan, null); assert.match(q.pending!, /phiếu đất của cây/); assert.match(q.crsText, /ngoài miền/);
  assert.doesNotMatch(solutionText(q), /Rải [\d,]+ kg/);
});
test('nuôi trái: bảo vệ rễ, hoãn cải tạo; pH cao: ngừng vôi, không gợi ý axit', () => {
  assert.match(solutionText(cases['đất chua đang nuôi trái']), /Hoãn bón vôi/);
  assert.match(cases['đất chua đang nuôi trái'].steps[0].how, /Chăm sóc cây/);
  const h = solutionText(cases['pH cao']); assert.match(h, /Ngừng bón vôi/); assert.match(h, /vệt vôi cũ/i);
});
test('đã ghi xử lý và có kết quả mới: chọn bước tiếp theo, không lặp checklist cũ', () => {
  const r = reading(6.2, { id: 'r-new', timestamp: NOW - 3600000 }), before = reading(6.2, { id: 'r-old', timestamp: NOW - 10 * DAY });
  const notes = [{ id: 'n', gardenId: 'g', treeId: 'T1', text: 'x', createdAt: NOW - 5 * DAY, solutionAction: { readingId: 'r-old', kind: 'drainage' as const } }];
  const still = choosePrioritySolution({ garden: garden(), tree, reading: r, history: [before], notes, standingWater: true, now: NOW });
  assert.equal(still.case, 'drainage-again'); assert.match(still.steps[1].what, /Mở thêm lối thoát/);
  const dry = choosePrioritySolution({ garden: garden(), tree, reading: r, history: [before], notes, now: NOW });
  assert.equal(dry.case, 'maintain'); assert.match(dry.why, /Đã làm: Khơi thông thoát nước/);
  const limed = choosePrioritySolution({ garden: garden(), tree, reading: reading(5.0, { id: 'r-new2', timestamp: NOW - 3600000 }), history: [before],
    notes: [{ ...notes[0], solutionAction: { readingId: 'r-old', kind: 'lime' as const } }], now: NOW });
  assert.equal(limed.case, 'after-lime', 'vôi đã ghi qua Ghi đã xử lý cũng chặn bón chồng');
});

test('tick rải vôi giữ bước cào tưới; sau khi xong mới vào theo dõi và vẫn ưu tiên úng', () => {
  const r = reading(5.1);
  const input = { garden: garden(), tree, reading: r, soilSheet: sheet, now: NOW };
  for (const key of ['lime-plan:2:r1', 'lime-plan:2']) {
    const note = { id: 'lime', gardenId: 'g', treeId: 'T1', createdAt: NOW - 60_000,
      text: 'Đã làm: Rải theo phiếu · 554 g', solutionAction: { readingId: r.id, kind: 'lime' as const },
      careAction: { source: 'solution-step' as const, id: `${key}:1` } };
    const doing = choosePrioritySolution({ ...input, notes: [note] });
    assert.equal(doing.case, 'finish-lime');
    assert.equal(doing.limeChecklistKey, key);
    assert.match(doing.steps[2].what, /Cào nhẹ và tưới ẩm/);
    assert.equal(choosePrioritySolution({ ...input, notes: [note], standingWater: true }).case, 'drainage');
    const watered = { ...note, id: 'watered', createdAt: NOW, solutionAction: undefined, careAction: { ...note.careAction, id: `${key}:2` } };
    assert.equal(choosePrioritySolution({ ...input, notes: [note, watered] }).case, 'after-lime');
    assert.equal(choosePrioritySolution({ ...input, notes: [note, { ...watered, treeId: 'other' }] }).case, 'finish-lime');
  }
});
test('lượng vôi theo đúng cây và diện tích rải, có khối lượng và mật độ', () => {
  const orchard=garden({status:'never'},'sau_thu_hoach');
  const other={...tree,id:'T2',name:'Cây 02'};
  const row1=reading(5.0),row2=reading(5.0,{spotId:other.id});
  const first=choosePrioritySolution({garden:orchard,tree,reading:row1,soilSheet:{...sheet,bufferMgKgPh:4000,initialPh:5.0,outerM:0.8},now:NOW});
  const second=choosePrioritySolution({garden:orchard,tree:other,reading:row2,soilSheet:{...sheet,treeId:other.id,bufferMgKgPh:4000,initialPh:5.0,outerM:1.5},now:NOW});
  assert.match(first.steps[1].what,/khoảng 554 g /);
  assert.match(second.steps[1].what,/khoảng 2,839 kg /);
  assert.match(first.steps[1].how,/451,8 g\/m²/);
  for(const soilSheet of [undefined,sheet,{...sheet,treeId:undefined}]){
    const result=choosePrioritySolution({garden:orchard,tree:other,reading:row2,soilSheet,now:NOW});
    assert.equal(result.case,'lime-plan-pending');
    assert.equal(result.limePlan,null);
    assert.doesNotMatch(result.steps.map(step=>step.what+' '+step.how).join(' '),/\d\s*(?:kg|g)\b/);
  }
});
test('mỗi việc và mỗi bước có biểu tượng riêng, không rơi về biểu tượng chung', () => {
  for (const [name, c] of Object.entries(cases)) {
    assert.ok(c.icon && c.icon !== 'check', name);
    for (const s of c.steps) assert.notEqual(s.icon, 'check', `${name}: ${s.what}`);
    assert.equal(c.fertilizerIcons?.length, c.fertilizer.length);
  }
  assert.equal(cases['gốc úng dù pH phù hợp'].steps[0].icon, 'stop-water');
  assert.equal(cases['đất chua sau thu hoạch có phiếu đất'].steps[1].icon, 'lime');
});
test('nhập tay, máy khác hay máy CDGuard đều dùng được', () => {
  for (const extra of [{ manualMethod: 'Giấy thử pH (ước lượng)' }, { manualMethod: undefined, deviceId: 'esp32-01', id: 'sensor-x' }, { manualMethod: 'Máy đo pH (nhập tay)', moisture: undefined as unknown as number }])
    assert.equal(choosePrioritySolution({ garden: garden(), tree, reading: reading(4.9, extra), now: NOW }).case, 'lime-plan-pending');
});
test('in ví dụ checklist của 6 ca', () => {
  for (const [name, c] of Object.entries(cases)) {
    console.log(`\n### ${name} → ${c.title}\n${c.why}`);
    c.steps.forEach((s, i) => console.log(`${i + 1}. ${s.what} — ${s.where}. ${s.how} Xong khi: ${s.doneWhen}`));
    if (c.pending) console.log(`Đang chờ: ${c.pending}`);
    console.log(`Tiếp theo: ${c.next}`);
  }
});

test('cá nhân hóa theo lịch sử cây nhưng phản ứng đợt vôi trước không tự sinh lượng mới', () => {
  const sess = (id: string, ph: number, t: number) => [1, 2, 3, 4].map(c => reading(ph + (c === 2 ? -0.15 : 0), { id: `${id}-${c}`, corner: c as 2, timestamp: t + c * 60000 }));
  const g = garden({ status: 'applied', appliedOn: '2026-07-01', amountPerTreeKg: 3 }, 'sau_thu_hoach');
  const LIME = Date.parse('2026-07-01T00:00:00+07:00');
  const weak = choosePrioritySolution({ garden: g, tree, reading: sess('c', 4.9, NOW - DAY)[1], history: [...sess('a', 4.8, LIME - 2 * DAY), ...sess('b', 4.9, LIME + 30 * DAY), ...sess('c', 4.9, NOW - DAY)], now: NOW });
  assert.equal(weak.case, 'lime-plan-pending'); assert.equal(weak.limePlan,null);
  assert.ok(weak.personal.some(l => l.kind === 'lime' && /phản ứng yếu/.test(l.text)));
  assert.ok(weak.personal.some(l => l.kind === 'corner' && /Góc 2/.test(l.text)));
  const good = choosePrioritySolution({ garden: g, tree, reading: sess('c', 5.2, NOW - DAY)[1], history: [...sess('a', 4.6, LIME - 2 * DAY), ...sess('b', 5.3, LIME + 30 * DAY), ...sess('c', 5.2, NOW - DAY)], now: NOW });
  assert.equal(good.limePlan,null);
  const dropping = choosePrioritySolution({ garden: garden({ status: 'never' }, 'nuoi_trai'), tree, reading: sess('z', 5.0, NOW - DAY)[1], history: [...sess('y', 5.6, NOW - 120 * DAY), ...sess('z', 5.0, NOW - DAY)], now: NOW });
  assert.ok(dropping.personal.some(l => /chua dần/.test(l.text)));
});

test('mục tiêu hạ CRS: pH cần để CRS < 25, bước gần, CRS dự kiến theo mức pH đã kiểm chứng hoặc theo chính cây', async () => {
  const { phForCrs } = await import('../src/services/solutionDecision');
  const { crsFromPH } = await import('../src/utils/cdResearchModel');
  assert.ok(Math.abs(crsFromPH(phForCrs(25))! - 25) < 1e-6); assert.ok(Math.abs(phForCrs(25) - 5.53) < 0.01);
  const c = choosePrioritySolution({ garden: garden({ status: 'never' }, 'sau_thu_hoach'), tree, reading: reading(4.73), now: NOW });
  assert.equal(c.crsGoal!.status, 'reduce'); assert.equal(c.crsGoal!.nextStep!.crs, 50);
  assert.ok(c.crsGoal!.expected!.low < c.crsGoal!.current && c.crsGoal!.expected!.high < c.crsGoal!.current);
  const keep = choosePrioritySolution({ garden: garden(), tree, reading: reading(6.2), now: NOW });
  assert.equal(keep.crsGoal!.status, 'keep'); assert.equal(keep.crsGoal!.expected, null);
});

test('kế hoạch theo mức CRS: giữ mốc 25/50/75 và không tự kê lượng vôi', async () => {
  const { crsBandPlan, PH_AT_CRS } = await import('../src/services/solutionDecision');
  assert.equal(crsBandPlan(10, 6, false).key, 'thap');
  assert.equal(crsBandPlan(30, 5.2, false).key, 'vua');
  assert.equal(crsBandPlan(60, 4.7, false).key, 'cao');
  assert.equal(crsBandPlan(80, 4.5, false).key, 'rat-cao');
  assert.equal(crsBandPlan(null, 4.2, true).key, 'ngoai-mien');
  assert.ok(Math.abs(PH_AT_CRS[25] - 5.53) < 0.01 && Math.abs(PH_AT_CRS[50] - 4.82) < 0.01 && Math.abs(PH_AT_CRS[75] - 4.57) < 0.01);
  const sGap = choosePrioritySolution({ garden: garden(), tree, reading: reading(5.51), history: [], notes: [], stage: 'sau_thu_hoach', standingWater: false, now: NOW });
  assert.notEqual(sGap.case, 'maintain');
  assert.equal(sGap.crsBand.key, 'vua');
  const cao = choosePrioritySolution({ garden: garden(), tree, reading: reading(4.7), history: [], notes: [], stage: 'sau_thu_hoach', standingWater: false, now: NOW });
  assert.equal(cao.limePlan,null);
  const vua = choosePrioritySolution({ garden: garden(), tree, reading: reading(4.9), history: [], notes: [], stage: 'sau_thu_hoach', standingWater: false, now: NOW });
  assert.equal(vua.limePlan,null);
  const nuoi = choosePrioritySolution({ garden: garden(), tree, reading: reading(4.7), history: [], notes: [], stage: 'nuoi_trai', standingWater: false, now: NOW });
  assert.match(nuoi.crsBand.deferred ?? '', /hoãn vôi/);
  for (const s of [sGap, cao, vua, nuoi]) assert.ok(!SOLUTION_FORBIDDEN.test(s.crsBand.plan + (s.crsBand.deferred ?? '')));
});

test('Giải pháp cấp cây: pH đại diện = trung vị các góc, việc cho cả cây', async () => {
  const { treeLevelReading } = await import('../src/services/treeCornerAggregate');
  const rows = [5.6, 5.3, 5.9, 5.8].map((ph, i) => reading(ph, { id: 'c' + i, corner: (i + 1) as DetailedMeasurement['corner'] }));
  const t = treeLevelReading(garden(), 'T1', rows, NOW)!;
  assert.equal(t.reading.corner, undefined);
  assert.ok(Math.abs(t.reading.ph - 5.7) < 1e-9);
  assert.equal(t.summary.worstCorner, 2);
  const s = choosePrioritySolution({ garden: garden(), tree, reading: t.reading, history: rows, notes: [], stage: 'sau_thu_hoach', standingWater: false, now: NOW });
  assert.equal(s.case, 'maintain', 'góc 2 chua nhưng CRS cả cây dưới 25 thì không bón vôi cả cây');
  assert.match(s.title, /cả cây/);
});

test('hai cây cùng pH/CRS thấp có việc đầu tiên khác nhau khi ẩm và lịch sử khác nhau', () => {
  const g = garden({ status: 'never' }, 'nuoi_trai');
  const profiles = [
    { id: 'T1', latest: [6.1, 6.1, 6.1, 6.1], previous: [6.1, 6.1, 6.1, 6.1], moisture: [30, 23, 32, 31] },
    { id: 'T2', latest: [6.1, 6.1, 6.1, 6.1], previous: [6.5, 6.5, 6.5, 6.5], moisture: [70, 70, 69, 72] },
    { id: 'T3', latest: [6.1, 6.1, 6.1, 6.1], previous: [6.1, 6.1, 6.1, 6.1], moisture: [70, 70, 69, 72] },
  ];
  const rows = profiles.flatMap(p => [p.previous, p.latest].flatMap((values, day) => values.map((ph, i) => reading(ph, {
    id: `${p.id}-${day}-${i}`, spotId: p.id, corner: (i + 1) as DetailedMeasurement['corner'], manualMethod: undefined,
    timestamp: NOW - (day ? 1 : 20) * DAY + i * 60_000, moisture: day ? p.moisture[i] : 70, ec: 0.5,
  }))));
  const [dry, falling, stable] = profiles.map(p => choosePrioritySolution({ garden: g, tree: { ...tree, id: p.id },
    reading: { ...rows.find(r => r.id === `${p.id}-1-0`)!, corner: undefined }, history: rows, now: NOW }));
  assert.equal(new Set([dry, falling, stable].map(p => p.crsText)).size, 1);
  assert.match(dry.steps[0].what, /Tưới.*góc 2/i);
  assert.match(dry.why, /Độ ẩm 30,5%.*góc 2/);
  assert.match(dry.summary!, /góc 2 \(23%\)/);
  assert.match(falling.steps[0].what, /Rà.*phân/);
  assert.match(falling.why, /6,5 → 6,1/);
  assert.match(stable.steps[0].what, /Giữ cách chăm/);
  assert.ok([dry, falling, stable].every(p => p.steps.some(s => s.id === '1' && s.what === 'Không bón thêm vôi')));
  const mixedHistory = rows.map(r => r.spotId === 'T2' && r.timestamp < NOW - 10 * DAY
    ? { ...r, phMethod: 'cacl2_0_01M' as const } : r);
  const mixed = choosePrioritySolution({ garden: g, tree: { ...tree, id: 'T2' },
    reading: { ...rows.find(r => r.id === 'T2-1-0')!, corner: undefined }, history: mixedHistory, now: NOW });
  assert.match(mixed.steps[0].what, /Giữ cách chăm/);
});

test('đất chua cùng pH chọn việc đầu khác nhau theo xu hướng hoặc góc chua lặp lại', () => {
  const g = garden({ status: 'never' }, 'sau_thu_hoach');
  const rows = (id: string, baseline: number[], current: number[]) => [baseline, current].flatMap((values, visit) => values.map((ph, i) => reading(ph, {
    id: `${id}-${visit}-${i}`, spotId: id, corner: (i + 1) as DetailedMeasurement['corner'], timestamp: NOW - (visit ? 1 : 20) * DAY + i * 60_000,
  })));
  const history = [...rows('T1', [5.3, 5.3, 5.3, 5.3], [4.9, 4.9, 4.9, 4.9]), ...rows('T2', [5, 4.7, 4.9, 4.9], [5, 4.7, 4.9, 4.9])];
  const solve = (id: string) => choosePrioritySolution({ garden: g, tree: {...tree, id}, history, now: NOW,
    reading: {...history.find(row => row.id === `${id}-1-2`)!, corner: undefined} });
  const falling = solve('T1'), localized = solve('T2');
  assert.equal(falling.crsText, localized.crsText);
  assert.match(falling.steps[0].what, /Rà.*lần bón/);
  assert.match(falling.summary!, /5,3 → 4,9/);
  assert.match(localized.steps[0].what, /góc 2/);
  assert.match(localized.summary!, /2\/2 phiên/);
  assert.equal(falling.limePlan, null);
  assert.equal(localized.limePlan, null);
});
