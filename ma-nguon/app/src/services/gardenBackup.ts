import { gardenStorage, gardenStorageKeys, hasProjectGardens, projectGardenId } from './gardenAccount';
import { localStorageService } from './localStorageService';
import {isFptResearchRecord,FPT_GARDEN_ID} from './fptResearchGarden';
import { validCareProfile, validCareEvent, validGardenAlert, validWaterReading } from '../alerts/adapters';
import { CARE_EVENT_KEY, ALERT_KEY } from './gardenAlertService';
import { WATER_KEY } from './waterReadingService';
import type { Garden } from '../types';
import { CALIBRATION_KEY, LAB_LINK_KEY, validCalibration, validLabLink } from './researchData';
import { isSoilTexture } from '../config/soilParams';
import { readNutrientEstimates } from './nutrientEstimates';
import { FERTILIZER_TYPES, FERTILIZER_UNITS } from '../config/fertilizerParams';
import { validJournalDate, FERTILIZER_EVENT } from './fertilizerJournal';
import {validateTreeExtension,validOptionalTreeNumber} from './treeCareContext';
import {gridLayoutError} from './gardenLayout';
import { PH_INDEX_VERSION } from './phIndex';
import { CD_ANALYSES_KEY, researchOwnerScope } from './cdResearchHistory';
import { moduleChatAccount, parseModuleChatStorageKey } from './moduleChatHistory';

export const GARDEN_BACKUP_LIMIT = 20 * 1024 * 1024;
type Row = Record<string, unknown> & { id: string };
export interface GardenBackup {
  format: 'CDGUARD_GARDEN'; version: 1 | 2; exportedAt: string; garden: Garden;
  trees: Row[]; measurements: Row[]; tasks: Row[]; notes: Row[]; cases: Row[];
  fertilizerLogs: Row[]; diseaseScans: Row[]; configHistory: Row[]; customSpots: Row[]; remediationTasks: Row[];
  calibrationLogs: Row[]; labLinks: Row[]; careEvents?: Row[]; gardenAlerts?: Row[]; waterReadings?: Row[];
  researchAnalyses?: Row[]; moduleChats?: Row[];
}
const collections = ['trees', 'measurements', 'tasks', 'notes', 'cases', 'fertilizerLogs', 'diseaseScans', 'configHistory', 'customSpots', 'remediationTasks', 'calibrationLogs', 'labLinks', 'careEvents', 'gardenAlerts', 'waterReadings'] as const;
const RECOVERY_KEY = 'cdguard-import-recovery-v1';
const text = (v: unknown, max = 4000): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
function object(v: unknown): v is Record<string, unknown> { return !!v && typeof v === 'object' && !Array.isArray(v); }
function rows(value: unknown, label: string, idLimit = 500): Row[] {
  if (!Array.isArray(value) || value.length > 100_000 || value.some(row => !object(row) || !text(row.id, idLimit))) throw new Error(`${label}: danh sách hoặc mã bản ghi không hợp lệ.`);
  return value;
}
function readList(key: string): Row[] {
  const raw = gardenStorage.getItem(key);
  return raw === null ? [] : rows(JSON.parse(raw), key);
}
function readJournal(): { version: 1; tasks: Row[]; notes: Row[]; cases: Row[] } {
  const raw = gardenStorage.getItem('cdguard-field-journal-v1');
  if (!raw) return { version: 1, tasks: [], notes: [], cases: [] };
  const value = JSON.parse(raw);
  if (!object(value) || value.version !== 1) throw new Error('Không đọc được nhật ký hiện có; chưa ghi đè dữ liệu.');
  return { version: 1, tasks: rows(value.tasks, 'Công việc'), notes: rows(value.notes, 'Ghi chú'), cases: rows(value.cases, 'Ca xử lý') };
}
function validatePhoto(value: unknown) {
  if (value !== undefined && (typeof value !== 'string' || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value) || value.length > 1_200_000)) throw new Error('Ảnh nhật ký trong file không hợp lệ hoặc quá lớn.');
}

function validateModuleChat(row: Row, gardenId: string) {
  const scope = typeof row.storageKey === 'string' ? parseModuleChatStorageKey(row.storageKey) : null;
  if (!scope || row.id !== row.storageKey || row.gardenId !== gardenId || scope.gardenId !== gardenId) throw new Error('Hội thoại không thuộc vườn hoặc khóa lưu chưa hợp lệ.');
  const messages = (value: unknown) => {
    const items = rows(value, 'Tin nhắn');
    return new Set(items.map(message => message.id)).size === items.length && items.every(message =>
      (message.sender === 'user' || message.sender === 'assistant') && typeof message.text === 'string' && finite(message.timestamp));
  };
  const payload = rows(row.value, 'Lịch sử hội thoại');
  if (new Set(payload.map(item => item.id)).size !== payload.length) throw new Error('Hội thoại có mã trùng trong cùng phạm vi.');
  if (scope.archived ? !payload.every(session => typeof session.title === 'string' && finite(session.savedAt) && messages(session.messages)) : !messages(payload)) throw new Error('Nội dung hội thoại chưa hợp lệ.');
  return scope;
}

function gardenModuleChats(gardenId: string): Row[] {
  const keys = gardenStorageKeys();
  const account = moduleChatAccount();
  return keys.flatMap(key => {
    const scope = parseModuleChatStorageKey(key);
    if (!scope || scope.account !== account || scope.gardenId !== gardenId) return [];
    const raw = gardenStorage.getItem(key);
    if (raw === null) return [];
    return [{ id: key, gardenId, storageKey: key, value: JSON.parse(raw) }];
  });
}

export function parseGardenBackup(raw: string): GardenBackup {
  if (new Blob([raw]).size > GARDEN_BACKUP_LIMIT) throw new Error('File vượt quá 20 MB. Hãy dùng bản sao nhỏ hơn.');
  let value: unknown;
  try { value = JSON.parse(raw, (key, v) => { if (['__proto__', 'constructor', 'prototype'].includes(key)) throw new Error('File chứa khóa dữ liệu không được hỗ trợ.'); return v; }); }
  catch (error) { if (error instanceof SyntaxError) throw new Error('Không đọc được nội dung file. Hãy chọn đúng bản sao .cdguard.json đã xuất từ CDGuard.'); throw error; }
  if (!object(value) || value.format !== 'CDGUARD_GARDEN' || ![1, 2].includes(value.version as number) || !object(value.garden)) throw new Error('Đây chưa phải gói sao lưu vườn .cdguard.json phiên bản được hỗ trợ.');
  const garden = value.garden;
  const sourceFieldGarden=garden.id==='tuan-tuong-2026-09-06'&&object(garden.fieldDataset)&&garden.fieldDataset.datasetId==='tuan-tuong-field-20260906';
  const researchGarden=garden.id===FPT_GARDEN_ID&&object(garden.researchDataset)&&garden.researchDataset.datasetId==='fpt-cd-experiment-v1';
  if (garden.careProfile !== undefined && !validCareProfile(garden.careProfile)) throw new Error('Thông tin chăm sóc vườn trong file chưa hợp lệ.');
  // Validate without rewriting raw historical garden fields or measurement snapshots.
  if(garden.soilTexture!==undefined&&!isSoilTexture(garden.soilTexture))throw new Error('Mã sa cấu trong file chưa được hỗ trợ; dữ liệu gốc chưa bị thay đổi.');
  if(garden.limingHistory!==undefined&&garden.limingHistory!==null&&!object(garden.limingHistory))throw new Error('Lịch sử vôi trong file chưa hợp lệ.');
  if (!text(garden.id, 300) || !text(garden.name, 500) || !(typeof garden.deviceId==='string' && garden.deviceId.length<=100)
    || !['province', 'district', 'soilType', 'crop', 'waterSource', 'fertilizerType'].every(key => typeof garden[key] === 'string')
    || !['area', 'age', 'ph', 'ec', 'moisture', 'temperature', 'battery', 'lastUpdated'].every(key => finite(garden[key]) || (researchGarden||sourceFieldGarden||garden.hasVerifiedReading===false&&['area','age','ph','ec','moisture','temperature','battery'].includes(key))&&garden[key]===null)) throw new Error('Hồ sơ vườn trong file thiếu thông tin hợp lệ.');
  if ((garden.zones!==undefined || garden.gridRows!==undefined || garden.gridCols!==undefined) && gridLayoutError(garden as Partial<Garden>)) throw new Error('Khung vườn hoặc khu trong file chưa hợp lệ.');
  if (typeof value.exportedAt !== 'string' || !Number.isFinite(Date.parse(value.exportedAt))) throw new Error('File thiếu thời điểm sao lưu hợp lệ.');
  // Optional extension so old backup files remain valid.
  value.calibrationLogs ??= []; value.labLinks ??= []; value.careEvents ??= []; value.gardenAlerts ??= []; value.waterReadings ??= [];
  if (value.researchAnalyses === undefined) value.researchAnalyses = [];
  if (value.moduleChats === undefined) value.moduleChats = [];
  const analyses = rows(value.researchAnalyses, 'Phân tích Cd');
  for (const row of analyses) {
    if (row.gardenId !== garden.id || !text(row.ownerScope, 500) || !text(row.version, 200)
      || !object(row.input) || row.input.gardenId !== garden.id || row.input.treeId !== row.treeId
      || !(row.treeId === null || text(row.treeId, 500)) || !finite(row.calculatedAt)
      || !['phUsed', 'crsRaw', 'crsDisplay', 'cPred'].every(key => row[key] === null || finite(row[key]))) throw new Error('Phân tích Cd thiếu phạm vi, phiên bản hoặc dữ liệu hợp lệ.');
  }
  if (new Set(analyses.map(row => JSON.stringify([row.ownerScope, row.id]))).size !== analyses.length) throw new Error('Phân tích Cd có mã trùng trong cùng tài khoản.');
  const chats = rows(value.moduleChats, 'Hội thoại module', 2500);
  for (const row of chats) validateModuleChat(row, String(garden.id));
  if (new Set(chats.map(row => row.storageKey)).size !== chats.length) throw new Error('Khóa hội thoại bị trùng trong file.');
  for (const key of collections) rows(value[key], key);
  const backup = value as unknown as GardenBackup;
  for (const key of ['calibrationLogs', 'labLinks', 'careEvents', 'gardenAlerts', 'waterReadings'] as const) {
    if (new Set(backup[key].map(row => row.id)).size !== backup[key].length) throw new Error('Hồ sơ nghiên cứu có mã bị trùng.');
  }
  if (new Set(backup.labLinks.map(row => JSON.stringify([row.gardenId, row.measurementId]))).size !== backup.labLinks.length) throw new Error('Một bản ghi đo bị ghép nhiều nhãn khác nhau trong file.');
  for (const key of collections) for (const row of backup[key]) {
    if (key === 'measurements' || key === 'customSpots') readNutrientEstimates(row);
    if (key === 'customSpots' && row.gardenId !== undefined && row.gardenId !== garden.id) throw new Error('Mẫu nhập tay thuộc vườn khác.');
    if (key === 'fertilizerLogs' && row.fertilizerType !== undefined && (
      !FERTILIZER_TYPES.some(option => option.value === row.fertilizerType) || !validJournalDate(String(row.dateStr))
      || !finite(row.amount) || row.amount <= 0 || !FERTILIZER_UNITS.includes(row.unit as never)
      || !text(row.productName, 120) || !text(row.dosage, 300) || !finite(row.createdAt) || !finite(row.updatedAt)
      || row.type !== 'fertilizer' || typeof row.purpose !== 'string' || (row.notes !== undefined && typeof row.notes !== 'string')
    )) throw new Error('Nhật ký bón phân trong file chưa hợp lệ.');
    if (key === 'careEvents' && !validCareEvent(row)) throw new Error('Nhật ký chăm sóc có cấu trúc chưa hợp lệ.');
    if (key === 'gardenAlerts' && (!validGardenAlert(row) || (row.scope as {gardenId:string}).gardenId !== garden.id)) throw new Error('Cảnh báo thuộc vườn khác hoặc chưa hợp lệ.');
    if (key === 'waterReadings' && !validWaterReading(row)) throw new Error('Số đo nước chưa hợp lệ.');
    if(key==='trees' && ['row','col'].some(k=>row[k]!==undefined&&(!Number.isSafeInteger(row[k])||Number(row[k])<1||Number(row[k])>999))) throw new Error('Vị trí cây trong file chưa hợp lệ.');
    if (key === 'trees' && validateTreeExtension(row as unknown as import('../types').TreeLocationInfo)) throw new Error('Thông tin đất/vôi/giai đoạn cây chưa hợp lệ.');
    if (key === 'trees' && row.careStage !== undefined && !validCareProfile({stage:row.careStage})) throw new Error('Giai đoạn cây chưa hợp lệ.');
    if (key === 'calibrationLogs' && !validCalibration(row)) throw new Error('Nhật ký hiệu chuẩn trong file chưa hợp lệ.');
    if (key === 'labLinks' && !validLabLink(row)) throw new Error('Nhãn phòng thí nghiệm trong file chưa hợp lệ.');
    if (!['configHistory', 'customSpots', 'remediationTasks'].includes(key) && row.gardenId !== garden.id) throw new Error('File chứa dữ liệu thuộc vườn khác.');
    const treeId = key === 'measurements' ? row.spotId : row.treeId;
    if (treeId !== undefined && !text(treeId, 500)) throw new Error(`${key}: mã cây chưa hợp lệ.`);
    if (row.corner !== undefined && ![1, 2, 3, 4].includes(row.corner as number)) throw new Error('Góc đo trong file không hợp lệ.');
    if (row.siteContext !== undefined && !['A_NEAR_DITCH', 'B_MID_BED', 'C_LOW_SPOT', 'D_HIGH_MOUND'].includes(row.siteContext as string)) throw new Error('Bối cảnh đo không hợp lệ.');
    if (row.qualityFlags !== undefined && (!Array.isArray(row.qualityFlags) || row.qualityFlags.some(flag => !['BOUNDARY_PH_HIGH', 'BOUNDARY_PH_LOW', 'SUSPECT_DRY_OR_ZERO_EC', 'QUANTIZED_EC_59_118'].includes(flag)))) throw new Error('Cờ chất lượng trong file không hợp lệ.');
    if (key === 'trees' && (!text(row.name, 300) || typeof row.variety !== 'string' || !(finite(row.spotNumber) && row.spotNumber>0) || !['treeAge', 'height', 'canopyWidth'].every(field => validOptionalTreeNumber(row[field])))) throw new Error('Hồ sơ cây thiếu tên hoặc kích thước hợp lệ.');
    if (key === 'measurements' && !isFptResearchRecord(row) && (!['timestamp', 'ph', 'ec', 'moisture', 'temperature'].every(field => finite(row[field])) || Number(row.timestamp) <= 0 || !text(row.spotId)
      || !(finite(row.crs) || row.crs == null && row.indexVersion === PH_INDEX_VERSION && object(row.phIndex)
        && row.phIndex.version === PH_INDEX_VERSION && row.phIndex.status === 'awaiting_formula'
        && row.phIndex.score == null && row.phIndex.source == null && row.phIndex.ph === row.ph))) throw new Error('Bản ghi đo thiếu thông số hoặc giờ đo gốc.');
    for (const field of ['name', 'variety', 'notes', 'detail', 'landmarkLocation', 'summary', 'targetName', 'description']) if (row[field] !== undefined && typeof row[field] !== 'string') throw new Error('Trường nội dung trong file chưa đúng định dạng.');
    if (key === 'measurements' && (!text(row.locationName, 500) || !text(row.dayStr, 80) || !text(row.timeStr, 80) || !['Sáng', 'Trưa', 'Chiều', 'Khác'].includes(row.sessionName as string))) throw new Error('Bản ghi đo thiếu tên cây hoặc nhãn ngày giờ.');
    if (key === 'notes' && row.structured !== undefined && (!object(row.structured) || !['problem', 'treatment', 'outcome'].every(field => typeof (row.structured as Record<string, unknown>)[field] === 'string'))) throw new Error('Các mục ghi chú đã tách chưa hợp lệ.');
    if (key === 'notes') { if (!text(row.text)) throw new Error('Ghi chú trong file bị trống.'); validatePhoto(row.photo); }
    if (['tasks', 'notes', 'cases'].includes(key) && (!finite(row.createdAt) || row.createdAt <= 0)) throw new Error('Nhật ký thiếu thời gian ghi nhận.');
    if (key === 'tasks' && (!text(row.title, 300) || !['todo', 'done'].includes(row.status as string))) throw new Error('Việc cần làm trong file chưa hợp lệ.');
    if (key === 'cases' && (!['problem', 'treatment', 'outcome', 'evidenceReference'].every(field => text(row[field])) || row.status !== 'unreviewed')) throw new Error('Ca xử lý thiếu nội dung đối chiếu.');
  }
  return backup;
}

export function createGardenBackup(garden: Garden): GardenBackup {
  const journal = readJournal();
  const trees = readList('room_tree_locations').filter(row => row.gardenId === garden.id);
  const ids = new Set(trees.map(row => row.id));
  const scoped = (key: string) => readList(key).filter(row => row.gardenId === garden.id);
  const backup = { format: 'CDGUARD_GARDEN', version: 2, exportedAt: new Date().toISOString(), garden, trees,
    measurements: scoped('room_measurements'), tasks: journal.tasks.filter(row => row.gardenId === garden.id),
    notes: journal.notes.filter(row => row.gardenId === garden.id), cases: journal.cases.filter(row => row.gardenId === garden.id),
    fertilizerLogs: scoped('room_fertilizer_logs'), diseaseScans: scoped('room_disease_scans'),
    configHistory: readList('room_config_history').filter(row => row.targetId === garden.id || ids.has(String(row.targetId))),
    customSpots: readList(`cdguard_custom_spot_measurements_${garden.id}`), remediationTasks: gardenStorage.getItem(`cdguard_remediation_tasks_${garden.id}`) !== null ? readList(`cdguard_remediation_tasks_${garden.id}`) : readList('cdguard_remediation_tasks'),
    calibrationLogs: scoped(CALIBRATION_KEY), labLinks: scoped(LAB_LINK_KEY),
    careEvents: scoped(CARE_EVENT_KEY), waterReadings: scoped(WATER_KEY),
    gardenAlerts: readList(ALERT_KEY).filter(row => object(row.scope) && row.scope.gardenId === garden.id).map(row => ({...row, gardenId:garden.id})),
    researchAnalyses: scoped(CD_ANALYSES_KEY).filter(row => row.ownerScope === researchOwnerScope()),
    moduleChats: gardenModuleChats(garden.id),
  };
  return parseGardenBackup(JSON.stringify(backup));
}
export function downloadGardenBackup(garden: Garden) {
  const backup = createGardenBackup(garden);
  const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a'); link.href = url;
  link.download = `${garden.name.replace(/[^\p{L}\p{N}_-]+/gu, '-').slice(0, 70)}-${new Date().toISOString().slice(0, 10)}.cdguard.json`;
  link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Replay the write-ahead backup after an interrupted import, before normal app storage is read. */
export function recoverGardenImport() {
  const raw = gardenStorage.getItem(RECOVERY_KEY);
  if (!raw) return;
  const previous: unknown = JSON.parse(raw);
  if (!object(previous)) throw new Error('Không đọc được bản phục hồi sau lần nhập bị gián đoạn.');
  const entries = Object.entries(previous);
  for (const [key, value] of entries) {
    if ((!/^(cdguard_gardens|room_tree_locations|room_measurements|room_fertilizer_logs|room_disease_scans|room_config_history|cdguard-field-journal-v1|cdguard-research-calibrations-v1|cdguard-research-lab-links-v1|cdguard-research-analyses-v1|cdguard-care-events-v1|cdguard-garden-alerts-v1|cdguard-water-readings-v1|cdguard_custom_spot_measurements_.+|cdguard_remediation_tasks_.+)$/.test(key) && !parseModuleChatStorageKey(key)) || !(value === null || typeof value === 'string')) throw new Error('Bản phục hồi chứa khóa không hợp lệ.');
  }
  // Free partial writes first; otherwise restoring a larger old value could hit quota.
  for (const [key] of entries) gardenStorage.removeItem(key);
  for (const [key, value] of entries) if (typeof value === 'string') gardenStorage.setItem(key, value);
  gardenStorage.removeItem(RECOVERY_KEY);
}
export function importGardenBackup(backup: GardenBackup) {
  recoverGardenImport();
  // Revalidate at commit and re-read current lists, so a preview never overwrites newer edits.
  backup = parseGardenBackup(JSON.stringify(backup));
  const account = localStorageService.getUserProfile();
  if (account && projectGardenId(backup.garden.id) && !hasProjectGardens(account.email)) {
    throw new Error('Bản sao này thuộc kho vườn dự án. Hãy đăng nhập tài khoản chủ vườn để nhập.');
  }
  let added = 0, duplicates = 0, conflicts = 0;
  const merge = (existing: Row[], incoming: Row[], scoped = false, identity = (row: Row) => row.id): Row[] => {
    const next = [...existing]; const ids = new Map(existing.map(row => [identity(row), row]));
    for (const row of incoming) {
      const prior = ids.get(identity(row));
      if (prior) {
        if (scoped && prior.gardenId !== row.gardenId) throw new Error('Mã cây hoặc bản ghi bị trùng với một vườn khác. Chưa nhập dữ liệu.');
        duplicates++;
        if (JSON.stringify(prior) !== JSON.stringify(row)) conflicts++;
      } else { ids.set(identity(row), row); next.push(row); added++; }
    }
    return next;
  };
  const journal = readJournal();
  const importedMeasurements = backup.measurements.map(row => ({ ...row, importedFromBackup: true, syncedToCloud: false }));
  // Two devices can label the same reading with different local IDs. Keep the existing label.
  const existingLabs = readList(LAB_LINK_KEY);
  const newLabs = backup.labLinks.filter(row => {
    const prior = existingLabs.find(old => old.gardenId === row.gardenId && old.measurementId === row.measurementId && old.id !== row.id);
    if (prior) { duplicates++; conflicts++; return false; }
    return true;
  });
  const writes: Record<string, string> = {
    [CARE_EVENT_KEY]: JSON.stringify(merge(readList(CARE_EVENT_KEY), backup.careEvents || [], true)),
    [WATER_KEY]: JSON.stringify(merge(readList(WATER_KEY), backup.waterReadings || [], true)),
    [ALERT_KEY]: JSON.stringify(merge(readList(ALERT_KEY).map(row=>({...row,gardenId:object(row.scope)?row.scope.gardenId:undefined})), backup.gardenAlerts || [], true)),
    cdguard_gardens: JSON.stringify(merge(readList('cdguard_gardens'), [{ ...backup.garden, online: false, hasVerifiedReading: false }])),
    room_tree_locations: JSON.stringify(merge(readList('room_tree_locations'), backup.trees, true)),
    room_measurements: JSON.stringify(merge(readList('room_measurements'), importedMeasurements, true)),
    'cdguard-field-journal-v1': JSON.stringify({ version: 1, tasks: merge(journal.tasks, backup.tasks, true), notes: merge(journal.notes, backup.notes, true), cases: merge(journal.cases, backup.cases, true) }),
    room_fertilizer_logs: JSON.stringify(merge(readList('room_fertilizer_logs'), backup.fertilizerLogs, true)),
    room_disease_scans: JSON.stringify(merge(readList('room_disease_scans'), backup.diseaseScans, true)),
    room_config_history: JSON.stringify(merge(readList('room_config_history'), backup.configHistory)),
    [CALIBRATION_KEY]: JSON.stringify(merge(readList(CALIBRATION_KEY), backup.calibrationLogs, true)),
    [LAB_LINK_KEY]: JSON.stringify(merge(existingLabs, newLabs, true)),
    [`cdguard_custom_spot_measurements_${backup.garden.id}`]: JSON.stringify(merge(readList(`cdguard_custom_spot_measurements_${backup.garden.id}`), backup.customSpots)),
    [`cdguard_remediation_tasks_${backup.garden.id}`]: JSON.stringify(merge(readList(`cdguard_remediation_tasks_${backup.garden.id}`), backup.remediationTasks)),
  };
  if (backup.researchAnalyses?.length) writes[CD_ANALYSES_KEY] = JSON.stringify(merge(readList(CD_ANALYSES_KEY), backup.researchAnalyses, true, row => JSON.stringify([row.ownerScope, row.id])));
  for (const row of backup.moduleChats || []) {
    const scope = validateModuleChat(row, backup.garden.id);
    const key = String(row.storageKey), raw = gardenStorage.getItem(key);
    const existing = raw === null ? [] : rows(JSON.parse(raw), 'Hội thoại hiện có');
    if (raw !== null) validateModuleChat({ ...row, value: existing }, backup.garden.id);
    const merged = merge(existing, row.value as Row[]);
    if (existing.length) merged.sort((a, b) => scope.archived ? Number(b.savedAt) - Number(a.savedAt) : Number(a.timestamp) - Number(b.timestamp));
    writes[key] = JSON.stringify(merged);
  }
  const previous = Object.fromEntries(Object.keys(writes).map(key => [key, gardenStorage.getItem(key)]));
  // If there is no room even for recovery, abort before changing any collection.
  gardenStorage.setItem(RECOVERY_KEY, JSON.stringify(previous));
  try {
    for (const [key, value] of Object.entries(writes)) gardenStorage.setItem(key, value);
    gardenStorage.removeItem(RECOVERY_KEY);
  } catch {
    recoverGardenImport();
    throw new Error('Bộ nhớ không đủ hoặc bị khóa. Đã khôi phục dữ liệu trước khi nhập; hãy giải phóng bộ nhớ rồi thử lại.');
  }
  ['cdguard:gardens-changed', 'cdguard:trees-changed', 'cdguard:journal-changed', FERTILIZER_EVENT, 'cdguard:backup-restored'].forEach(name => window.dispatchEvent(new Event(name)));
  return { added, duplicates, conflicts };
}
