export const TUTORIAL_VERSION = 'cdguard-tutorial-v3';
export function tutorialKey(accountId?: string, guest = false) { return `${TUTORIAL_VERSION}:${!accountId || guest ? 'guest-device' : encodeURIComponent(accountId)}`; }
export function tutorialSeen(accountId?: string, guest = false) { try { return localStorage.getItem(tutorialKey(accountId, guest)) === 'done'; } catch { return false; } }
export function completeTutorial(accountId?: string, guest = false) { try { localStorage.setItem(tutorialKey(accountId, guest), 'done'); } catch { /* Completion remains valid in the active session. */ } }
