import {createGroqFailover} from './groqFailover';

type ChatPurpose='chat'|'analysis'|'care_entry';
interface Providers {
 groq?:{key:string;models:string[]};
 pollinations?:{key:string;model:string};
 fetch?:typeof fetch;
}

export function createOnlineChat({groq,pollinations,fetch:request=fetch}:Providers){
 const runGroq=createGroqFailover({fetch:request});
 // Chat needs a short response and reserves time for a configured backup.
 const runGroqChat=createGroqFailover({fetch:request,maxTokens:360,budgetMs:pollinations?6200:10000});

 return async (purpose:ChatPurpose,system:string,prompt:string)=>{
  const backup=purpose==='chat'?pollinations:undefined;
  if(groq){
   try{
    const run=purpose==='chat'?runGroqChat:runGroq;
    return {...await run(groq.models,groq.key,system,prompt),provider:'groq' as const};
   }catch(error){if(!backup)throw error;}
  }
  if(!backup)throw new Error('AI_NOT_CONFIGURED');

  const {key,model}=backup;
  const response=await request('https://gen.pollinations.ai/v1/chat/completions',{
   method:'POST',redirect:'error',
   headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},
   body:JSON.stringify({model,messages:[{role:'system',content:system},{role:'user',content:prompt}],
    max_completion_tokens:1000,...(model==='openai/gpt-6-luna'?{reasoning_effort:'none'}:{})}),
   signal:AbortSignal.timeout(groq?4800:10500),
  });
  if(!response.ok)throw new Error(`POLLINATIONS_HTTP_${response.status}`);
  const payload=await response.json().catch(()=>null) as {choices?:Array<{message?:{content?:unknown}}> }|null;
  const content=payload?.choices?.[0]?.message?.content;
  const text=typeof content==='string'?content.trim():'';
  if(!text)throw new Error('POLLINATIONS_EMPTY_RESPONSE');
  return {text,model,provider:'pollinations' as const};
 };
}
