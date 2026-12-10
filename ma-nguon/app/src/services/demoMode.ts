export type AppProfile = 'demo' | 'hardware';
/** Missing, invalid or conflicting settings fail closed to hardware. */
export function resolveAppProfile(env: Record<string, unknown> = {}): { profile: AppProfile; warning: string | null } {
  const profile = typeof env.VITE_APP_PROFILE === 'string' ? env.VITE_APP_PROFILE.trim().toLowerCase() : '';
  const legacy = typeof env.VITE_DEMO_MODE === 'string' ? env.VITE_DEMO_MODE.trim().toLowerCase() : '';
  if (profile && profile !== 'demo' && profile !== 'hardware' || legacy && legacy !== 'true' && legacy !== 'false') return { profile: 'hardware', warning: 'Cấu hình chế độ chưa hợp lệ; đang dùng chế độ thiết bị thật.' };
  if (profile && legacy && (profile === 'demo') !== (legacy === 'true')) return { profile: 'hardware', warning: 'Hai cấu hình chế độ mâu thuẫn; đang dùng chế độ thiết bị thật.' };
  return { profile: profile === 'demo' || !profile && legacy === 'true' ? 'demo' : 'hardware', warning: null };
}
const viteEnv = (import.meta as ImportMeta & { env?: Record<string, unknown> }).env;
const resolved = resolveAppProfile(viteEnv ?? (typeof process !== 'undefined' ? process.env : {}));
export const APP_PROFILE = resolved.profile;
export const APP_PROFILE_WARNING = resolved.warning;
export const IS_DEMO_MODE = APP_PROFILE === 'demo';
