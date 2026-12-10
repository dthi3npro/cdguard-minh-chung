import {getAuth} from 'firebase/auth';
import {getMessaging,getToken,deleteToken,isSupported} from 'firebase/messaging';
import {ensureFirebaseIdentity,authenticatedDatabaseUrl,measurementDatabaseUrl} from './firebaseService';
import {firebaseKey} from '../data/firebaseRepository';
import type {GardenAlert,CareEvent} from '../alerts/types';
const ENABLED='cdguard-f2-notifications-enabled';
async function request(path:string,body?:unknown) {
  const uid=await ensureFirebaseIdentity(),token=await getAuth().currentUser?.getIdToken();
  if(!uid||!token)throw new Error('Hãy đăng nhập để đăng ký nhận nhắc.');
  const r=await fetch(path,{method:body?'POST':'GET',headers:{Authorization:`Bearer ${token}`,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw new Error('Máy chủ thông báo chưa được cấu hình hoặc chưa xác nhận quyền truy cập.');return r.json();
}
export async function enableGardenNotifications() {
  const status=await request('/api/notifications/status');
  if(!status.enabled||!status.vapidPublicKey)throw new Error('Chưa cấu hình kênh thông báo trên máy chủ. Cảnh báo trong app vẫn dùng được.');
  if(!('Notification' in window)||!('serviceWorker' in navigator)||!await isSupported())throw new Error('Trình duyệt này chưa hỗ trợ thông báo đẩy.');
  if(await Notification.requestPermission()!=='granted')throw new Error('Chưa cho phép thông báo. Bạn vẫn xem cảnh báo ngay trong app.');
  const registration=await navigator.serviceWorker.register('/sw.js');
  const token=await getToken(getMessaging(),{vapidKey:status.vapidPublicKey,serviceWorkerRegistration:registration});
  await request('/api/notifications/register',{token});localStorage.setItem(ENABLED,'yes');
}
export async function disableGardenNotifications() {
  localStorage.removeItem(ENABLED);if(await isSupported())await deleteToken(getMessaging());
}
export const notificationsEnabled=()=>{try{return localStorage.getItem(ENABLED)==='yes';}catch{return false;}};
async function hash(value:string){const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));return Array.from(new Uint8Array(digest)).map(v=>v.toString(16).padStart(2,'0')).join('');}
/** Explicit opt-in only; errors are surfaced to the UI, never called by pure alert evaluation. */
export async function syncAndNotifyGardenAlert(alert:GardenAlert,events:CareEvent[]) {
  if(!notificationsEnabled()||alert.status!=='mo'||alert.level!=='canh_bao')return;
  const uid=await ensureFirebaseIdentity(),gardenId=firebaseKey(alert.scope.gardenId),alertKey=await hash(alert.id);
  const persist=async(path:string,value:unknown)=>{const url=await authenticatedDatabaseUrl(`${measurementDatabaseUrl.replace(/\/$/,'')}${path}.json`);const r=await fetch(url,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(value),signal:AbortSignal.timeout(10000)});if(!r.ok)throw new Error('Chưa đồng bộ được cảnh báo để gửi nhắc; bản trên máy vẫn giữ.');};
  await persist(`/users/${uid}/garden_alerts/${gardenId}/${alertKey}`,{...alert,scope:{...alert.scope,gardenId}});
  for(const event of events.filter(e=>e.gardenId===alert.scope.gardenId))await persist(`/users/${uid}/care_events/${gardenId}/${await hash(event.id)}`,{...event,gardenId});
  return request('/api/notifications/garden-alert',{gardenId,alertKey});
}
