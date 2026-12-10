import test from 'node:test';
import assert from 'node:assert/strict';
import {createGroqFailover} from '../server/groqFailover';
function mock(statuses:number[]){const calls:string[]=[]; const fake:typeof fetch=async(_url,init)=>{calls.push(JSON.parse(String(init?.body)).model);const status=statuses.shift()??200;return new Response(JSON.stringify(status===200?{choices:[{message:{content:'OK'}}]}:{error:{code:'model_not_found'}}),{status});};return {calls,fake};}
for(const status of [429,403,404,400,503])test(`${status} switches model`,async()=>{const {fake,calls}=mock([status,200]);const run=createGroqFailover({fetch:fake,now:()=>0});assert.equal((await run(['a','b'],'key','system','hi')).model,'b');assert.deepEqual(calls,['a','b']);});
test('Groq token-per-minute request limit tries another model with short completions',async()=>{
 const models=['openai/gpt-oss-120b','openai/gpt-oss-20b'];
 const sent:Array<{model:string;max_completion_tokens:number;reasoning_effort?:string}>=[];
 const fake:typeof fetch=async(_url,init)=>{
  sent.push(JSON.parse(String(init?.body)));
  return sent.length===1?new Response('{"error":{"code":"rate_limit_exceeded"}}',{status:413})
   :new Response('{"choices":[{"message":{"content":"OK"}}]}');
 };
 assert.equal((await createGroqFailover({fetch:fake})(models,'key','system','question')).model,models[1]);
 assert.ok(sent.every(s=>s.max_completion_tokens<=1100&&s.reasoning_effort==='low'));
});
test('401 stops without trying another model',async()=>{const {fake,calls}=mock([401,200]);const run=createGroqFailover({fetch:fake});await assert.rejects(()=>run(['a','b'],'key','s','p'));assert.deepEqual(calls,['a']);});
test('all failures report error',async()=>{const {fake}=mock([429,503,503]);await assert.rejects(()=>createGroqFailover({fetch:fake})(['a','b'],'key','s','p'));});
test('one transient failure is retried after other models have been tried',async()=>{
 const {fake,calls}=mock([503,503,200]);
 assert.equal((await createGroqFailover({fetch:fake})(['a','b'],'key','s','p')).model,'a');
 assert.deepEqual(calls,['a','b','a']);
});
test('a short provider cooldown can recover within the same chat request',async()=>{
 let calls=0;
 const fake:typeof fetch=async()=>++calls===1?new Response(null,{status:429,headers:{'retry-after':'1'}}):
  Response.json({choices:[{message:{content:'OK'}}]});
 assert.equal((await createGroqFailover({fetch:fake})(['a'],'key','s','p')).text,'OK');
 assert.equal(calls,2);
});
test('chat sends new work to the other model when the primary reports low token headroom',async()=>{
 const calls:string[]=[];
 const fake:typeof fetch=async(_url,init)=>{
  calls.push(JSON.parse(String(init?.body)).model);
  return Response.json({choices:[{message:{content:'OK'}}]},{headers:{'x-ratelimit-remaining-tokens':calls.length===1?'50':'7000'}});
 };
 const run=createGroqFailover({fetch:fake,maxTokens:360,now:()=>1000});
 await run(['a','b'],'key','s','p');
 await run(['a','b'],'key','s','p');
 assert.deepEqual(calls,['a','b']);
});
for(const body of ['{"choices":[]}', '<html>unexpected response</html>'])test('HTTP 200 without usable text switches model',async()=>{
 let count=0;
 const fake:typeof fetch=async()=>new Response(++count===1?body:'{"choices":[{"message":{"content":"OK"}}]}');
 const result=await createGroqFailover({fetch:fake})(['a','b'],'key','s','p');
 assert.equal(result.model,'b');
 assert.equal(result.text,'OK');
});
test('429 cooldown skips model until 60 seconds have elapsed',async()=>{let now=0;const {fake,calls}=mock([429,200,200,200]);const run=createGroqFailover({fetch:fake,now:()=>now});await run(['a','b'],'key','s','p');await run(['a','b'],'key','s','p');now=60000;await run(['a','b'],'key','s','p');assert.deepEqual(calls,['a','b','b','a']);});
test('timeout switches model; unrelated 400 stops',async()=>{let calls=0;const fake:typeof fetch=async()=>{if(++calls===1)throw new DOMException('timed out','TimeoutError');return new Response(JSON.stringify({choices:[{message:{content:'OK'}}]}));};assert.equal((await createGroqFailover({fetch:fake})(['a','b'],'key','s','p')).model,'b');calls=0;const bad:typeof fetch=async()=>{calls++;return new Response(JSON.stringify({error:{code:'invalid_request'}}),{status:400});};await assert.rejects(()=>createGroqFailover({fetch:bad})(['a','b'],'key','s','p'));assert.equal(calls,1);});
