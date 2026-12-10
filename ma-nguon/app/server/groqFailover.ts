import {setTimeout as delay} from 'node:timers/promises';

type Dependencies={fetch?:typeof fetch;now?:()=>number;timeoutMs?:number;budgetMs?:number;maxTokens?:number};

export class GroqRateLimitError extends Error {
 constructor(readonly retryAfterSeconds:number){super('GROQ_RATE_LIMIT');}
}
export function createGroqFailover(deps:Dependencies={}){
 const cooldown=new Map<string,number>(),clock=deps.now??Date.now,request=deps.fetch??fetch;
 const lowHeadroomUntil=new Map<string,number>();
 return async (models:string[],key:string,system:string,prompt:string)=>{
  const abort=new AbortController();
  const budget=deps.budgetMs??10000;
  let timer:ReturnType<typeof setTimeout>;
  const timeout=new Promise<never>((_,reject)=>{timer=setTimeout(()=>{abort.abort();reject(new Error('GROQ_BUDGET_EXCEEDED'));},budget);});
  const execute=async()=>{
  const deadline=clock()+budget;
  const ordered=[...models].sort((a,b)=>Number((lowHeadroomUntil.get(a)??0)>clock())-Number((lowHeadroomUntil.get(b)??0)>clock()));
  const retryable=new Map<string,number>();
  let retryAt=Infinity;
  const attempt=async(model:string)=>{
   const remaining=deadline-clock();if(remaining<=0||abort.signal.aborted)return;
   let response:Response;
   const body={model,messages:[{role:'system',content:system},{role:'user',content:prompt}],temperature:0.35,
    max_completion_tokens:deps.maxTokens??1100,...(model.startsWith('openai/gpt-oss-')?{reasoning_effort:'low'}:{})};
   try {response=await request('https://api.groq.com/openai/v1/chat/completions',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.any([abort.signal,AbortSignal.timeout(Math.min(deps.timeoutMs??6000,remaining))])});}
   catch{retryable.set(model,clock()+300);return;}
   if(response.status===429){
    const header=response.headers.get('retry-after');
    const wait=header===null?NaN:/^\d+(?:\.\d+)?$/.test(header)?Number(header)*1000:Date.parse(header)-clock();
    const until=clock()+(Number.isFinite(wait)?Math.max(250,wait):60000);
    cooldown.set(model,until);retryable.set(model,until);return;
   }
   if(response.status===401)throw new Error('GROQ_UNAUTHORIZED');
   if(response.status>=500){retryable.set(model,clock()+300);return;}
   if(response.status===403||response.status===404)return;
   if(response.status===400||response.status===413){
    const detail=await response.json().catch(()=>null) as {error?:{code?:string}}|null;
    const code=detail?.error?.code;
    if(code==='model_not_found'||code==='model_decommissioned'||(response.status===413&&code==='rate_limit_exceeded'))return;
    throw new Error('GROQ_BAD_REQUEST');
   }
   if(!response.ok)throw new Error('GROQ_HTTP_ERROR');
   const payload=await response.json().catch(()=>null) as {choices?:Array<{message?:{content?:unknown}}> }|null;
   const content=payload?.choices?.[0]?.message?.content;
   const text=typeof content==='string'?content.trim():'';
   if(!text)return;
   const tokens=response.headers.get('x-ratelimit-remaining-tokens');
   if(deps.maxTokens!==undefined&&tokens!==null&&Number(tokens)<deps.maxTokens+Math.ceil((system.length+prompt.length)/3))
    lowHeadroomUntil.set(model,clock()+5000);
   else lowHeadroomUntil.delete(model);
   return {text,model};
  };
  for(const model of ordered){
   const limitedUntil=cooldown.get(model)??0;
   if(limitedUntil>clock()){retryable.set(model,limitedUntil);continue;}
   const result=await attempt(model);
   if(result)return result;
  }
  // Try another model first, then make at most one recovery attempt within the same deadline.
  const retry=[...retryable].sort((a,b)=>a[1]-b[1])[0];
  if(retry){
   const [model,at]=retry,wait=Math.max(0,at-clock());
   if(wait<=1200&&deadline-clock()>wait+650){
    await delay(wait,undefined,{signal:abort.signal});
    const result=(cooldown.get(model)??0)<=clock()?await attempt(model):undefined;
    if(result)return result;
   }
  }
  for(const model of ordered){
   const until=cooldown.get(model)??0;
   if(until>clock())retryAt=Math.min(retryAt,until);
  }
  if(Number.isFinite(retryAt))throw new GroqRateLimitError(Math.max(1,Math.ceil((retryAt-clock())/1000)));
  throw new Error('GROQ_MODELS_UNAVAILABLE');
  };
  try{return await Promise.race([execute(),timeout]);}finally{clearTimeout(timer!);abort.abort();}
 };
}
