import test from 'node:test';
import assert from 'node:assert/strict';
import {retrieveUsageKnowledge,localUsageAnswer} from '../src/services/usageKnowledge';
import {serializeAssistantPrompt} from '../src/services/assistantConversation';
import {createGroqFailover} from '../server/groqFailover';
import {sendGardenCRSMessage} from '../src/services/aiService';
import {DEFAULT_GARDEN} from '../src/services/demoDataService';
test('product usage retrieves sources and puts them in the AI prompt',()=>{
 const question='cách sử dụng sản phẩm';
 assert.equal(retrieveUsageKnowledge(question)[0]?.title,'Cách sử dụng sản phẩm');
 assert.match(localUsageAnswer(question)??'',/Chọn hoặc tạo vườn/);
 const prompt=JSON.parse(serializeAssistantPrompt({question,context:{}}));
 assert.equal(prompt.usageKnowledge[0].title,'Cách sử dụng sản phẩm');
});
test('slow AI returns a local usage answer within thirteen seconds',async()=>{
 const store=new Map<string,string>();Object.assign(globalThis,{localStorage:{getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>store.set(k,v)},window:Object.assign(new EventTarget(),{setTimeout,clearTimeout,location:{hostname:'127.0.0.1'}})});
 const previous=globalThis.fetch;globalThis.fetch=async()=>new Promise<Response>(resolve=>setTimeout(()=>resolve(new Response(JSON.stringify({text:'trễ'}))),15000));
 try{const start=Date.now();const answer=await sendGardenCRSMessage('cách sử dụng sản phẩm',[],{...DEFAULT_GARDEN,id:'usage-fixture'});assert.ok(Date.now()-start<13000);assert.match(answer,/Chọn hoặc tạo vườn/);}finally{globalThis.fetch=previous;}
});
test('product usage stays a step-by-step guide when AI answers off-topic',async()=>{
 const store=new Map<string,string>();Object.assign(globalThis,{localStorage:{getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>store.set(k,v)},window:Object.assign(new EventTarget(),{setTimeout,clearTimeout,location:{hostname:'127.0.0.1'}})});
 const previous=globalThis.fetch;globalThis.fetch=async()=>new Response(JSON.stringify({text:'Hãy bón vôi theo nhãn.'}),{status:200,headers:{'Content-Type':'application/json'}});
 try{const answer=await sendGardenCRSMessage('cách sử dụng sản phẩm',[],{...DEFAULT_GARDEN,id:'usage-fixture'});assert.match(answer,/Chọn hoặc tạo vườn/);assert.doesNotMatch(answer,/Hãy bón vôi theo nhãn/);}finally{globalThis.fetch=previous;}
});
test('server budget bounds an upstream that ignores abort',async()=>{
 const never:typeof fetch=()=>new Promise<Response>(()=>{});
 const start=Date.now();await assert.rejects(()=>createGroqFailover({fetch:never,budgetMs:60})(['a','b'],'fake','s','p'),/BUDGET/);
 assert.ok(Date.now()-start<1000);
});
