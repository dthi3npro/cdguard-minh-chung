import { gardenStorage, gardenStorageKeys } from './gardenAccount';
import { Garden, AppSettings, RemediationTask, ChatMessage, UserProfile, ConsultationSession } from '../types';
import { DEFAULT_GARDEN, SpotMeasurement } from './demoDataService';
import { normalizeSoilTexture } from '../config/soilParams';

const STORAGE_KEYS = {
  GARDENS: 'cdguard_gardens',
  STARTER_TEXTURE_UPDATED: 'cdguard_starter_texture_updated_v1',
  SETTINGS: 'cdguard_settings',
  TASKS: 'cdguard_remediation_tasks',
  CHAT_HISTORY: 'cdguard_chat_history',
  USER_PROFILE: 'cdguard_user_profile',
  ARCHIVED_SESSIONS: 'cdguard_archived_consultations',
  CUSTOM_SPOTS: 'cdguard_custom_spot_measurements',
  DELETED_SPOTS: 'cdguard_deleted_spot_ids'
};

/** Shorten the two named garden profiles for display without rewriting stored records. */
function gardenDisplayName(garden: Garden): string {
  if (!['phi-yen-2026-09-05', 'tuan-tuong-2026-09-06'].includes(garden.id) || typeof garden.name !== 'string') return garden.name;
  return garden.name.replace(/\s*khu\s+du\s+lịch\s+sinh\s+thái\s*/iu, ' ').trim();
}

export const localStorageService = {
  resetForNewUser(): void {
    const keys = gardenStorageKeys().filter(key => key.startsWith('cdguard_') || key.startsWith('room_') || key === 'cdguard-field-journal-v1');
    const backup = Object.fromEntries(keys.map(key => [key, gardenStorage.getItem(key)]));
    // Save first: if storage is full, abort without removing the current data.
    gardenStorage.setItem(`cdguard-backup-${Date.now()}`, JSON.stringify(backup));
    keys.forEach(key => gardenStorage.removeItem(key));
  },
  getGardens(): Garden[] {
    try {
      const data = gardenStorage.getItem(STORAGE_KEYS.GARDENS);
      if (data) {
        const parsed = JSON.parse(data);
        if (Array.isArray(parsed)) {
          const starterGardenIds = [DEFAULT_GARDEN.id, 'tuan-tuong-2026-09-06', 'nguyen-khoi-2026-11-20', 'demo-vuon-c'];
          const upgradeTexture = !gardenStorage.getItem(STORAGE_KEYS.STARTER_TEXTURE_UPDATED);
          const rows = upgradeTexture ? parsed.map(g => starterGardenIds.includes(g?.id) && g.soilTexture !== 'silty_clay'
            ? { ...g, soilTexture: 'silty_clay' }
            : g) : parsed;
          if (upgradeTexture) {
            try {
              if (rows.some((g, i) => g !== parsed[i])) gardenStorage.setItem(STORAGE_KEYS.GARDENS, JSON.stringify(rows));
              gardenStorage.setItem(STORAGE_KEYS.STARTER_TEXTURE_UPDATED, '1');
            } catch (error) {
              console.warn('Chưa lưu được cập nhật sa cấu vườn trên máy.', error);
            }
          }
          // Return saved gardens ensuring shape, dimensions, and age are properly populated
          return rows.map((g: any) => (g.researchDataset||g.fieldDataset) ? {...g, ...(typeof g.name === 'string' ? {name:gardenDisplayName(g)} : {}), soilTexture:normalizeSoilTexture(g.soilTexture),online:false,hasVerifiedReading:false} : ({
            ...DEFAULT_GARDEN,
            ...g,
            ...(typeof g.name === 'string' ? {name:gardenDisplayName(g)} : {}),
            soilTexture: normalizeSoilTexture(g.soilTexture),
            // Preserve legacy/raw fields. Consumers normalize only their display/model view.
            limingHistory: g.limingHistory ?? {status:'unknown'},
            online: false,
            hasVerifiedReading: false,
            shape: g.shape || DEFAULT_GARDEN.shape || 'rectangle',
            length: g.shape === 'custom' || g.gridRows !== undefined || g.zones?.length ? undefined : g.length,
            width: g.shape === 'custom' || g.gridRows !== undefined || g.zones?.length ? undefined : g.width,
            age: g.age ?? 0
          }));
        }
      }
    } catch (e) {
      console.error('Error reading gardens from localStorage', e);
    }
    return [];
  },

  saveGardens(gardens: Garden[]): void {
    try {
      gardenStorage.setItem(STORAGE_KEYS.GARDENS, JSON.stringify(gardens));
      window.dispatchEvent(new Event('cdguard:gardens-changed'));
    } catch (e) {
      console.error('Error saving gardens to localStorage', e);
    }
  },

  updateGarden(garden: Garden): void {
    const gardens = this.getGardens();
    const idx = gardens.findIndex(g => g.id === garden.id);
    if (idx >= 0) {
      gardens[idx] = garden;
    } else {
      gardens.push(garden);
    }
    this.saveGardens(gardens);
  },

  getSettings(): AppSettings {
    try {
      const data = gardenStorage.getItem(STORAGE_KEYS.SETTINGS);
      if (data) {
        return JSON.parse(data);
      }
    } catch (e) {
      console.error('Error reading settings from localStorage', e);
    }
    return {
      authMode: 'demo',
      onboardingCompleted: false,
      currentGardenId: 'iot'
    };
  },

  saveSettings(settings: AppSettings): void {
    try {
      gardenStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
    } catch (e) {
      console.error('Error saving settings to localStorage', e);
    }
  },

  getTasks(gardenId?: string): RemediationTask[] {
    try {
      const key = gardenId ? `${STORAGE_KEYS.TASKS}_${gardenId}` : STORAGE_KEYS.TASKS;
      const data = gardenStorage.getItem(key);
      if (data) {
        return JSON.parse(data);
      }
      // Fallback to legacy global key if garden-specific not found yet
      if (gardenId) {
        const legacyData = gardenStorage.getItem(STORAGE_KEYS.TASKS);
        if (legacyData) {
          return JSON.parse(legacyData);
        }
      }
    } catch (e) {
      console.error('Error reading tasks', e);
    }
    return [];
  },

  saveTasks(tasks: RemediationTask[], gardenId?: string): void {
    try {
      const key = gardenId ? `${STORAGE_KEYS.TASKS}_${gardenId}` : STORAGE_KEYS.TASKS;
      gardenStorage.setItem(key, JSON.stringify(tasks));
    } catch (e) {
      console.error('Error saving tasks', e);
    }
  },

  getChatHistory(gardenId?: string): ChatMessage[] {
    try {
      const key = gardenId ? `${STORAGE_KEYS.CHAT_HISTORY}_${gardenId}` : STORAGE_KEYS.CHAT_HISTORY;
      const data = gardenStorage.getItem(key);
      if (data) {
        const parsed = JSON.parse(data);
        return Array.isArray(parsed) ? parsed : [];
      }
    } catch (e) {
      console.error('Error reading chat history', e);
    }
    return [];
  },

  saveChatHistory(messages: ChatMessage[], gardenId?: string): void {
    try {
      const key = gardenId ? `${STORAGE_KEYS.CHAT_HISTORY}_${gardenId}` : STORAGE_KEYS.CHAT_HISTORY;
      gardenStorage.setItem(key, JSON.stringify(messages));
    } catch (e) {
      console.error('Error saving chat history', e);
    }
  },

  getUserProfile(): UserProfile | null {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.USER_PROFILE);
      if (data) {
        return JSON.parse(data);
      }
    } catch (e) {
      console.error('Error reading user profile', e);
    }
    return null;
  },

  saveUserProfile(profile: UserProfile | null): void {
    try {
      if (profile) {
        localStorage.setItem(STORAGE_KEYS.USER_PROFILE, JSON.stringify(profile));
      } else {
        localStorage.removeItem(STORAGE_KEYS.USER_PROFILE);
      }
    } catch (e) {
      console.error('Error saving user profile', e);
    }
  },

  getArchivedSessions(gardenId?: string): ConsultationSession[] {
    try {
      const data = gardenStorage.getItem(STORAGE_KEYS.ARCHIVED_SESSIONS);
      if (data) {
        const parsed: ConsultationSession[] = JSON.parse(data);
        return Array.isArray(parsed) ? parsed.filter(session => !gardenId || session.gardenId === gardenId) : [];
      }
    } catch (e) {
      console.error('Error reading archived sessions', e);
    }
    return [];
  },

  saveArchivedSessions(sessions: ConsultationSession[], gardenId?: string): void {
    try {
      const updated = gardenId ? [...this.getArchivedSessions().filter(session => session.gardenId !== gardenId), ...sessions].sort((a, b) => b.timestamp - a.timestamp) : sessions;
      gardenStorage.setItem(STORAGE_KEYS.ARCHIVED_SESSIONS, JSON.stringify(updated));
    } catch (e) {
      console.error('Error saving archived sessions', e);
    }
  },

  archiveCurrentChatSession(messages: ChatMessage[], gardenName: string, gardenId?: string): ConsultationSession | null {
    if (!messages || messages.length === 0) return null;

    // Extract first user query or primary assistant response as session summary
    const firstUserMsg = messages.find(m => m.sender === 'user');
    const summary = firstUserMsg
      ? `Tư vấn: ${firstUserMsg.text.slice(0, 60)}${firstUserMsg.text.length > 60 ? '...' : ''}`
      : `Lượt tư vấn ${gardenName} (${messages.length} tin nhắn)`;

    const newSession: ConsultationSession = {
      id: 'sess-' + Date.now(),
      timestamp: Date.now(),
      dateStr: new Date().toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
      gardenName,
      gardenId,
      summary,
      messages
    };

    const existing = this.getArchivedSessions();
    const updated = [newSession, ...existing];
    this.saveArchivedSessions(updated);

    // Clear active chat after archiving
    this.saveChatHistory([], gardenId);

    return newSession;
  },

  getCustomSpotMeasurements(gardenId: string): SpotMeasurement[] {
    try {
      const data = gardenStorage.getItem(`${STORAGE_KEYS.CUSTOM_SPOTS}_${gardenId}`);
      if (data) {
        return JSON.parse(data);
      }
    } catch (e) {
      console.error('Error reading custom spot measurements', e);
    }
    return [];
  },

  saveCustomSpotMeasurements(gardenId: string, spots: SpotMeasurement[]): void {
    try {
      gardenStorage.setItem(`${STORAGE_KEYS.CUSTOM_SPOTS}_${gardenId}`, JSON.stringify(spots));
    } catch (e) {
      console.error('Error saving custom spot measurements', e);
    }
  },

  addCustomSpotMeasurement(gardenId: string, spot: SpotMeasurement): void {
    const existing = this.getCustomSpotMeasurements(gardenId);
    const updated = [spot, ...existing];
    this.saveCustomSpotMeasurements(gardenId, updated);
  },

  getDeletedSpotIds(gardenId: string): string[] {
    try {
      const data = gardenStorage.getItem(`${STORAGE_KEYS.DELETED_SPOTS}_${gardenId}`);
      if (data) {
        return JSON.parse(data);
      }
    } catch (e) {
      console.error('Error reading deleted spot ids', e);
    }
    return [];
  },

  saveDeletedSpotIds(gardenId: string, ids: string[]): void {
    try {
      gardenStorage.setItem(`${STORAGE_KEYS.DELETED_SPOTS}_${gardenId}`, JSON.stringify(ids));
    } catch (e) {
      console.error('Error saving deleted spot ids', e);
    }
  },

  addDeletedSpotId(gardenId: string, id: string): void {
    const existing = this.getDeletedSpotIds(gardenId);
    if (!existing.includes(id)) {
      this.saveDeletedSpotIds(gardenId, [...existing, id]);
    }
  }
};
