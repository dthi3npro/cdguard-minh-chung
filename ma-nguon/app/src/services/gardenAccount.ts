import type { UserProfile } from '../types';

export const DEMO123_EMAIL = 'demo123@cdguard.app';
const OWNER_EMAIL = 'demo2103@cdguard.app';
const env = (import.meta as ImportMeta & { env?: Record<string, unknown> }).env;
export const ENTRY_ONLY = env?.VITE_CDGUARD_DISTRIBUTION === 'entry';

export const isEntryAccount = (email?: string | null) => email?.trim().toLowerCase() === DEMO123_EMAIL;
export const hasProjectGardens = (email?: string | null) => !ENTRY_ONLY && email?.trim().toLowerCase() === OWNER_EMAIL;
export const canSignIn = (email?: string | null) => !ENTRY_ONLY || isEntryAccount(email);

const prefix = 'cdguard-account:';
let scope = '';
export function selectGardenAccount(profile: UserProfile) {
  // The owner retains the existing on-device records from earlier releases.
  scope = hasProjectGardens(profile.email) ? '' : `${prefix}${encodeURIComponent(profile.id)}:`;
}

export function gardenStorageKeys(): string[] {
  const keys = typeof localStorage.key === 'function'
    ? Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))
    : Object.keys(localStorage);
  return keys.flatMap(key => !key ? [] : scope
    ? key.startsWith(scope) ? [key.slice(scope.length)] : []
    : key.startsWith(prefix) ? [] : [key]);
}

export const gardenStorage = {
  getItem: (key: string) => localStorage.getItem(scope + key),
  setItem: (key: string, value: string) => localStorage.setItem(scope + key, value),
  removeItem: (key: string) => localStorage.removeItem(scope + key),
};

export const projectGardenId = (id: string) => [
  'phi-yen-2026-09-05', 'tuan-tuong-2026-09-06', 'nguyen-khoi-2026-11-20', 'demo-vuon-c', 'cdguard-fpt-experiment',
].includes(id);
