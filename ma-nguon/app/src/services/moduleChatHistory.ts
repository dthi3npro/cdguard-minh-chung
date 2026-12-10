import type { ChatMessage } from '../types';
import type { AssistantModule } from '../config/assistantModules';
import { localStorageService } from './localStorageService';

export function moduleChatAccount(): string {
  const profile = localStorageService.getUserProfile();
  return profile && !profile.isDemo ? profile.id : 'guest-device';
}
export function moduleChatScope(module: AssistantModule, gardenId: string, treeId?: string,measurementScope?:string) {
  const account = moduleChatAccount();
  if(measurementScope!==undefined)return `cdguard_module_chat_v2:${[account,module,gardenId,treeId??'@garden',measurementScope].map(encodeURIComponent).join(':')}`;
  return treeId ? `cdguard_module_chat_v1:${[account, module, gardenId, treeId].map(encodeURIComponent).join(':')}` : `cdguard_module_chat_v1:${[account,module,gardenId].map(encodeURIComponent).join(':')}:@garden`;
}

/** Decode only the module-history namespace; never accept an arbitrary storage key. */
export function parseModuleChatStorageKey(key: string) {
  const v2=key.startsWith('cdguard_module_chat_v2:');
  const prefix = v2?'cdguard_module_chat_v2:':'cdguard_module_chat_v1:';
  if (!key.startsWith(prefix) || key.length > 2500) return null;
  const segments = key.slice(prefix.length).split(':');
  const baseCount=v2?5:4;
  const archived = segments.length === baseCount+1 && segments[baseCount] === 'sessions';
  if (segments.length !== baseCount && !archived) return null;
  const parts = segments.slice(0, 4);
  try {
    const [account, module, gardenId, tree] = parts.map(decodeURIComponent);
    if (!account || !gardenId || !tree || !['crs', 'care'].includes(module)) return null;
    const measurementScope=v2?decodeURIComponent(segments[4]):null;
    if(v2&&!measurementScope)return null;
    return { account, module: module as AssistantModule, gardenId, treeId: tree === '@garden' ? null : tree, archived,measurementScope };
  } catch { return null; }
}
export function readModuleChat(key: string): ChatMessage[] {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(key) || '[]');
    if (!Array.isArray(data)) return [];
    return data.filter((m): m is ChatMessage => !!m && typeof m.id === 'string'
      && (m.sender === 'user' || m.sender === 'assistant') && typeof m.text === 'string'
      && typeof m.timestamp === 'number' && Number.isFinite(m.timestamp)).slice(-200);
  } catch { return []; }
}
export function saveModuleChat(key: string, messages: ChatMessage[]) {
  try { localStorage.setItem(key, JSON.stringify(messages.slice(-200))); return true; }
  catch { return false; }
}

export interface ModuleChatSession {id:string;title:string;savedAt:number;messages:ChatMessage[]}
/** Old snapshots remain viewable explicitly; they are never merged into active prompt history. */
export function readRelatedModuleChatSessions(key:string):ModuleChatSession[]{
 const current=parseModuleChatStorageKey(key);if(!current)return [];
 const sessions=[...readModuleChatSessions(key)];
 try{for(let i=0;i<localStorage.length;i++){
  const other=localStorage.key(i);if(!other||other===key||other===`${key}:sessions`)continue;
  const s=parseModuleChatStorageKey(other);
  if(!s||s.account!==current.account||s.module!==current.module||s.gardenId!==current.gardenId||s.treeId!==current.treeId)continue;
  if(s.archived){sessions.push(...readModuleChatSessions(other.slice(0,-9)));continue;}
  const messages=readModuleChat(other);if(messages.length)sessions.push({id:other,title:messages.find(m=>m.sender==='user')?.text.slice(0,100)||'Hội thoại trước',savedAt:messages.at(-1)!.timestamp,messages});
 }}catch{/* Keep available sessions if local enumeration is unavailable. */}
 return sessions.sort((a,b)=>b.savedAt-a.savedAt);
}
export function readModuleChatSessions(key:string):ModuleChatSession[]{
 try{const rows:unknown=JSON.parse(localStorage.getItem(`${key}:sessions`)||'[]');if(!Array.isArray(rows))return [];return rows.filter((r):r is ModuleChatSession=>!!r&&typeof r.id==='string'&&typeof r.title==='string'&&Number.isFinite(r.savedAt)&&Array.isArray(r.messages)&&r.messages.every((m:ChatMessage)=>m&&typeof m.id==='string'&&typeof m.text==='string'&&(m.sender==='user'||m.sender==='assistant')&&Number.isFinite(m.timestamp)));}catch{return [];}
}
export function archiveModuleChat(key:string,messages:ChatMessage[]){
 if(!messages.length)return true;
 try{const session:ModuleChatSession={id:crypto.randomUUID(),title:messages.find(m=>m.sender==='user')?.text.slice(0,100)||'Cuộc trò chuyện',savedAt:Date.now(),messages:messages.slice(-200)};localStorage.setItem(`${key}:sessions`,JSON.stringify([session,...readModuleChatSessions(key)]));return true;}catch{return false;}
}
