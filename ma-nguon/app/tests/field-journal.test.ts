import assert from 'node:assert/strict';
import { fieldJournal } from '../src/services/fieldJournalService';

const values = new Map<string, string>();
let failWrite = false;
Object.assign(globalThis, {
  localStorage: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { if (failWrite) throw new Error('QuotaExceeded'); values.set(key, value); },
  },
  window: new EventTarget(),
});

let notifications = 0;
const unsubscribe = fieldJournal.subscribe(() => { notifications += 1; });
const first = fieldJournal.addTask({ gardenId: 'garden-a', treeId: 'tree-1', title: '  Đo lại sau mưa  ', source: 'manual' });
const second = fieldJournal.addTask({ gardenId: 'garden-b', treeId: 'tree-1', title: 'Vườn khác', source: 'ai' });
assert.equal(first.title, 'Đo lại sau mưa');
assert.equal(fieldJournal.listTasks('garden-a').length, 1);
assert.equal(fieldJournal.listTasks('garden-b')[0].id, second.id);
fieldJournal.completeTask(first.id);
const doneAt = fieldJournal.listTasks('garden-a')[0].completedAt;
assert.equal(fieldJournal.listTasks('garden-a')[0].status, 'done');
assert.equal(fieldJournal.listTasks('garden-b')[0].status, 'todo');
fieldJournal.completeTask(first.id);
assert.equal(fieldJournal.listTasks('garden-a')[0].completedAt, doneAt);
assert.equal(notifications, 3, 'idempotent completion does not add events');
assert.throws(() => fieldJournal.completeTask('missing'), /Không tìm thấy/);
assert.throws(() => fieldJournal.addTask({ gardenId: 'garden-a', title: ' ', source: 'manual' }), /Hãy nhập/);
assert.throws(() => fieldJournal.addTask({ gardenId: 'garden-a', title: 'Bad date', dueAt: Number.NaN }), /Ngày hẹn/);

const note = fieldJournal.addNote({ gardenId: 'garden-a', treeId: 'tree-1', text: 'Đất còn ẩm', kind: 'note' });
fieldJournal.addNote({ gardenId: 'garden-b', treeId: 'tree-1', text: 'Ghi chú riêng' });
fieldJournal.removeNote(note.id, 'garden-b', 'tree-1');
assert.equal(fieldJournal.listNotes('garden-a').length, 1, 'wrong garden cannot delete note');
fieldJournal.removeNote(note.id, 'garden-a', 'tree-2');
assert.equal(fieldJournal.listNotes('garden-a').length, 1, 'wrong tree cannot delete note');
fieldJournal.removeNote(note.id, 'garden-a', 'tree-1');
assert.equal(fieldJournal.listNotes('garden-a').length, 0);
assert.equal(fieldJournal.listNotes('garden-b').length, 1);
assert.throws(() => fieldJournal.addNote({ gardenId: 'garden-a', text: 'Ảnh', photo: 'https://untrusted.example/photo.png' }), /Ảnh nhật ký/);
assert.throws(() => fieldJournal.addNote({ gardenId: 'garden-a', text: 'Ảnh', photo: 'data:image/jpeg;base64,' + 'a'.repeat(1_200_000) }), /Ảnh nhật ký/);
const report = fieldJournal.addCase({ gardenId: 'garden-a', treeId: 'tree-1', problem: 'Lá vàng', treatment: 'Kiểm tra rễ', outcome: 'Chưa thay đổi', evidenceReference: 'Ảnh ngày 04/10' });
assert.equal(report.status, 'unreviewed');
assert.equal(fieldJournal.listCases('garden-b').length, 0);
const backup = JSON.parse(fieldJournal.exportGarden('garden-a'));
assert.equal(backup.savedOnDevice, true);
assert.ok(backup.tasks.every((item: any) => item.gardenId === 'garden-a'));
assert.equal(backup.notes.length, 0);

const original = values.get('cdguard-field-journal-v1');
failWrite = true;
assert.throws(() => fieldJournal.addNote({ gardenId: 'garden-a', text: 'Không được mất bản cũ' }), /Chưa lưu được/);
assert.equal(values.get('cdguard-field-journal-v1'), original, 'write failure preserves previous journal');
failWrite = false;
values.set('cdguard-field-journal-v1', '{bad-json');
assert.throws(() => fieldJournal.addTask({ gardenId: 'garden-a', title: 'Không ghi đè' }), /Dữ liệu cũ chưa bị ghi đè/);
assert.equal(values.get('cdguard-field-journal-v1'), '{bad-json');
unsubscribe();
console.log('PASS: scoped journal tasks/notes/cases, idempotent completion, invalid inputs, safe deletion, durable writes, and visible corrupt/full-storage failures.');
