import test from 'node:test';
import assert from 'node:assert/strict';
import {createOnlineChat} from '../server/onlineChat';
import {createGroqFailover} from '../server/groqFailover';

const groq={key:'test-groq',models:['test-groq-model']};
const pollinations={key:'test-pollinations',model:'openai/gpt-6-luna'};

test('Groq rate limit honors the provider retry time and reports the actual reason',async()=>{
 let now=1000,calls=0;
 const run=createGroqFailover({now:()=>now,fetch:async()=>{
  calls++;
  return calls===1?new Response(null,{status:429,headers:{'retry-after':'2'}}):
   Response.json({choices:[{message:{content:'Hồ sơ cây'}}]});
 }});
 await assert.rejects(run(['model'],'key','system','question'),{message:'GROQ_RATE_LIMIT'});
 now+=2001;
 assert.equal((await run(['model'],'key','system','question')).text,'Hồ sơ cây');
});

test('healthy Groq does not spend Pollinations credits',async()=>{
 const hosts:string[]=[];
 const fake:typeof fetch=async(url)=>{
  hosts.push(new URL(String(url)).hostname);
  return Response.json({choices:[{message:{content:'Trả lời từ Groq'}}]});
 };
 const chat=createOnlineChat({groq,pollinations,fetch:fake});
 const answer=await chat('chat','system','Hỏi về pH');
 assert.equal(answer.provider,'groq');
 assert.deepEqual(hosts,['api.groq.com']);
});

test('after Groq quota failure, Pollinations receives the same scoped prompt and its own credential',async()=>{
 const fake:typeof fetch=async(url,init)=>{
  if(String(url).includes('api.groq.com'))return new Response(null,{status:429});
  assert.equal(url,'https://gen.pollinations.ai/v1/chat/completions');
  assert.equal(new Headers(init?.headers).get('authorization'),'Bearer test-pollinations');
  const payload=JSON.parse(String(init?.body));
  assert.equal(payload.model,'openai/gpt-6-luna');
  assert.deepEqual(payload.messages,[{role:'system',content:'system'},{role:'user',content:'Cây 03, góc 2'}]);
  assert.ok(init?.signal);
  return Response.json({model:payload.model,choices:[{message:{content:'  pH phản ánh độ chua của đất.  '}}]});
 };
 const chat=createOnlineChat({groq,pollinations,fetch:fake});
 assert.deepEqual(await chat('chat','system','Cây 03, góc 2'),{
  provider:'pollinations',model:'openai/gpt-6-luna',text:'pH phản ánh độ chua của đất.'
 });
});

test('Pollinations is not used for journal extraction or when a fallback credential is missing',async()=>{
 const hosts:string[]=[];
 const fake:typeof fetch=async(url)=>{
  hosts.push(new URL(String(url)).hostname);
  return new Response(null,{status:503});
 };
 await assert.rejects(createOnlineChat({groq,pollinations,fetch:fake})('care_entry','system','entry'));
 await assert.rejects(createOnlineChat({groq,fetch:fake})('chat','system','question'));
 assert.ok(hosts.length>=2);
 assert.ok(hosts.every(host=>host==='api.groq.com'));
});

for(const status of [401,402,429,200])test(`Pollinations rejects HTTP ${status} without usable text`,async()=>{
 const fake:typeof fetch=async()=>Response.json({choices:[{message:{content:'  '}}]},{status});
 const chat=createOnlineChat({pollinations,fetch:fake});
 await assert.rejects(chat('chat','system','question'));
});
