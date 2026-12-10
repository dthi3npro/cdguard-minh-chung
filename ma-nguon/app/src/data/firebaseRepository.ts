import { authenticatedDatabaseUrl, ensureFirebaseIdentity, measurementDatabaseUrl } from '../services/firebaseService';
import type {
  DeviceTargetV2,
  FirebaseRecord,
  GardenV2,
  MeasurementSessionV2,
  ReadingV2,
  TreeV2,
  FertilizerLogV2,
} from './schemaV2';
import { normalizeSoilTexture } from '../config/soilParams';
import { gardenLimingPatch } from '../services/gardenLiming';

const baseUrl = measurementDatabaseUrl.replace(/\/$/, '');
const serverTimestamp = { '.sv': 'timestamp' } as const;

export function firebaseKey(value: string): string {
  return value.trim().replace(/[.#$/\[\]]/g, '_');
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 10_000);
  try {
    const url = await authenticatedDatabaseUrl(`${baseUrl}${path}`);
    const response = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...init?.headers },
    });
    if (!response.ok) throw new Error(`Firebase trả về HTTP ${response.status}.`);
    return await response.json() as T;
  } finally {
    window.clearTimeout(timer);
  }
}

function records<T>(data: Record<string, T> | null): FirebaseRecord<T>[] {
  return Object.entries(data || {}).map(([id, value]) => ({ id, value }));
}

export async function listGardens(): Promise<FirebaseRecord<GardenV2>[]> {
  const uid = await ensureFirebaseIdentity();
  const query = `?orderBy=${encodeURIComponent('"ownerUid"')}&equalTo=${encodeURIComponent(JSON.stringify(uid))}`;
  return records(await request<Record<string, GardenV2> | null>(`/gardens.json${query}`));
}

export async function createGarden(input: Omit<GardenV2, 'ownerUid' | 'createdAt'>): Promise<FirebaseRecord<GardenV2>> {
  const uid = await ensureFirebaseIdentity();
  const payload = { ...input, ownerUid: uid, createdAt: serverTimestamp };
  const result = await request<{ name: string }>('/gardens.json', { method: 'POST', body: JSON.stringify(payload) });
  return { id: result.name, value: { ...input, ownerUid: uid, createdAt: Date.now() } };
}

export async function ensureGarden(gardenId: string, input: Omit<GardenV2, 'ownerUid' | 'createdAt'>): Promise<string> {
  const id = firebaseKey(gardenId);
  const existing = (await listGardens()).find(garden => garden.id === id);
  if (existing) {
    if(input.soilType!==undefined&&existing.value.soilType!==input.soilType){
      await request(`/gardens/${id}/soilType.json`,{method:'PUT',body:JSON.stringify(input.soilType)});
    }
    if (input.careProfile !== undefined && JSON.stringify(existing.value.careProfile) !== JSON.stringify(input.careProfile)) {
      await request(`/gardens/${id}/careProfile.json`, { method: 'PUT', body: JSON.stringify(input.careProfile) });
    }
    if (input.soilTexture !== undefined && existing.value.soilTexture !== input.soilTexture) {
      await request(`/gardens/${id}/soilTexture.json`, { method: 'PUT', body: JSON.stringify(normalizeSoilTexture(input.soilTexture)) });
    }
    if (input.limingHistory !== undefined && JSON.stringify(existing.value.limingHistory) !== JSON.stringify(input.limingHistory)) {
      // Patch only explicit supported fields; keep remote legacy fields and missing units.
      const history=gardenLimingPatch(input.limingHistory);
      await request(`/gardens/${id}/limingHistory.json`, { method: 'PATCH', body: JSON.stringify(history) });
    }
    return id;
  }
  const uid = await ensureFirebaseIdentity();
  await request(`/gardens/${id}.json`, {
    method: 'PUT',
    body: JSON.stringify({ ...input, ownerUid: uid, createdAt: serverTimestamp }),
  });
  return id;
}

export async function listFertilizerLogs(gardenId: string): Promise<FirebaseRecord<FertilizerLogV2>[]> {
  return records(await request<Record<string, FertilizerLogV2> | null>(`/fertilizerLogs/${firebaseKey(gardenId)}.json`));
}
export async function saveFertilizerLog(entry: FertilizerLogV2): Promise<void> {
  const gardenId = firebaseKey(entry.gardenId); const id = firebaseKey(entry.id);
  await request(`/fertilizerLogs/${gardenId}/${id}.json`, { method: 'PUT', body: JSON.stringify({ ...entry, id, gardenId }) });
}
export async function deleteFertilizerLog(gardenId: string, id: string): Promise<void> {
  await request(`/fertilizerLogs/${firebaseKey(gardenId)}/${firebaseKey(id)}.json`, { method: 'DELETE' });
}

export async function listTrees(gardenId: string): Promise<FirebaseRecord<TreeV2>[]> {
  return records(await request<Record<string, TreeV2> | null>(`/trees/${firebaseKey(gardenId)}.json`));
}

export async function createTree(gardenId: string, input: TreeV2): Promise<FirebaseRecord<TreeV2>> {
  const result = await request<{ name: string }>(`/trees/${firebaseKey(gardenId)}.json`, {
    method: 'POST', body: JSON.stringify(input),
  });
  return { id: result.name, value: input };
}

export async function ensureTree(gardenId: string, treeId: string, input: TreeV2): Promise<string> {
  const safeGardenId = firebaseKey(gardenId);
  const id = firebaseKey(treeId);
  const existing = (await listTrees(safeGardenId)).find(tree => tree.id === id);
  if (!existing) {
    await request(`/trees/${safeGardenId}/${id}.json`, { method: 'PUT', body: JSON.stringify(input) });
  }
  else if (input.careStage !== undefined && input.careStage !== existing.value.careStage) await request(`/trees/${safeGardenId}/${id}/careStage.json`, {method:'PUT',body:JSON.stringify(input.careStage)});
  return id;
}

export async function startSession(input: Omit<MeasurementSessionV2, 'uid' | 'startedAt'>): Promise<string> {
  const uid = await ensureFirebaseIdentity();
  const result = await request<{ name: string }>('/sessions.json', {
    method: 'POST', body: JSON.stringify({ ...input, gardenId: firebaseKey(input.gardenId), uid, startedAt: serverTimestamp }),
  });
  return result.name;
}

export async function addReading(gardenId: string, input: Omit<ReadingV2, 'ts'>): Promise<string> {
  const body = JSON.stringify({ ...input, treeId: firebaseKey(input.treeId), ts: serverTimestamp });
  if (input.measurementId) {
    const id = firebaseKey(`${input.deviceId}-${input.measurementId}`);
    await request(`/readings/${firebaseKey(gardenId)}/${id}.json`, { method: 'PUT', body });
    return id;
  }
  const result = await request<{ name: string }>(`/readings/${firebaseKey(gardenId)}.json`, { method: 'POST', body });
  return result.name;
}

export async function setDeviceTarget(deviceId: string, target: Omit<DeviceTargetV2, 'selectedAt'>): Promise<number> {
  const saved = await request<DeviceTargetV2>(`/devices/${firebaseKey(deviceId)}/target.json`, {
    method: 'PUT',
    body: JSON.stringify({ ...target, gardenId: firebaseKey(target.gardenId), treeId: firebaseKey(target.treeId), selectedAt: serverTimestamp }),
  });
  if (!Number.isFinite(saved?.selectedAt)) throw new Error('Chưa xác nhận được thời điểm chọn cây trên Firebase.');
  return saved.selectedAt;
}

export function subscribeReadings(
  gardenId: string,
  onReading: (record: FirebaseRecord<ReadingV2>) => void,
  onError?: (error: Error) => void,
): () => void {
  let active = true;
  let source: EventSource | null = null;
  void authenticatedDatabaseUrl(`${baseUrl}/readings/${firebaseKey(gardenId)}.json?orderBy="ts"&limitToLast=1`)
    .then(url => {
      if (!active) return;
      source = new EventSource(url);
      const receive = (event: MessageEvent) => {
        try {
          const message = JSON.parse(event.data);
          const data = message?.data;
          if (!data) return;
          if (message.path === '/' && typeof data === 'object') {
            const latest = Object.entries(data as Record<string, ReadingV2>).sort(([a], [b]) => a.localeCompare(b)).at(-1);
            if (latest) onReading({ id: latest[0], value: latest[1] });
          } else {
            onReading({ id: String(message.path).replace(/^\//, ''), value: data as ReadingV2 });
          }
        } catch (error) {
          onError?.(error instanceof Error ? error : new Error('Dữ liệu realtime không hợp lệ.'));
        }
      };
      source.addEventListener('put', receive);
      source.addEventListener('patch', receive);
      source.onerror = () => onError?.(new Error('Mất kết nối dữ liệu realtime.'));
    })
    .catch(error => onError?.(error instanceof Error ? error : new Error('Không thể mở luồng realtime.')));
  return () => { active = false; source?.close(); };
}
