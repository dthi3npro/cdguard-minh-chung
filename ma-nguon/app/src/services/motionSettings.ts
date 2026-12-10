import { useSyncExternalStore } from 'react';

export type MotionPreference = 'auto' | 'light' | 'balanced' | 'full';
export type MotionLevel = 'light' | 'balanced' | 'full';
type DeviceHints = { memory?: number; cores?: number; saveData?: boolean };
type MotionState = { preference: MotionPreference; level: MotionLevel; reduced: boolean };
const KEY = 'cdguard-motion';
const listeners = new Set<() => void>();
let state: MotionState = { preference: 'auto', level: 'balanced', reduced: false };
let initialized = false;
let slowWindows = 0;
let measuredLevel: MotionLevel | undefined;

// Missing browser hints are common (including on iPhones). Choose a modest default.
export function chooseMotionLevel(hints: DeviceHints): MotionLevel {
  if (hints.saveData || (hints.memory !== undefined && hints.memory <= 2)
    || (hints.cores !== undefined && hints.cores <= 4)) return 'light';
  if ((hints.memory !== undefined && hints.memory >= 4 && (hints.cores || 0) >= 8)
    || (hints.memory || 0) >= 8) return 'full';
  return 'balanced';
}

function refresh() {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const level = reduced ? 'light' : state.preference === 'auto'
    ? measuredLevel || chooseMotionLevel({ memory: nav.deviceMemory, cores: nav.hardwareConcurrency, saveData: nav.connection?.saveData })
    : state.preference;
  const changed = state.level !== level || state.reduced !== reduced;
  state = { ...state, level, reduced };
  document.documentElement.dataset.motion = level;
  document.documentElement.dataset.reducedMotion = String(reduced);
  if (changed) listeners.forEach(listener => listener());
}

export function setMotionPreference(preference: MotionPreference) {
  if(!['auto','light','balanced','full'].includes(preference))return;
  state = { ...state, preference };
  try { localStorage.setItem(KEY, preference); } catch { /* This session still works. */ }
  refresh();
  listeners.forEach(listener => listener());
}

export function initializeMotionSettings() {
  if (initialized) return;
  initialized = true;
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'light' || saved === 'balanced' || saved === 'full') state = { ...state, preference: saved };
  } catch { /* Automatic mode does not require storage. */ }
  refresh();
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (media.addEventListener) media.addEventListener('change', refresh);
  else media.addListener(refresh);
  const connection = (navigator as Navigator & { connection?: EventTarget }).connection;
  connection?.addEventListener('change', refresh);
  window.addEventListener('storage', event => {
    if (event.key !== KEY && event.key !== null) return;
    const preference = event.newValue === 'light' || event.newValue === 'balanced' || event.newValue === 'full' ? event.newValue : 'auto';
    state = { ...state, preference };
    refresh(); listeners.forEach(listener => listener());
  });

  // Sample briefly after an interaction, at most once per 30 seconds.
  // No continuous benchmark, and never count background-tab pauses as a slow device.
  let frame = 0, lastSample = -Infinity;
  const stop = () => { cancelAnimationFrame(frame); frame = 0; };
  window.addEventListener('pointerup', () => {
    if (frame || document.hidden || state.preference !== 'auto' || state.level === 'light'
      || performance.now() - lastSample < 30000) return;
    lastSample = performance.now();
    let previous = 0, count = 0, slow = 0;
    const sample = (now: number) => {
      if (document.hidden || state.preference !== 'auto') { stop(); return; }
      if (previous) {
        const elapsed = now - previous;
        if (elapsed < 200) { count++; if (elapsed > 32) slow++; }
      }
      previous = now;
      if (count < 60 && now - lastSample < 5000) { frame = requestAnimationFrame(sample); return; }
      frame = 0;
      slowWindows = count >= 30 && slow / count > 0.3 ? slowWindows + 1 : 0;
      if (slowWindows >= 2) { measuredLevel = 'light'; refresh(); }
    };
    frame = requestAnimationFrame(sample);
  }, { passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
}

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export function useMotionSettings() {
  return useSyncExternalStore(subscribe, () => state, () => state);
}

export function managementMotion(level:MotionLevel,reduced=false){
 return reduced?{duration:0,zoom:false}:level==='light'?{duration:100,zoom:false}:level==='balanced'?{duration:280,zoom:true}:{duration:440,zoom:true};
}
