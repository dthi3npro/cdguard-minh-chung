import { canSignIn, ENTRY_ONLY } from './gardenAccount';
import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signInWithEmailAndPassword, signOut, signInAnonymously, User as FirebaseUser } from 'firebase/auth';
import { SensorReading, MeasurementMetadata } from '../types';
import { evaluateReadingQuality, normalizeMeasurementMetadata } from '../utils/crsCalculator';
import { readNutrientEstimates, readSensorNutrients, type NutrientEstimates } from './nutrientEstimates';
import { isReadingFresh } from './deviceStatus';
import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';

const usesNativeFirebase = () => !ENTRY_ONLY && Capacitor.isNativePlatform();

const metaEnv = (import.meta as any).env || {};

const DEFAULT_FIREBASE_CONFIG = {
  apiKey: metaEnv.VITE_FIREBASE_API_KEY || 'AIzaSyAWsQ3F4Bdyt_ZCZjGQncn51RmFKownsRI',
  authDomain: metaEnv.VITE_FIREBASE_AUTH_DOMAIN || 'cdguard-7700a.firebaseapp.com',
  databaseURL: metaEnv.VITE_FIREBASE_DATABASE_URL || 'https://cdguard-7700a-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: metaEnv.VITE_FIREBASE_PROJECT_ID || 'cdguard-7700a',
  storageBucket: metaEnv.VITE_FIREBASE_STORAGE_BUCKET || 'cdguard-7700a.firebasestorage.app',
  messagingSenderId: metaEnv.VITE_FIREBASE_MESSAGING_SENDER_ID || '8685676405',
  appId: metaEnv.VITE_FIREBASE_APP_ID || '1:8685676405:web:ab1ea856dfbe28b241153c'
};

export const measurementDatabaseUrl = DEFAULT_FIREBASE_CONFIG.databaseURL;

/** Create the owner profile required by the database rules before writing child records. */
export async function ensureFirebaseUserProfile(uid: string): Promise<void> {
  const url = `${measurementDatabaseUrl.replace(/\/$/, '')}/users/${encodeURIComponent(uid)}.json`;
  const existing = await fetch(await authenticatedDatabaseUrl(url), { cache: 'no-store' });
  if (!existing.ok) throw new Error(`Không đọc được hồ sơ Firebase (HTTP ${existing.status}).`);
  if (await existing.json() !== null) return;
  const saved = await fetch(await authenticatedDatabaseUrl(url), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Chủ vườn', role: 'farmer', createdAt: Date.now() }),
  });
  if (!saved.ok) throw new Error(`Không tạo được hồ sơ Firebase (HTTP ${saved.status}).`);
}

let guestLogin: Promise<string> | null = null;
export function ensureFirebaseIdentity(): Promise<string> {
  if (guestLogin) return guestLogin;
  guestLogin = (async () => {
    if (usesNativeFirebase()) {
      if (!Capacitor.isPluginAvailable('FirebaseAuthentication')) throw new Error('Bản cài thiếu Firebase Authentication.');
      const current = await FirebaseAuthentication.getCurrentUser();
      const user = current.user || (await FirebaseAuthentication.signInAnonymously()).user;
      if (!user) throw new Error('Không tạo được phiên khách Firebase.');
      return user.uid;
    }
    const app = getFirebaseApp();
    if (!app || !DEFAULT_FIREBASE_CONFIG.apiKey) throw new Error('Thiếu cấu hình Firebase cho bản web.');
    const auth = getAuth(app);
    await auth.authStateReady();
    return (auth.currentUser || (await signInAnonymously(auth)).user).uid;
  })().finally(() => { guestLogin = null; });
  return guestLogin;
}

export function cloudErrorMessage(error: unknown): string {
  const message = String((error as any)?.message || error);
  if (/Thiếu cấu hình Firebase|invalid-api-key|api-key-not-valid/i.test(message)) {
    return 'Bản web chưa có cấu hình Firebase hợp lệ. Chủ dự án cần thêm cấu hình ứng dụng Web từ Firebase Console.';
  }
  if (/configuration.not.found|operation.not.allowed|admin.restricted.operation/i.test(message)) {
    return 'Firebase chưa cho phép đăng nhập khách. Cần bật Authentication → Anonymous trong dự án CDGuard.';
  }
  return 'Chưa đồng bộ Firebase. Dữ liệu vẫn ở trên máy; kiểm tra mạng và quyền truy cập Firebase.';
}

export async function authenticatedDatabaseUrl(url: string): Promise<string> {
  let token: string | undefined;
  try {
    if (usesNativeFirebase() && Capacitor.isPluginAvailable('FirebaseAuthentication')) {
      const current = await FirebaseAuthentication.getCurrentUser();
      if (current.user) token = (await FirebaseAuthentication.getIdToken()).token;
    } else if (DEFAULT_FIREBASE_CONFIG.apiKey) {
      const app = getFirebaseApp();
      if (app) token = await getAuth(app).currentUser?.getIdToken();
    }
  } catch { /* Report a clear authentication error below. */ }
  if (!token) throw new Error('AUTH_REQUIRED: Hãy đăng nhập Firebase trước khi đồng bộ dữ liệu.');
  return `${url}${url.includes('?') ? '&' : '?'}auth=${encodeURIComponent(token)}`;
}

/** Only the sensor /data branch may be public. Protected profiles and writes always require auth. */
async function fetchSensorData(url: string, options: RequestInit): Promise<Response> {
  const response = await fetch(url, options);
  if (response.status !== 401 && response.status !== 403) return response;
  return fetch(await authenticatedDatabaseUrl(url), options);
}

async function createAuthenticatedEventSource(
  url: string,
  onRecord: (record: unknown) => void,
): Promise<EventSource> {
  const source = new EventSource(await authenticatedDatabaseUrl(url));
  const handleEvent = (event: MessageEvent) => {
    try {
      const parsed = JSON.parse(event.data);
      if (parsed?.data) onRecord(parsed.data);
    } catch {
      // A malformed stream event is ignored; polling remains the fallback.
    }
  };
  source.addEventListener('put', handleEvent);
  source.addEventListener('patch', handleEvent);
  return source;
}

let firebaseApp: FirebaseApp | null = null;

export function getFirebaseApp(): FirebaseApp | null {
  try {
    if (!getApps().length) {
      if (DEFAULT_FIREBASE_CONFIG.apiKey || DEFAULT_FIREBASE_CONFIG.projectId) {
        firebaseApp = initializeApp(DEFAULT_FIREBASE_CONFIG);
      }
    } else {
      firebaseApp = getApps()[0];
    }
  } catch (e) {
    console.warn('Firebase initialization skipped or failed:', e);
  }
  return firebaseApp;
}

type GoogleUser = Pick<FirebaseUser, 'uid' | 'email' | 'displayName' | 'photoURL'>;

const ACCOUNT_EMAIL_DOMAIN = 'cdguard.app';

export function usernameToFirebaseEmail(usernameOrEmail: string): string {
  const clean = usernameOrEmail.trim().toLowerCase();
  if (!clean) throw new Error('Hãy nhập tên đăng nhập.');
  if (clean.includes('@')) return clean;
  if (!/^[a-z0-9._-]{3,64}$/.test(clean)) {
    throw new Error('Tên đăng nhập gồm 3–64 ký tự chữ, số hoặc dấu . _ -.');
  }
  return `${clean}@${ACCOUNT_EMAIL_DOMAIN}`;
}

function accountDisplayName(user: Pick<GoogleUser, 'displayName' | 'email'>, fallback?: string): string {
  const explicit = user.displayName?.trim();
  if (explicit) return explicit;
  const emailPrefix = user.email?.split('@')[0]?.trim();
  return fallback?.trim() || emailPrefix || 'Chủ vườn';
}

export async function getCurrentGoogleUser(): Promise<GoogleUser | null> {
  const supported = (providerId?: string) => providerId === 'google.com' || providerId === 'password';
  if (usesNativeFirebase()) {
    if (!Capacitor.isPluginAvailable('FirebaseAuthentication')) return null;
    const { user } = await FirebaseAuthentication.getCurrentUser();
    if (!user?.providerData.some(p => supported(p.providerId))) return null;
    return { ...user, displayName: accountDisplayName({ displayName: user.displayName, email: user.email }), photoURL: user.photoUrl };
  }
  if (!DEFAULT_FIREBASE_CONFIG.apiKey) return null;
  const app = getFirebaseApp();
  if (!app) return null;
  const auth = getAuth(app);
  await auth.authStateReady();
  const current = auth.currentUser;
  if (!current || !current.providerData.some(p => supported(p.providerId))) return null;
  return { uid: current.uid, email: current.email, displayName: accountDisplayName(current), photoURL: current.photoURL };
}

export async function loginWithPassword(usernameOrEmail: string, password: string): Promise<GoogleUser> {
  const rawName = usernameOrEmail.trim();
  const email = usernameToFirebaseEmail(rawName);
  if (!canSignIn(email)) throw new Error('Bản này chỉ nhận tài khoản demo123.');
  if (!password || password.length < 6) {
    throw new Error('Mật khẩu cần tối thiểu 6 ký tự.');
  }
  const mapAuthError = (err: unknown): Error => {
    const code = String((err as { code?: string })?.code || '');
    const msg = String((err as { message?: string })?.message || err);
    if (/operation-not-allowed/i.test(code + msg)) {
      return new Error('Chưa bật đăng nhập Email/Mật khẩu trong Firebase Console (Authentication → Sign-in method).');
    }
    if (/invalid-credential|user-not-found|wrong-password|invalid-email/i.test(code + msg)) {
      return new Error('Tên đăng nhập hoặc mật khẩu chưa đúng. Vui lòng kiểm tra lại.');
    }
    if (/too-many-requests/i.test(code + msg)) {
      return new Error('Thử đăng nhập sai quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.');
    }
    if (/network-request-failed/i.test(code + msg)) {
      return new Error('Chưa có mạng để kiểm tra tài khoản. Kiểm tra Wi-Fi/4G hoặc dùng chế độ khách.');
    }
    return new Error(msg || 'Không đăng nhập được bằng tài khoản này.');
  };
  try {
    let signed: GoogleUser | null = null;
    if (usesNativeFirebase()) {
      if (!Capacitor.isPluginAvailable('FirebaseAuthentication')) throw new Error('Thiếu cấu hình xác thực Firebase trên máy.');
      const result = await FirebaseAuthentication.signInWithEmailAndPassword({ email, password });
      if (!result.user) throw new Error('Không nhận được thông tin tài khoản.');
      signed = { ...result.user, displayName: accountDisplayName({ displayName: result.user.displayName, email: result.user.email }, rawName), photoURL: result.user.photoUrl };
    } else {
      const app = getFirebaseApp();
      if (!app || !DEFAULT_FIREBASE_CONFIG.apiKey) throw new Error('Thiếu cấu hình Firebase Authentication.');
      const auth = getAuth(app);
      const result = await signInWithEmailAndPassword(auth, email, password);
      signed = { uid: result.user.uid, email: result.user.email, displayName: accountDisplayName(result.user, rawName), photoURL: result.user.photoURL };
    }
    if (!canSignIn(signed.email)) { await logoutFirebase(); throw new Error('Bản này chỉ nhận tài khoản demo123.'); }
    await ensureFirebaseUserProfile(signed.uid).catch(() => undefined);
    return signed;
  } catch (err) {
    throw mapAuthError(err);
  }
}

export async function loginWithGoogle(): Promise<GoogleUser | null> {
  if (usesNativeFirebase()) {
    if (!Capacitor.isPluginAvailable('FirebaseAuthentication')) throw new Error('Thiếu google-services.json cho com.cdguard.app. Chưa thể đăng nhập Google thật.');
    const result = await FirebaseAuthentication.signInWithGoogle();
    if (!result.user) throw new Error('Google chưa xác thực tài khoản.');
    return { ...result.user, photoURL: result.user.photoUrl };
  }
  const app = getFirebaseApp();
  if (!app || !DEFAULT_FIREBASE_CONFIG.apiKey) {
    throw new Error('Bản app chưa được cấu hình Firebase Authentication. Không thể đăng nhập Google lúc này.');
  }

  try {
    const auth = getAuth(app);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const result = await signInWithPopup(auth, provider);
    return result.user;
  } catch (err: any) {
    console.warn('Firebase popup error:', err);
    throw err;
  }
}

export async function logoutFirebase(): Promise<void> {
  if (usesNativeFirebase()) {
    await FirebaseAuthentication.signOut();
    return;
  }
  const app = getFirebaseApp();
  if (app) {
    const auth = getAuth(app);
    await signOut(auth);
  }
}

export interface FirebaseReadingResult {
  success: boolean;
  online: boolean;
  data?: MeasurementMetadata & NutrientEstimates & {
    sessionId?: string;
    deviceId: string;
    treeName?: string;
    gardenId?: string;
    treeId?: string;
    ph: number;
    ec: number; // dS/m
    moisture: number;
    temp: number;
    ts: number;
  };
  errorMsg?: string;
}

export interface SendSensorDataParams {
  deviceId?: string;
  treeName?: string;
  locationName?: string;
  ph: number;
  ec: number; // in dS/m or µS/cm
  moisture: number;
  temp: number;
  ts?: number;
}

/** Normalize timestamps supplied by Firebase/device records. Missing or invalid
 * values stay missing; a read must never be stamped with the phone's current time. */
export function parseFirebaseTimestamp(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return value < 100_000_000_000 ? value * 1000 : value;
  }
  if (typeof value === 'string' && value.trim()) {
    const numeric = Number(value);
    if (Number.isFinite(numeric) && numeric > 0) return numeric < 100_000_000_000 ? numeric * 1000 : numeric;
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return undefined;
}

/**
 * Sends a sensor reading to Firebase Realtime Database via REST endpoint.
 * Writes to both `/data.json` (for historical appending) and `/latest.json` (for instant retrieval).
 */
export async function sendSensorDataToFirebase(
  params: SendSensorDataParams,
  dbUrl: string = DEFAULT_FIREBASE_CONFIG.databaseURL
): Promise<{ success: boolean; message: string; recordKey?: string }> {
  try {
    const cleanUrl = dbUrl.replace(/\/$/, '');
    const ts = parseFirebaseTimestamp(params.ts);
    if (!ts) return { success: false, message: 'Bản đo chưa có thời điểm đo hợp lệ nên chưa gửi lên Firebase.' };
    const deviceId = params.deviceId || 'esp32-01';
    const treeName = params.treeName || 'Cây 1 (Gốc chính)';

    // Sensor raw EC in µS/cm (or direct value if < 50, scale to µS/cm)
    const rawEc = params.ec < 50 ? Math.round(params.ec * 1000) : Math.round(params.ec);

    const payload = {
      device_id: deviceId,
      tree_name: treeName,
      location: params.locationName || treeName,
      ts,
      values: {
        ph: parseFloat(Number(params.ph).toFixed(2)),
        ec: rawEc,
        moisture: Math.round(params.moisture),
        temp: parseFloat(Number(params.temp).toFixed(1))
      }
    };

    // 1. Post to historical /data.json
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 7000);

    const response = await fetch(await authenticatedDatabaseUrl(`${cleanUrl}/data.json`), {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    clearTimeout(timeoutId);

    // 2. Also asynchronously update /latest.json for direct zero-latency lookup
    fetch(await authenticatedDatabaseUrl(`${cleanUrl}/latest.json`), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).catch((e) => console.warn('Latest cache update skipped:', e));

    if (response.ok) {
      const resJson = await response.json().catch(() => ({}));
      return {
        success: true,
        message: `Đã gửi thành công dữ liệu đo lên Firebase RTDB lúc ${new Date(ts).toLocaleTimeString('vi-VN')}!`,
        recordKey: resJson?.name
      };
    } else {
      // Fallback: If POST returns error, return informative message
      return {
        success: false,
        message: `Firebase phản hồi mã HTTP ${response.status}. Vui lòng kiểm tra quyền ghi (Rules) trên RTDB.`
      };
    }
  } catch (err: any) {
    return {
      success: false,
      message: err?.name === 'AbortError'
        ? 'Thời gian chờ gửi dữ liệu quá 7 giây (Timeout).'
        : (err?.message || 'Không thể kết nối tới Firebase Realtime Database.')
    };
  }
}

const sensorTimeQuery = `orderBy=${encodeURIComponent('"ts"')}&limitToLast=50`;
const sensorSnapshotCache = new Map<string, {expires: number; snapshot: Promise<unknown>}>();

function readUnindexedSensorSnapshot(base: string): Promise<unknown> {
  const cached = sensorSnapshotCache.get(base);
  if (cached && cached.expires > Date.now()) return cached.snapshot;

  const snapshot = fetchSensorData(`${base}/data.json`, {
    signal: AbortSignal.timeout(6000), cache: 'no-store', headers: {Accept: 'application/json'},
  }).then(response => {
    if (!response.ok) throw new Error(`Không đọc được số đo Firebase (HTTP ${response.status}). Kiểm tra quyền truy cập và kết nối.`);
    return response.json();
  }).catch(error => {
    if (sensorSnapshotCache.get(base)?.snapshot === snapshot) sensorSnapshotCache.delete(base);
    throw error;
  });
  sensorSnapshotCache.set(base, {expires: Date.now() + 12000, snapshot});
  return snapshot;
}

/**
 * Fetches the latest sensor record from Firebase Realtime DB via REST endpoint.
 * Random ESP32 keys only identify records. They do not encode measurement order.
 */
export async function fetchLatestFirebaseReading(
  dbUrl: string = DEFAULT_FIREBASE_CONFIG.databaseURL,
  expectedDeviceId?: string
): Promise<FirebaseReadingResult> {
  try {
    const cleanUrl = dbUrl.replace(/\/$/, '');

    // Read a recent window so ordering is decided by the measurement timestamp.
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);

    let dataJson: any = null;
    let latestJson: any = null;
    let readError: string | undefined;

    try {
      const options: RequestInit = {
        signal: controller.signal,
        cache: 'no-store', headers: { 'Accept': 'application/json' }
      };
      const response = await fetchSensorData(`${cleanUrl}/data.json?${sensorTimeQuery}`, options);
      if (response.status === 400 && /index not defined/i.test(await response.text())) {
        dataJson = await readUnindexedSensorSnapshot(cleanUrl);
      } else if (response.ok) {
        dataJson = await response.json();
        if (expectedDeviceId && !extractFirebaseRecords(dataJson).some(record => (record.device_id || record.deviceId) === expectedDeviceId)) {
          const deviceQuery = `orderBy=${encodeURIComponent('"device_id"')}&equalTo=${encodeURIComponent(JSON.stringify(expectedDeviceId))}`;
          const deviceResponse = await fetchSensorData(`${cleanUrl}/data.json?${deviceQuery}`, options);
          if (deviceResponse.ok) dataJson = await deviceResponse.json();
          else if (deviceResponse.status === 400 && /index not defined/i.test(await deviceResponse.text())) dataJson = await readUnindexedSensorSnapshot(cleanUrl);
        }
      }
      else readError = `Không đọc được số đo Firebase (HTTP ${response.status}). Kiểm tra quyền truy cập và kết nối.`;
    } catch (cause) { readError = cause instanceof Error && cause.message.startsWith('Không đọc được số đo Firebase') ? cause.message : cause instanceof Error && ['AbortError','TimeoutError'].includes(cause.name) ? 'Mất kết nối / Timeout Firebase (6s).' : 'Chưa kết nối được Firebase. Kiểm tra mạng rồi thử lại.'; }

    try {
      if (!extractFirebaseRecords(dataJson).some(record => (!expectedDeviceId || (record.device_id || record.deviceId) === expectedDeviceId) && parseRecordToReading(record).success)) {
      const latestResp = await fetch(await authenticatedDatabaseUrl(`${cleanUrl}/latest.json`), {
        signal: controller.signal, cache: 'no-store', headers: { 'Accept': 'application/json' }
      });
      if (latestResp.ok) latestJson = await latestResp.json();
      }
    } catch { /* A valid /data record can still be used. */ }

    clearTimeout(timeoutId);
    const candidates = [...extractFirebaseRecords(dataJson), ...extractFirebaseRecords(latestJson)]
      .filter(record => !expectedDeviceId || (record.device_id || record.deviceId) === expectedDeviceId)
      .map(record => ({ record, ts: parseFirebaseTimestamp(record.ts ?? record.values?.ts) }))
      .filter((item): item is { record: any; ts: number } => item.ts !== undefined)
      .sort((a, b) => b.ts - a.ts);

    if (candidates.length === 0) {
      const hadRecords = extractFirebaseRecords(dataJson).length > 0 || extractFirebaseRecords(latestJson).length > 0;
      return {
        success: false, online: false,
        errorMsg: readError || (hadRecords
          ? 'Bản ghi Firebase không có thời điểm đo hợp lệ; ứng dụng không tự gán thời gian hiện tại.'
          : expectedDeviceId ? `Chưa tìm thấy số đo của máy ${expectedDeviceId} trên Firebase.` : 'Chưa có bản ghi nào trên nhánh /data hoặc /latest của Firebase')
      };
    }
    return parseRecordToReading({ ...candidates[0].record, ts: candidates[0].ts });
  } catch (err: any) {
    return {
      success: false,
      online: false,
      errorMsg: err?.name === 'AbortError' ? 'Mất kết nối / Timeout Firebase (6s)' : (err?.message || 'Lỗi mạng khi đọc Firebase')
    };
  }
}

/**
 * Extracts the relevant sensor record from various Firebase JSON shapes (SSE, REST query, map).
 */
export function extractRecordFromFirebaseData(json: any): any {
  if (!json || typeof json !== 'object') return null;
  if (json.values || json.ph !== undefined) {
    return json;
  }
  if (json.data && typeof json.data === 'object') {
    return extractRecordFromFirebaseData(json.data);
  }
  const keys = Object.keys(json);
  if (keys.length > 0) {
    const lastKey = keys[keys.length - 1];
    const candidate = json[lastKey];
    if (candidate && typeof candidate === 'object') {
      return candidate.values || candidate.ph !== undefined ? candidate : extractRecordFromFirebaseData(candidate);
    }
  }
  return null;
}

/** A complete bounded window is required for hands-free mode. A latest-only
 * fallback could silently skip an intervening suspect measurement. */
export async function fetchFirebaseReadingsSince(deviceId: string, after: number, signal?: AbortSignal): Promise<FirebaseReadingResult[]> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort, { once: true });
  if (signal?.aborted) abort();
  const timer = setTimeout(abort, 8000);
  let rejectOnAbort: () => void = () => undefined;
  try {
    const readWindow = async () => {
      const base = measurementDatabaseUrl.replace(/\/$/, '');
      const query = `orderBy=${encodeURIComponent('"ts"')}&startAt=${encodeURIComponent(JSON.stringify(after))}`;
      const options: RequestInit = { signal: controller.signal, cache: 'no-store', headers: { Accept: 'application/json' } };
      const response = await fetchSensorData(`${base}/data.json?${query}`, options);
      let windowData;
      if (response.ok) windowData = await response.json();
      else if (response.status === 400 && /index not defined/i.test(await response.text())) windowData = await readUnindexedSensorSnapshot(base);
      else throw new Error('Chưa đọc đủ số đo từ máy. Đã tạm dừng; hãy kiểm tra mạng rồi bắt đầu lại.');
      const records = extractFirebaseRecords(windowData);
      try {
        const latest = await fetch(await authenticatedDatabaseUrl(`${base}/latest.json`), options);
        if (latest.ok) records.push(...extractFirebaseRecords(await latest.json()));
      } catch { /* The firmware writes every packet to /data. Older /latest caches may be private. */ }
      const unique = new Map<number, FirebaseReadingResult>();
      for (const record of records) {
        if ((record.device_id || record.deviceId) !== deviceId) continue;
        const ts = parseFirebaseTimestamp(record.ts ?? record.values?.ts);
        if (!ts) throw new Error('Máy gửi bản ghi thiếu giờ đo. Hãy kiểm tra đồng hồ thiết bị.');
        if (ts <= after) continue;
        const parsed = parseRecordToReading(record);
        if (!parsed.success || !parsed.data) throw new Error(parsed.errorMsg || 'Số đo chưa hợp lệ. Hãy đo lại.');
        const previous = unique.get(ts)?.data;
        if (previous && (['ph', 'ec', 'moisture', 'temp', 'treeId', 'gardenId', 'corner', 'siteContext'] as const)
          .some(key => previous[key] !== parsed.data![key])) throw new Error('Hai bản ghi cùng giờ đo nhưng khác nội dung. Cần đối chiếu trước khi lưu.');
        unique.set(ts, parsed);
      }
      return [...unique.values()].sort((a, b) => a.data!.ts - b.data!.ts);
    };
    return await Promise.race([readWindow(), new Promise<never>((_, reject) => {
      rejectOnAbort = () => reject(new Error('Quá thời gian nhận số đo. Đã dừng; kiểm tra mạng rồi bắt đầu lại.'));
      controller.signal.addEventListener('abort', rejectOnAbort, { once: true });
      if (controller.signal.aborted) rejectOnAbort();
    })]);
  } finally {
    clearTimeout(timer);
    controller.signal.removeEventListener('abort', rejectOnAbort);
    signal?.removeEventListener('abort', abort);
  }
}

function extractFirebaseRecords(json: any): any[] {
  if (!json || typeof json !== 'object') return [];
  if (!Array.isArray(json) && (json.values || json.ph !== undefined)) return [json];
  const values = Array.isArray(json) ? json : Object.values(json);
  return values.flatMap(value => extractFirebaseRecords(value));
}

function sensorEcDsm(raw: number, nested: boolean, unit: unknown) {
  if (unit === 'dS/m' || unit === 'mS/cm') return raw;
  return unit === 'µS/cm' || unit === 'μS/cm' || unit === 'uS/cm' || nested || raw > 50 ? raw / 1000 : raw;
}

/**
 * Parses raw Firebase record into normalized reading.
 */
export function parseRecordToReading(record: any): FirebaseReadingResult {
  if (!record) {
    return {
      success: false,
      online: false,
      errorMsg: 'Cấu trúc bản ghi Firebase không đúng định dạng'
    };
  }

  const values = record.values || record;
  const rawEc = values.ec ?? values.ec_val;
  const deviceId = record.device_id || record.deviceId;
  if (!deviceId || ![values.ph, rawEc, values.moisture, values.temp].every(Number.isFinite)) {
    return { success: false, online: false, errorMsg: 'Bản ghi thiếu mã thiết bị hoặc chỉ số cảm biến.' };
  }

  const ecDsm = sensorEcDsm(rawEc, !!record.values, values.ecUnit ?? record.ecUnit);
  if (values.ph < 0 || values.ph > 14 || ecDsm < 0 || ecDsm > 10 || values.moisture < 0 || values.moisture > 100 || values.temp < -50 || values.temp > 100) {
    return { success: false, online: false, errorMsg: 'Số đo nằm ngoài phạm vi dữ liệu của đầu dò. Hãy đo lại.' };
  }
  const metadata = normalizeMeasurementMetadata(record);
  let nutrients: NutrientEstimates;
  try { nutrients = readSensorNutrients({ ...values, nutrientSources: record.nutrientSources ?? values.nutrientSources, sensorNutrients: record.sensorNutrients ?? values.sensorNutrients }); }
  catch (error) { return { success: false, online: false, errorMsg: (error as Error).message }; }
  const qualityFlags = evaluateReadingQuality({ ...metadata, ph: values.ph, ec: ecDsm, moisture: values.moisture }).qualityFlags;

  const ts = parseFirebaseTimestamp(record.ts ?? values.ts);
  if (!ts) return { success: false, online: false, errorMsg: 'Bản ghi Firebase thiếu thời điểm đo hợp lệ.' };
  const isOnline = isReadingFresh(ts);

  return {
    success: true,
    online: isOnline,
    data: {
      ...metadata, qualityFlags, ...nutrients,
      deviceId,
      treeName: record.tree_name || record.location,
      sessionId: record.session_id || record.sessionId,
      gardenId: record.garden_id || record.gardenId,
      treeId: record.tree_id || record.treeId,
      ph: values.ph,
      ec: ecDsm,
      moisture: values.moisture,
      temp: values.temp,
      ts
    }
  };
}

/**
 * Pushes active Survey Session State to Firebase Realtime Database at `/survey_state.json`.
 * ESP32 firmware reads this node to display current Garden / Tree / Spot on OLED screen.
 */
export async function pushSurveyStateToFirebase(
  state: {
    garden_code: string;
    garden_id?: string;
    session_id?: string;
    tree_num: number;
    spot_num: number;
    spots_per_tree?: number;
    depth?: string;
    status?: 'IDLE' | 'MEASURING' | 'TREE_DONE' | 'GARDEN_DONE';
    last_cmd?: string;
    cmd_timestamp?: number;
  },
  dbUrl: string = DEFAULT_FIREBASE_CONFIG.databaseURL
): Promise<{ success: boolean; message: string }> {
  try {
    const cleanUrl = dbUrl.replace(/\/$/, '');
    const payload = {
      garden_id: state.garden_id, session_id: state.session_id,
      garden_code: state.garden_code || 'A',
      tree_num: state.tree_num || 1,
      spot_num: state.spot_num || 1,
      spots_per_tree: state.spots_per_tree || 4,
      depth: state.depth || '0-20cm',
      status: state.status || 'MEASURING',
      last_cmd: state.last_cmd || 'UPDATE',
      cmd_timestamp: state.cmd_timestamp || Date.now(),
      updated_at: Date.now()
    };

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);

    const response = await fetch(await authenticatedDatabaseUrl(`${cleanUrl}/survey_state.json`), {
      method: 'PUT',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    clearTimeout(timeoutId);

    if (response.ok) {
      return { success: true, message: 'Đã đồng bộ trạng thái đo xuống thiết bị ESP32!' };
    }
    return { success: false, message: `Lỗi kết nối Firebase (HTTP ${response.status})` };
  } catch (e: any) {
    return { success: false, message: e?.message || 'Không thể đồng bộ trạng thái' };
  }
}

/**
 * Reads survey state from Firebase Realtime Database at `/survey_state.json`.
 */
export async function fetchSurveyStateFromFirebase(
  dbUrl: string = DEFAULT_FIREBASE_CONFIG.databaseURL
): Promise<{ success: boolean; data?: any }> {
  try {
    const cleanUrl = dbUrl.replace(/\/$/, '');
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);

    const response = await fetch(await authenticatedDatabaseUrl(`${cleanUrl}/survey_state.json`), {
      signal: controller.signal,
      headers: { 'Accept': 'application/json' }
    });

    clearTimeout(timeoutId);

    if (response.ok) {
      const data = await response.json();
      return { success: true, data };
    }
    return { success: false };
  } catch {
    return { success: false };
  }
}

/**
 * Saves a completed garden survey session to Firebase RTDB at `/survey_sessions.json`.
 */
export async function saveGardenSessionToFirebase(
  sessionData: any,
  dbUrl: string = DEFAULT_FIREBASE_CONFIG.databaseURL
): Promise<{ success: boolean; message: string }> {
  try {
    const cleanUrl = dbUrl.replace(/\/$/, '');
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);

    const response = await fetch(await authenticatedDatabaseUrl(`${cleanUrl}/survey_sessions.json`), {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...sessionData,
        saved_at: Date.now()
      })
    });

    clearTimeout(timeoutId);

    if (response.ok) {
      return { success: true, message: 'Đã lưu trữ toàn bộ hồ sơ buổi đo vườn lên máy chủ đám mây!' };
    }
    return { success: false, message: 'Lỗi lưu phiên đo lên Firebase' };
  } catch (err: any) {
    return { success: false, message: err?.message || 'Không thể lưu phiên đo' };
  }
}

export interface HardwareIncomingPayload extends NutrientEstimates {
  deviceId: string;
  ts: number;
  ph: number;
  ec: number; // in dS/m
  moisture: number; // in %
  temp: number; // in °C
  action?: 'MEASURE_DONE' | 'NEXT_TREE' | 'RESET' | 'BUTTON_PRESS';
  raw?: any;
}

/**
 * Real-time Hardware Listener for Field Survey.
 * Listens to new data pushed by ESP32 via Firebase RTDB EventSource (SSE) + fast polling fallback.
 * Whenever a new timestamp is detected, triggers the callback instantly.
 */
export function subscribeToHardwareStream(
  onData: (payload: HardwareIncomingPayload) => void,
  dbUrl: string = DEFAULT_FIREBASE_CONFIG.databaseURL
): () => void {
  let isSubscribed = true;
  // Ignore the existing Firebase tail when subscribing; only deliver readings
  // newer than the subscription start. This is a freshness cutoff, not a reading timestamp.
  let lastProcessedTs = Date.now();
  let eventSource: EventSource | null = null;
  const cleanUrl = dbUrl.replace(/\/$/, '');

  const processIncomingRecord = (json: any) => {
    if (!json || typeof json !== 'object') return;

    // Extract record payload using robust extractor
    const record = extractRecordFromFirebaseData(json);
    if (!record) return;

    const values = record.values || record;
    const ts = parseFirebaseTimestamp(record.ts ?? values.ts);
    if (!ts) return;
    const deviceId = record.device_id || record.deviceId;
    const rawEc = values.ec ?? values.ec_val;
    if (!deviceId || ![values.ph, rawEc, values.moisture, values.temp].every(value => typeof value === 'number' && Number.isFinite(value))) return;

    // Check if this is a fresh reading arrived after subscription or greater than lastProcessedTs
    if (ts > lastProcessedTs) {
      lastProcessedTs = ts;

      const ecDsm = sensorEcDsm(rawEc, !!record.values, values.ecUnit ?? record.ecUnit);

      let nutrients: NutrientEstimates;
      try {
        nutrients = readSensorNutrients({
          n: values.n !== undefined ? values.n : values.nitrogen,
          p: values.p !== undefined ? values.p : values.phosphorus,
          k: values.k !== undefined ? values.k : values.potassium,
          nutrientSources: record.nutrientSources ?? values.nutrientSources,
          sensorNutrients: record.sensorNutrients ?? values.sensorNutrients,
        });
      } catch { return; }

      const payload: HardwareIncomingPayload = {
        deviceId,
        ts,
        ph: values.ph,
        ec: ecDsm,
        moisture: values.moisture,
        temp: values.temp,
        ...nutrients,
        action: record.action || values.action || 'MEASURE_DONE',
        raw: record
      };

      onData(payload);
    }
  };

  // 1. Connect via authenticated SSE; polling below remains the fallback.
  const streamUrl = `${cleanUrl}/data.json?${sensorTimeQuery}`;
  void createAuthenticatedEventSource(streamUrl, processIncomingRecord)
    .then(source => {
      if (!isSubscribed) return source.close();
      eventSource = source;
    })
    .catch(() => { /* Authentication/network errors are reflected by polling. */ });

  // 2. High-speed 2000ms polling fallback on /data node
  const pollingInterval = setInterval(async () => {
    if (!isSubscribed) return;
    try {
      const resp = await fetchSensorData(streamUrl, {
        signal: AbortSignal.timeout(6000), headers: { 'Accept': 'application/json' }
      });
      const json = resp.ok ? await resp.json() : resp.status === 400 && /index not defined/i.test(await resp.text()) ? await readUnindexedSensorSnapshot(cleanUrl) : null;
      if (isSubscribed && json) processIncomingRecord(json);
    } catch {
      // ignore transient network glitch
    }
  }, 2000);

  // Return unsubscribe cleanup function
  return () => {
    isSubscribed = false;
    clearInterval(pollingInterval);
    if (eventSource) {
      eventSource.close();
    }
  };
}

export interface RealtimeGardenState {
  reading: FirebaseReadingResult;
  status: 'syncing' | 'updated' | 'disconnected' | 'error';
  lastSyncTime: number;
}

/**
 * Universal Real-time Subscriber for the main Application.
 * Combines Firebase SSE streaming and fast heartbeat polling to deliver instant
 * sensor updates from ESP32 across the entire app.
 */
export function subscribeToGardenRealtime(
  onUpdate: (state: RealtimeGardenState) => void,
  dbUrl: string = DEFAULT_FIREBASE_CONFIG.databaseURL,
  expectedDeviceId?: string
): () => void {
  let isSubscribed = true;
  let lastSeenTs = 0;
  let eventSource: EventSource | null = null;
  const cleanUrl = dbUrl.replace(/\/$/, '');

  // 1. Immediate initial fetch
  onUpdate({
    reading: { success: false, online: false },
    status: 'syncing',
    lastSyncTime: Date.now()
  });

  fetchLatestFirebaseReading(dbUrl, expectedDeviceId).then((initialRes) => {
    if (!isSubscribed) return;
    if (initialRes.success && initialRes.data && initialRes.data.ts >= lastSeenTs) {
      lastSeenTs = initialRes.data.ts;
      onUpdate({
        reading: initialRes,
        status: 'updated',
        lastSyncTime: Date.now()
      });
    } else {
      onUpdate({
        reading: initialRes,
        status: initialRes.errorMsg?.includes('Mất kết nối') ? 'disconnected' : 'error',
        lastSyncTime: Date.now()
      });
    }
  }).catch(() => {
    if (!isSubscribed) return;
    onUpdate({
      reading: { success: false, online: false, errorMsg: 'Lỗi kết nối Firebase' },
      status: 'disconnected',
      lastSyncTime: Date.now()
    });
  });

  const handleIncomingRecord = (json: any) => {
    if (!json || typeof json !== 'object' || !isSubscribed) return;
    const reading = extractFirebaseRecords(json).map(record => parseRecordToReading(record))
      .filter(result => result.success && result.data && (!expectedDeviceId || result.data.deviceId === expectedDeviceId))
      .sort((a,b) => b.data!.ts - a.data!.ts)[0];
    if (!reading) return;
    if (expectedDeviceId && reading.data?.deviceId !== expectedDeviceId) return;
    if (reading.success && reading.data && reading.data.ts >= lastSeenTs) {
      const ts = reading.data.ts;
      lastSeenTs = Math.max(lastSeenTs, ts);
      onUpdate({
        reading,
        status: 'updated',
        lastSyncTime: Date.now()
      });
    }
  };

  // 2. Open an authenticated EventSource for live Firebase updates.
  const streamUrl = `${cleanUrl}/data.json?${sensorTimeQuery}`;
  void (async () => {
    const source = new EventSource(streamUrl);
    const handle = (event: MessageEvent) => { try { const value = JSON.parse(event.data); if (value?.data) handleIncomingRecord(value.data); } catch { /* Polling remains available. */ } };
    source.addEventListener('put', handle); source.addEventListener('patch', handle);
    return source;
  })()
    .then(source => {
      if (!isSubscribed) return source.close();
      eventSource = source;
    })
    .catch(() => { /* The heartbeat below reports a disconnected state. */ });

  // 3. Fast heartbeat polling (every 3 seconds) for redundancy & connection health checking
  const heartbeatInterval = setInterval(async () => {
    if (!isSubscribed) return;
    try {
      const res = await fetchLatestFirebaseReading(dbUrl, expectedDeviceId);
      if (!isSubscribed) return;
      if (res.success && res.data) {
        const ts = res.data.ts;
        if (ts < lastSeenTs) return;
        lastSeenTs = ts;
        onUpdate({
          reading: res,
          status: 'updated',
          lastSyncTime: Date.now()
        });
      } else {
        onUpdate({
          reading: res,
          status: 'disconnected',
          lastSyncTime: Date.now()
        });
      }
    } catch {
      if (!isSubscribed) return;
      onUpdate({
        reading: { success: false, online: false, errorMsg: 'Mất kết nối mạng' },
        status: 'disconnected',
        lastSyncTime: Date.now()
      });
    }
  }, 3500);

  return () => {
    isSubscribed = false;
    clearInterval(heartbeatInterval);
    if (eventSource) {
      eventSource.close();
    }
  };
}

/**
 * Simulates a physical ESP32 button press / sensor reading push over 4G to Firebase.
 * Writes to `/data.json` using POST to match the ESP32 hardware behavior.
 */
/** @deprecated Use the local demo packet in LiveSurveyModal. Never insert simulated telemetry into /data. */
export async function simulateHardwarePush(_reading: unknown, _dbUrl?: string): Promise<{ success: boolean }> {
  return { success: false };
}
