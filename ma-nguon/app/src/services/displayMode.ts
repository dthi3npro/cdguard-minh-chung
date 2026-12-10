import { useSyncExternalStore } from 'react';
export type DisplayMode = 'farmer' | 'research';
const KEY = 'cdguard-display-mode';
let sessionMode: DisplayMode | undefined;
function snapshot(): DisplayMode { try { return sessionMode ?? (localStorage.getItem(KEY) === 'research' ? 'research' : 'farmer'); } catch { return sessionMode ?? 'farmer'; } }
function subscribe(listener: () => void) {
  const storage = (e: StorageEvent) => { if (e.key === KEY || e.key === null) { sessionMode = undefined; listener(); } };
  window.addEventListener('cdguard:display-mode', listener); window.addEventListener('storage', storage);
  return () => { window.removeEventListener('cdguard:display-mode', listener); window.removeEventListener('storage', storage); };
}
export function setDisplayMode(mode: DisplayMode) {
  if (mode !== 'farmer' && mode !== 'research') return;
  sessionMode = mode;
  try { localStorage.setItem(KEY, mode); } catch { /* Session preference still works. */ }
  window.dispatchEvent(new Event('cdguard:display-mode'));
}
export const useDisplayMode = () => useSyncExternalStore(subscribe, snapshot, () => 'farmer' as const);
export function displayText(text: string, mode: DisplayMode) {
  return mode === 'research' ? text : text.replace(/Firebase/g, 'hệ thống').replace(/\besp32-01\b/gi, 'CDGuard').replace(/\b(?:rule-2)\b/g, 'hiện tại');
}
export function describePh(ph: number) {
  if (!Number.isFinite(ph)) return 'Chưa có số đo';
  return ph >= 8.5 || ph <= 3.2 ? 'Số đo chạm biên, cần đo lại' : ph < 5.5 ? 'Đất chua, cần chú ý' : ph > 7 ? 'Đất nghiêng về kiềm' : 'Đối chiếu thêm với loại cây';
}
export function describeEc(ec: number) {
  return ec <= 0 ? 'Cần kiểm tra tiếp xúc đầu đo' : ec > 2.5 ? 'Cao hơn mốc theo dõi của app' : 'Chưa chạm mốc EC cao của app';
}
