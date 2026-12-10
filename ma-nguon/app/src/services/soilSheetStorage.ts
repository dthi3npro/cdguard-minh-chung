import { gardenStorage } from './gardenAccount';

/** Phiếu nhu cầu vôi dự kiến, lưu riêng với lịch sử vôi dùng trong CRS. */
export interface SoilLimeSheet {
  bufferMgKgPh: number; initialPh: number; targetPh: number; depthCm: number; densityTPerM3: number;
  envPercent: number; innerM: number; outerM: number; product?: string; savedAt: number; treeId?: string;
}
const key = (gardenId: string, treeId: string) => `cdguard_soil_lime_sheet_v1:${encodeURIComponent(gardenId)}:${encodeURIComponent(treeId)}`;
export const SOIL_SHEET_EVENT = 'cdguard:soil-sheet-changed';
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export function readSoilSheet(gardenId: string, treeId: string): SoilLimeSheet | null {
  try {
    const raw = JSON.parse(gardenStorage.getItem(key(gardenId, treeId)) || 'null');
    if (!raw || raw.treeId !== treeId || ![raw.bufferMgKgPh, raw.initialPh, raw.targetPh, raw.depthCm, raw.densityTPerM3, raw.envPercent, raw.innerM, raw.outerM].every(finite)) return null;
    return raw as SoilLimeSheet;
  } catch { return null; }
}
export function saveSoilSheet(gardenId: string, treeId: string, sheet: Omit<SoilLimeSheet, 'savedAt' | 'treeId'>) {
  const value: SoilLimeSheet = { ...sheet, treeId, savedAt: Date.now() };
  gardenStorage.setItem(key(gardenId, treeId), JSON.stringify(value));
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(SOIL_SHEET_EVENT));
  return value;
}
