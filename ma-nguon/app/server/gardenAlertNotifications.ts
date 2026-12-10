import {createHash} from 'node:crypto';
import type {Express} from 'express';
import {ALERT_CONFIG,ruleReady} from '../src/alerts/config';
import {validGardenAlert,validCareEvent,toAlertReading,uniqueReadings} from '../src/alerts/adapters';
import {evaluateAlerts} from '../src/alerts/evaluateAlerts';
import {reconcileAlerts} from '../src/alerts/aggregate';
import type {GardenAlert,CareEvent,CareProfile} from '../src/alerts/types';

export interface NotificationDependencies {
  authenticate:(bearer:string)=>Promise<string>;
  ownedAlert:(uid:string,gardenId:string,key:string)=>Promise<GardenAlert|null>;
  targets:(uid:string)=>Promise<string[]>;
  claim:(uid:string,gardenId:string,day:string)=>Promise<boolean>;
  send:(token:string,title:string,body:string)=>Promise<void>;
}
export async function dispatchGardenNotification(deps:NotificationDependencies,uid:string,gardenId:string,key:string,now=Date.now()) {
  const alert=await deps.ownedAlert(uid,gardenId,key);
  if(!alert||!validGardenAlert(alert)||safeKey(alert.scope.gardenId)!==gardenId||alert.status!=='mo'||alert.level!=='canh_bao'
    ||!ALERT_CONFIG.rules.some(r=>r.id===alert.ruleId&&ruleReady(r)))return {sent:0,reason:'not_eligible'};
  const targets=await deps.targets(uid);if(!targets.length)return {sent:0,reason:'no_targets'};
  const day=new Date(now).toLocaleDateString('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'});
  if(!await deps.claim(uid,gardenId,day))return {sent:0,reason:'daily_limit'};
  const result=await Promise.allSettled(targets.map(token=>deps.send(token,'CDGuard · kiểm tra vườn',alert.message)));
  return {sent:result.filter(r=>r.status==='fulfilled').length,reason:result.some(r=>r.status==='fulfilled')?'sent':'provider_failed'};
}
const hash=(s:string)=>createHash('sha256').update(s).digest('hex');
const safeKey=(s:string)=>s.replace(/[.#$/\[\]]/g,'_');
const keyPattern=/^[A-Za-z0-9_-]{1,300}$/;
function config() {
  const url=process.env.F2_DATABASE_URL||'',project=process.env.F2_PROJECT_ID||'',access=process.env.F2_SERVER_ACCESS_TOKEN||'',authKey=process.env.F2_AUTH_API_KEY||'',vapid=process.env.F2_VAPID_PUBLIC_KEY||'';
  let valid=false;try{const u=new URL(url);valid=u.protocol==='https:'&&/\.(firebaseio\.com|firebasedatabase\.app)$/.test(u.hostname);}catch{/* Disabled until configured. */}
  return {url:url.replace(/\/$/,''),project,access,authKey,vapid,enabled:valid&&!!project&&!!access&&!!authKey&&!!vapid};
}
async function adminRequest(path:string,init:RequestInit={}) {
  const c=config();if(!c.enabled)throw new Error('F2_NOT_CONFIGURED');
  return fetch(`${c.url}${path}.json`,{...init,headers:{Authorization:`Bearer ${c.access}`,'Content-Type':'application/json',...init.headers},signal:AbortSignal.timeout(10000)});
}
async function read<T>(path:string):Promise<T|null> {const r=await adminRequest(path);if(!r.ok)throw new Error('F2_DATABASE_UNAVAILABLE');return r.json();}
async function put(path:string,value:unknown) {const r=await adminRequest(path,{method:'PUT',body:JSON.stringify(value)});if(!r.ok)throw new Error('F2_DATABASE_WRITE_FAILED');}
async function owner(uid:string,gardenId:string) {if(!keyPattern.test(gardenId))return false;const g=await read<{ownerUid:string}>(`/gardens/${gardenId}`);return g?.ownerUid===uid;}
function dependencies():NotificationDependencies {return {
  async authenticate(bearer) {
    if(!bearer)throw new Error('UNAUTHORIZED');
    const c=config(),r=await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(c.authKey)}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken:bearer}),signal:AbortSignal.timeout(8000)});
    if(!r.ok)throw new Error('UNAUTHORIZED');const data=await r.json() as {users?:{localId:string}[]};
    const uid=data.users?.[0]?.localId;if(!uid||!keyPattern.test(uid))throw new Error('UNAUTHORIZED');return uid;
  },
  async ownedAlert(uid,gardenId,key) {if(!keyPattern.test(key)||!await owner(uid,gardenId))return null;const a=await read<GardenAlert>(`/users/${uid}/garden_alerts/${gardenId}/${key}`);return a?{...a,trigger:a.trigger||[],clearReadingIds:a.clearReadingIds||[]}:null;},
  async targets(uid) {const tokens=await read<Record<string,{token:string}>>(`/gardenAlertNotificationTokens/${uid}`);return Object.values(tokens||{}).map(v=>v.token).filter(v=>typeof v==='string');},
  async claim(uid,gardenId,day) {
    const path=`/gardenAlertNotificationDays/${uid}/${gardenId}_${day}`,r=await adminRequest(path,{headers:{'X-Firebase-ETag':'true'}});
    if(!r.ok)throw new Error('F2_CLAIM_READ_FAILED');const value=await r.json();if(value!==null)return false;
    const etag=r.headers.get('etag');if(!etag)throw new Error('F2_ETAG_REQUIRED');
    const saved=await adminRequest(path,{method:'PUT',headers:{'if-match':etag},body:JSON.stringify({claimedAt:Date.now()})});
    if(saved.status===412)return false;if(!saved.ok)throw new Error('F2_CLAIM_FAILED');return true;
  },
  async send(token,title,body) {
    const c=config(),r=await fetch(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(c.project)}/messages:send`,{method:'POST',headers:{Authorization:`Bearer ${c.access}`,'Content-Type':'application/json'},body:JSON.stringify({message:{token,webpush:{notification:{title,body,tag:'cdguard-garden-alert'},fcm_options:{link:process.env.F2_APP_URL||'https://cdguard-vuon.thenpc47.chatgpt.site/'}}}}),signal:AbortSignal.timeout(10000)});
    if(!r.ok)throw new Error('F2_PUSH_FAILED');
  }
};}
export function installGardenAlertNotifications(app:Express) {
  app.get('/api/notifications/status',(_req,res)=>{const c=config();res.json({enabled:c.enabled,...(c.enabled?{vapidPublicKey:c.vapid}:{})});});
  app.post('/api/notifications/register',async(req,res)=>{
    if(!config().enabled)return res.status(503).json({code:'F2_NOT_CONFIGURED'});
    try{
      const uid=await dependencies().authenticate((req.get('Authorization')||'').replace(/^Bearer /,''));
      const token=req.body?.token;if(typeof token!=='string'||token.length<20||token.length>4000)return res.status(400).json({code:'INVALID_TOKEN'});
      await put(`/gardenAlertNotificationTokens/${uid}/${hash(token)}`,{token,createdAt:Date.now()});return res.json({registered:true});
    }catch(error){return res.status((error as Error).message==='UNAUTHORIZED'?401:502).json({code:'REGISTRATION_FAILED'});}
  });
  app.post('/api/notifications/garden-alert',async(req,res)=>{
    if(!config().enabled)return res.status(503).json({code:'F2_NOT_CONFIGURED'});
    try{
      const deps=dependencies(),uid=await deps.authenticate((req.get('Authorization')||'').replace(/^Bearer /,''));
      const {gardenId,alertKey}=req.body||{};if(typeof gardenId!=='string'||typeof alertKey!=='string'||!keyPattern.test(gardenId)||!keyPattern.test(alertKey))return res.status(400).json({code:'INVALID_SCOPE'});
      return res.json(await dispatchGardenNotification(deps,uid,gardenId,alertKey));
    }catch(error){return res.status((error as Error).message==='UNAUTHORIZED'?401:502).json({code:'NOTIFICATION_FAILED'});}
  });
  // Opt-in server worker, independent of an open browser; never starts without backend credentials.
  if(config().enabled&&process.env.F2_BACKGROUND_ALERTS==='1') {
    let running=false;
    const scan=async()=>{if(running)return;running=true;try{await scanStoredGardenMeasurements();}catch{console.warn('[F2] Background scan failed; no success claimed.');}finally{running=false;}};
    const timer=setInterval(()=>void scan(),ALERT_CONFIG.policy.notificationPollSeconds*1000);timer.unref();
  }
}
export async function scanStoredGardenMeasurements() {
  const gardens=await read<Record<string,{ownerUid:string;careProfile?:CareProfile;limingHistory?:{status:string;appliedOn?:string;product?:string}}>>('/gardens');
  for(const [gardenKey,g] of Object.entries(gardens||{})) {
    if(!keyPattern.test(gardenKey)||!keyPattern.test(g.ownerUid))continue;
    const container=await read<Record<string,Record<string,Record<string,Record<string,unknown>>>>>(`/users/${g.ownerUid}/tree_measurements`);
    const raw=Object.values(container||{}).flatMap(trees=>Object.values(trees||{}).flatMap(records=>Object.values(records||{})));
    const rows=uniqueReadings(raw.filter(r=>typeof r.gardenId==='string'&&safeKey(r.gardenId)===gardenKey&&typeof r.id==='string'&&typeof r.timestamp==='number').map(r=>toAlertReading(r as Parameters<typeof toAlertReading>[0],'dS/m')),raw.find(r=>typeof r.gardenId==='string'&&safeKey(r.gardenId)===gardenKey)?.gardenId as string||gardenKey,Date.now());
    if(!rows.length)continue;
    const gardenId=rows[0].gardenId,now=Date.now();
    const storedEvents=await read<Record<string,CareEvent>>(`/users/${g.ownerUid}/care_events/${gardenKey}`);
    const events=Object.values(storedEvents||{}).filter(validCareEvent).filter(e=>safeKey(e.gardenId)===gardenKey).map(e=>({...e,gardenId}));
    const lime=g.limingHistory,at=Date.parse(`${lime?.appliedOn}T00:00:00+07:00`);
    if(lime?.status==='applied'&&Number.isFinite(at))events.push({id:`lime:${gardenKey}:${at}`,gardenId,type:'lime',precision:'day',occurredAt:at,createdAt:at,product:lime.product});
    const fertilizerLogs=await read<Record<string,{id:string;gardenId:string;spotId?:string;dateStr:string;productName:string}>>(`/fertilizerLogs/${gardenKey}`);
    for(const f of Object.values(fertilizerLogs||{})) {const t=Date.parse(`${f.dateStr}T00:00:00+07:00`);if(f.gardenId===gardenId&&Number.isFinite(t))events.push({id:`fert:${f.id}`,gardenId,treeId:f.spotId,type:'fertilizer',precision:'day',occurredAt:t,createdAt:t,product:f.productName});}
    const stored=await read<Record<string,GardenAlert>>(`/users/${g.ownerUid}/garden_alerts/${gardenKey}`),previous=Object.values(stored||{}).map(a=>({...a,trigger:a.trigger||[],clearReadingIds:a.clearReadingIds||[]})).filter(validGardenAlert);
    const targets=await dependencies().targets(g.ownerUid);if(!targets.length)continue;
    const grouped=new Map<string,typeof rows>();for(const r of rows){const key=r.treeId||'';grouped.set(key,[...(grouped.get(key)||[]),r]);}
    const trees=await read<Record<string,{careStage?:import('../src/alerts/types').CareStage}>>(`/trees/${gardenKey}`);
    const pending=[...grouped.values()].flatMap(group=>group.slice(-ALERT_CONFIG.policy.clearReadings-1));
    const evaluated=pending.map(r=>evaluateAlerts(r,rows,{gardenId,profile:g.careProfile||{},stage:r.treeId?trees?.[safeKey(r.treeId)]?.careStage:undefined,events,now}));
    const next=reconcileAlerts(previous,evaluated,now);
    for(const a of next) await put(`/users/${g.ownerUid}/garden_alerts/${gardenKey}/${hash(a.id)}`,{...a,scope:{...a.scope,gardenId:gardenKey}});
    const urgent=next.find(a=>a.status==='mo'&&a.level==='canh_bao');
    if(urgent)await dispatchGardenNotification(dependencies(),g.ownerUid,gardenKey,hash(urgent.id),now);
  }
}
