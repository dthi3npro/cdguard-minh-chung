import test from 'node:test';
import assert from 'node:assert/strict';
import { crsInputGuards, crsInputGuardText } from '../src/services/crsInputGuards';
import { SOLUTION_FORBIDDEN } from '../src/services/solutionDecision';

const DEC = Date.parse('2026-12-02T09:00:00+07:00'), MAR = Date.parse('2027-03-10T09:00:00+07:00');

test('5 việc chặn đầu vào, đều có nguồn và không có bước đo/lấy mẫu', () => {
  const g = crsInputGuards({ now: DEC });
  assert.equal(g.length, 5);
  for (const x of g) { assert.ok(x.sources.length > 0); assert.ok(!SOLUTION_FORBIDDEN.test(crsInputGuardText(x)), x.id); }
  assert.equal(new Set(g.map(x => x.id)).size, 5);
});
test('ưu tiên theo bối cảnh: mùa mặn, nuôi trái, đất chua', () => {
  assert.equal(crsInputGuards({ now: DEC }).at(0)?.id, 'no-kcl');
  assert.equal(crsInputGuards({ now: MAR }).at(0)?.id, 'no-salty-water');
  assert.deepEqual(crsInputGuards({ now: DEC, stage: 'nuoi_trai', ph: 4.8 }).slice(0, 2).map(x => x.id), ['no-kcl', 'mulch']);
});
test('không bịa ngưỡng Cd cho phân lân', () => {
  const lowCd = crsInputGuards({ now: DEC }).find(x => x.id === 'low-cd-inputs')!;
  assert.match(lowCd.doThis, /Cd ≤ 5 mg\/kg/);
  assert.doesNotMatch(lowCd.doThis, /lân[^.]*≤/);
});

test('ô tick ghi vào nhật ký vườn theo cây; bỏ tick thì xóa; tick bón vôi thêm nhắc lịch', async () => {
  const React = (await import('react')).default;
  const { renderToStaticMarkup } = await import('react-dom/server');
  const store = new Map<string, string>();
  Object.assign(globalThis, { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) }, window: new EventTarget() });
  const { fieldJournal } = await import('../src/services/fieldJournalService');
  const { setCareTick, careTicks } = await import('../src/services/careTicks');
  const { CrsInputGuards } = await import('../src/components/CrsInputGuards');
  setCareTick({ gardenId: 'g', treeId: 'T1', source: 'crs-guard', id: 'no-kcl', label: 'Bón kali bằng K₂SO₄' }, true);
  setCareTick({ gardenId: 'g', treeId: 'T1', source: 'crs-guard', id: 'mulch', label: 'Phủ gốc' }, true);
  const html = renderToStaticMarkup(React.createElement(CrsInputGuards, { gardenId: 'g', treeId: 'T1', now: DEC }));
  assert.equal((html.match(/type="checkbox"/g) ?? []).length, 5);
  assert.match(html, /Đã làm 2\/5/);
  assert.match(html, /Đã ghi nhật ký ngày/);
  assert.match(renderToStaticMarkup(React.createElement(CrsInputGuards, { gardenId: 'g', treeId: 'T2', now: DEC })), /Đã làm 0\/5/);
  assert.ok(fieldJournal.listNotes('g').some(n => n.text === 'Đã làm: Phủ gốc' && n.treeId === 'T1'));
  setCareTick({ gardenId: 'g', treeId: 'T1', source: 'crs-guard', id: 'mulch', label: 'Phủ gốc' }, false);
  assert.equal(careTicks('g', 'T1', 'crs-guard').has('mulch'), false);
  setCareTick({ gardenId: 'g', treeId: 'T1', source: 'solution-step', id: 'lime-plan:2:1', label: 'Rải 3 kg vôi', limeReadingId: 'r1' }, true, 'Cây 1');
  const lime = fieldJournal.listNotes('g').find(n => n.solutionAction?.kind === 'lime');
  assert.equal(lime?.solutionAction?.readingId, 'r1');
  const tasks = fieldJournal.listTasks('g');
  const organic = tasks.find(t => /Rà lịch hữu cơ của Cây 1/.test(t.title))!;
  assert.equal(organic.dueAt, lime!.createdAt + 15 * 86_400_000);
  assert.ok(tasks.some(t => /14 ngày/.test(t.title)) && tasks.some(t => /35 ngày/.test(t.title)));
  fieldJournal.completeTask(organic.id);
  setCareTick({ gardenId: 'g', treeId: 'T1', source: 'solution-step', id: 'lime-plan:2:1', label: 'Rải 3 kg vôi', limeReadingId: 'r1' }, false);
  assert.deepEqual(fieldJournal.listTasks('g').map(t => t.id), [organic.id], 'bỏ tick giữ việc đã làm và dọn lịch hẹn chưa làm');
  setCareTick({ gardenId: 'g', treeId: 'T1', source: 'solution-step', id: 'lime-plan:2:1', label: 'Rải 3 kg vôi', limeReadingId: 'r1' }, true, 'Cây 1');
  assert.equal(fieldJournal.listTasks('g').filter(t => /Rà lịch hữu cơ/.test(t.title)).length, 1, 'không tạo nhắc trùng');
});

test('chăm sóc đất giữ lần đã làm và cho tick lại khi số đo mới vẫn lệch', async t => {
  const start = Date.now();
  const clock = t.mock.method(Date, 'now', () => start);
  const { setCareTick, careTicks } = await import('../src/services/careTicks');
  const { fieldJournal } = await import('../src/services/fieldJournalService');
  const work = { gardenId: 'soil', treeId: 'T1', source: 'soil-care' as const, id: 'moisture', label: 'Đất rất khô', status: 'very-low' };
  const first = setCareTick(work, true)!;
  assert.equal(setCareTick(work, true)?.id, first.id);
  clock.mock.mockImplementation(() => start + 1000);
  const next = { ...work, afterReadingAt: start + 500 };
  const second = setCareTick(next, true)!;
  assert.notEqual(second.id, first.id);
  assert.equal(fieldJournal.listNotes('soil').length, 2);
  setCareTick(next, false);
  assert.equal(careTicks('soil', 'T1', 'soil-care').get('moisture')?.id, first.id);
  assert.equal(careTicks('soil', 'T2', 'soil-care').size, 0);
});
