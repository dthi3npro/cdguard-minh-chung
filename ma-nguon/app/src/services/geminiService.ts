import type { Garden, ChatMessage } from '../types';
import {Capacitor,CapacitorHttp} from '@capacitor/core';
import { buildGeminiContext } from './geminiContext';
import type { SoilRuleAnalysis } from './soilRuleAnalysis';
import { enforceLimeAdvice } from './limeAdviceGuard';
import { enforcePendingCrs } from './pendingCrsGuard';
import type { CdResearchResult } from '../utils/cdResearchModel';
import {buildChatContext,type ChatContext} from './chatContextBuilder';
import {injectChatContext,groundedAnswerAllowed} from './chatGrounding';
import {chatSafetyGate} from './chatSafetyGate';
import {createAndroidClassicChat} from './androidClassicChat';

const DEFAULT_AI_API_BASE_URL = 'https://cdguard-ai-groq.thenpc47.chatgpt.site';
const HEALTH_TIMEOUT_MS = 1800;
const CHAT_TIMEOUT_MS = 12000;
const ANALYSIS_TIMEOUT_MS = 27000;
const askAndroidClassic=createAndroidClassicChat(options=>CapacitorHttp.request(options));
export type AIPurpose = 'chat' | 'analysis' | 'care_entry';
const HEALTHY_CACHE_MS = 60000;
const UNAVAILABLE_CACHE_MS = 30000;
let availableUntil = 0;
let hostedAvailable = false;
let pendingHealthCheck: Promise<boolean> | null = null;
let chatRateLimitedUntil=0;

export function apiBaseUrl(): string {
  const localServer=!Capacitor.isNativePlatform()&&typeof window!=='undefined'&&['localhost','127.0.0.1','[::1]'].includes(window.location?.hostname);
  return (import.meta.env?.VITE_AI_API_BASE_URL || (localServer?'':DEFAULT_AI_API_BASE_URL)).replace(/\/$/, '');
}

async function requestHostedAI(path:'/api/health'|'/api/chat',signal:AbortSignal,timeoutMs:number,data?:{prompt:string;purpose:AIPurpose}){
  const url=apiBaseUrl()+path;
  const method=data?'POST':'GET',headers=data?{'Content-Type':'application/json'}:undefined;
  if(Capacitor.isNativePlatform()){
    // Android's WebView reports localhost; native HTTP only handles these API calls.
    const response=await CapacitorHttp.request({url,method,headers:{...headers,Origin:window.location.origin},data,responseType:'json',
      connectTimeout:timeoutMs,readTimeout:timeoutMs,disableRedirects:true});
    const retryAfter=Object.entries(response.headers??{}).find(([name])=>name.toLowerCase()==='retry-after')?.[1];
    return {status:response.status,json:response.data,retryAfter};
  }
  const response=await fetch(url,data?{method,signal,headers,body:JSON.stringify(data)}:{signal,cache:'no-store'});
  return {status:response.status,json:await response.json().catch(()=>null),retryAfter:response.headers.get('retry-after')};
}

function rememberAvailability(available: boolean): boolean {
  hostedAvailable = available;
  availableUntil = Date.now() + (available ? HEALTHY_CACHE_MS : UNAVAILABLE_CACHE_MS);
  return available;
}

async function canUseHostedAI(): Promise<boolean> {
  if (Date.now() < availableUntil) return hostedAvailable;
  if (pendingHealthCheck) return pendingHealthCheck;
  pendingHealthCheck = (async () => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), HEALTH_TIMEOUT_MS);
    try {
      const {status,json}=await requestHostedAI('/api/health',controller.signal,HEALTH_TIMEOUT_MS);
      return rememberAvailability(status===200&&json?.aiConfigured===true);
    } catch {
      return rememberAvailability(false);
    } finally {
      window.clearTimeout(timeout);
    }
  })();
  try { return await pendingHealthCheck; }
  finally { pendingHealthCheck = null; }
}

export async function askHostedAIDirect(prompt: string, purpose: AIPurpose, crsResult?: CdResearchResult | null, gardenMean?: number | null, context?:ChatContext): Promise<string> {
  let question='';
  if(context){try{question=JSON.parse(prompt).question||'';}catch{/* Legacy non-JSON prompts remain bounded. */}
    if(chatSafetyGate(question).state!=='allow'||context.app.scopeError)throw new Error('CHAT_SCOPE_OR_SAFETY_REFUSAL');
    if(context.app.online===false)throw new Error('CHAT_OFFLINE');
    prompt=injectChatContext(prompt,context);
  }
  const controller = new AbortController();
  const timeoutMs=purpose==='analysis'?ANALYSIS_TIMEOUT_MS:CHAT_TIMEOUT_MS;
  let timeout:number;
  const deadline=new Promise<never>((_,reject)=>{timeout=window.setTimeout(()=>{controller.abort();reject(new Error('AI_TIMEOUT'));},timeoutMs);});
  const execute=async()=>{
    const fallback=purpose==='chat'&&context&&Capacitor.getPlatform()==='android'?context:null;
    const checked=(text:string)=>{
      if(!text)throw new Error('EMPTY_RESPONSE');
      if(context&&!groundedAnswerAllowed(text,context,question))throw new Error('CHAT_UNGROUNDED_RESPONSE');
      return text;
    };
    let text:string;
    try{
      if(purpose==='chat'&&Date.now()<chatRateLimitedUntil)throw new Error('AI_PROVIDER_RATE_LIMIT');
      const {status,json,retryAfter}=await requestHostedAI('/api/chat',controller.signal,fallback?5200:timeoutMs,{prompt,purpose});
      if(purpose==='chat'&&status===429&&retryAfter){
        const seconds=Number(retryAfter);
        if(Number.isFinite(seconds)&&seconds>0)chatRateLimitedUntil=Date.now()+Math.min(seconds,60)*1000;
      }
      if (status<200||status>=300) throw new Error(typeof json?.code==='string'?json.code:`AI_HTTP_${status}`);
      text=checked(typeof json?.text==='string'?json.text.trim():'');
    }catch(error){
      if(!fallback)throw error;
      text=checked(await askAndroidClassic(question,fallback,controller.signal));
    }
    return purpose === 'care_entry' ? text : enforcePendingCrs(enforceLimeAdvice(text), crsResult, gardenMean,context?.tree??undefined);
  };
  try { return await Promise.race([execute(),deadline]); } catch (error) {
    rememberAvailability(false);
    throw error;
  } finally {
    window.clearTimeout(timeout!);
  }
}

export async function askHostedAI(message: string, history: ChatMessage[], garden: Garden, scopedSoil?: SoilRuleAnalysis, purpose: AIPurpose = 'chat'): Promise<string | null> {
  if(chatSafetyGate(message).state!=='allow')return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  if (!await canUseHostedAI()) return null;
  const prompt = buildGeminiContext(message, history, garden, scopedSoil);
  const context=buildChatContext(garden,{treeId:scopedSoil?.scope?.treeId});
  const answer = await askHostedAIDirect(prompt, purpose, scopedSoil?.phIndex?.analysis,undefined,context);
  const disclaimer = 'Thông tin tham khảo, nên hỏi cán bộ khuyến nông.';
  return answer.includes(disclaimer) ? answer : `${answer}\n\n${disclaimer}`;
}
