import { gardenStorage } from './gardenAccount';
import type { MeasurementMetadata } from '../types';
import type { CareEntryParts } from './careRules';

export interface LeafSoilComparison {
  modelVersion: string; predictedClassId?: string; predictedLabel: string; userConfirmedLabel: string; confidence: number;
  soil: MeasurementMetadata & { readingId: string; measuredAt: number; ph: number; ec: number; moisture: number; temp: number; crs: number };
  reviewStatus: 'unreviewed';
}

/** Minimal on-device leaf model result kept with a photo note; never photo bytes, never a diagnosis. */
export interface LeafAnalysisSummary {
  modelVersion: string; status: string; title: string; classId?: string; confidence: number;
}

/** Device-local journal. A successful write means this browser saved it, not Firebase. */
export interface FieldTask {
  id: string;
  gardenId: string;
  treeId?: string;
  title: string;
  detail?: string;
  dueAt?: number;
  source?: 'manual' | 'ai';
  sourceReadingId?: string;
  recommendationKey?: string;
  status: 'todo' | 'done';
  createdAt: number;
  completedAt?: number;
}
type NewFieldTask = Omit<FieldTask, 'id' | 'status' | 'createdAt' | 'completedAt'>;

export interface FieldNote {
  id: string;
  gardenId: string;
  treeId?: string;
  text: string;
  createdAt: number;
  photo?: string;
  kind?: 'note' | 'photo' | 'case';
  structured?: CareEntryParts;
  leafComparison?: LeafSoilComparison;
  leafAnalysis?: LeafAnalysisSummary;
  solutionAction?: { readingId: string; kind: 'drainage' | 'lime' | 'other' };
  /** Ô tick ở Giải pháp CRS / Chăm sóc: việc nào, của nhóm nào, trạng thái lúc tick. */
  careAction?: { source: 'crs-guard' | 'soil-care' | 'solution-step'; id: string; status?: string };
}

export interface FieldCase {
  id: string;
  gardenId: string;
  treeId: string;
  problem: string;
  treatment: string;
  outcome: string;
  evidenceReference: string;
  beforeReadingId?: string;
  afterReadingId?: string;
  createdAt: number;
  status: 'unreviewed';
}

interface JournalData { version: 1; tasks: FieldTask[]; notes: FieldNote[]; cases: FieldCase[] }
const KEY = 'cdguard-field-journal-v1';
const EVENT = 'cdguard:journal-changed';
const uid = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;

function read(): JournalData {
  try {
    const raw = gardenStorage.getItem(KEY);
    if (!raw) return { version: 1, tasks: [], notes: [], cases: [] };
    const parsed = JSON.parse(raw);
    if (parsed.version !== 1 || !Array.isArray(parsed.tasks) || !Array.isArray(parsed.notes) || !Array.isArray(parsed.cases)) throw new Error('format');
    return parsed;
  } catch {
    throw new Error('Không đọc được nhật ký trên thiết bị. Dữ liệu cũ chưa bị ghi đè. Hãy kiểm tra quyền lưu trữ của trình duyệt.');
  }
}

function write(data: JournalData) {
  try { gardenStorage.setItem(KEY, JSON.stringify(data)); }
  catch { throw new Error('Chưa lưu được nhật ký. Bộ nhớ trình duyệt có thể đã đầy hoặc bị khóa. Hãy tải bản sao và thử ảnh nhỏ hơn.'); }
  window.dispatchEvent(new Event(EVENT));
}

const requireText = (value: string, label: string, max = 4000) => {
  const text = value?.trim();
  if (!text) throw new Error(`Hãy nhập ${label}.`);
  if (text.length > max) throw new Error(`${label} quá dài (tối đa ${max} ký tự).`);
  return text;
};

function createTask(input: NewFieldTask): FieldTask {
  const gardenId = requireText(input.gardenId, 'vườn', 300);
  const title = requireText(input.title, 'tên việc cần làm', 300);
  if (input.dueAt !== undefined && (!Number.isFinite(input.dueAt) || input.dueAt <= 0)) throw new Error('Ngày hẹn chưa hợp lệ.');
  return { ...input, gardenId, title, detail: input.detail?.trim(), id: uid(), status: 'todo', createdAt: Date.now() };
}

export const fieldJournal = {
  listTasks(gardenId: string): FieldTask[] { return read().tasks.filter(item => item.gardenId === gardenId).sort((a, b) => b.createdAt - a.createdAt); },
  listNotes(gardenId: string): FieldNote[] { return read().notes.filter(item => item.gardenId === gardenId).sort((a, b) => b.createdAt - a.createdAt); },
  listCases(gardenId: string): FieldCase[] { return read().cases.filter(item => item.gardenId === gardenId).sort((a, b) => b.createdAt - a.createdAt); },
  addTask(input: NewFieldTask): FieldTask {
    const task = createTask(input);
    const data = read(); data.tasks.unshift(task); write(data); return task;
  },
  completeTask(id: string): FieldTask {
    const data = read();
    const task = data.tasks.find(item => item.id === id);
    if (!task) throw new Error('Không tìm thấy công việc này.');
    if (task.status === 'done') return task;
    task.status = 'done'; task.completedAt = Date.now(); write(data); return task;
  },
  addNote(input: Omit<FieldNote, 'id' | 'createdAt'>, followUps?: (at: number) => NewFieldTask[]): FieldNote {
    const gardenId = requireText(input.gardenId, 'vườn', 300);
    const text = requireText(input.text, 'nội dung ghi chú');
    if (input.photo && (!/^data:image\/(jpeg|png|webp);base64,/.test(input.photo) || input.photo.length > 1_200_000)) {
      throw new Error('Ảnh nhật ký cần là JPEG, PNG hoặc WebP dưới 900 KB. Hãy chọn ảnh nhỏ hơn.');
    }
    const note: FieldNote = { ...input, gardenId, text, id: uid(), createdAt: Date.now() };
    const data = read();
    data.notes.unshift(note);
    for (const task of followUps?.(note.createdAt) ?? []) {
      if (!data.tasks.some(t => t.gardenId === note.gardenId && t.treeId === note.treeId && t.recommendationKey === task.recommendationKey)) {
        data.tasks.unshift(createTask(task));
      }
    }
    write(data);
    return note;
  },
  addCase(input: Omit<FieldCase, 'id' | 'createdAt' | 'status'>): FieldCase {
    const fieldCase: FieldCase = { ...input, gardenId: requireText(input.gardenId, 'vườn', 300), treeId: requireText(input.treeId, 'cây', 300),
      problem: requireText(input.problem, 'vấn đề'), treatment: requireText(input.treatment, 'biện pháp đã làm'),
      outcome: requireText(input.outcome, 'kết quả quan sát'), evidenceReference: requireText(input.evidenceReference, 'căn cứ đối chiếu'),
      id: uid(), createdAt: Date.now(), status: 'unreviewed' };
    const data = read(); data.cases.unshift(fieldCase); write(data); return fieldCase;
  },
  removeNote(id: string, gardenId: string, treeId?: string, pendingTaskKeys: string[] = []) {
    const data = read();
    const index = data.notes.findIndex(item => item.id === id && item.gardenId === gardenId && item.treeId === treeId);
    if (index === -1) return;
    data.notes.splice(index, 1);
    if (pendingTaskKeys.length) data.tasks = data.tasks.filter(task => !(task.gardenId === gardenId && task.treeId === treeId
      && task.status === 'todo' && task.recommendationKey && pendingTaskKeys.includes(task.recommendationKey)));
    write(data);
  },
  exportGarden(gardenId: string) {
    const data = read();
    return JSON.stringify({ version: 1, savedOnDevice: true, exportedAt: new Date().toISOString(), gardenId,
      tasks: data.tasks.filter(item => item.gardenId === gardenId), notes: data.notes.filter(item => item.gardenId === gardenId), cases: data.cases.filter(item => item.gardenId === gardenId) }, null, 2);
  },
  subscribe(listener: () => void): () => void {
    const onStorage = (event: StorageEvent) => { if (event.key === KEY || event.key === null) listener(); };
    window.addEventListener(EVENT, listener); window.addEventListener('storage', onStorage);
    return () => { window.removeEventListener(EVENT, listener); window.removeEventListener('storage', onStorage); };
  },
};
