import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_GARDEN} from '../src/services/demoDataService';
import {sendGardenCRSMessage,sendGardenCareMessage} from '../src/services/aiService';

test('greetings respond locally for both garden assistants without data or API',async()=>{
 const store=new Map<string,string>();Object.assign(globalThis,{localStorage:{getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>store.set(k,v),removeItem:(k:string)=>store.delete(k)},window:Object.assign(new EventTarget(),{setTimeout,clearTimeout,location:{hostname:'127.0.0.1'}})});
 const previous=globalThis.fetch;
 try{
  for(const send of [sendGardenCRSMessage,sendGardenCareMessage]){
   let calls=0;const phases:string[]=[];
   globalThis.fetch=async(url)=>{calls++;assert.equal(url,'/api/chat');return new Response(JSON.stringify({text:'Chào bạn, bạn muốn kiểm tra đất hay việc chăm sóc hôm nay?'}),{status:200});};
   const answer=await send('hello bro 👋',[],{...DEFAULT_GARDEN,id:'api-greeting'},p=>phases.push(p));
   assert.equal(calls,0);assert.deepEqual(phases,['local']);assert.match(answer,/Chào bạn/);
   assert.doesNotMatch(answer,/Sa cấu|Tham khảo thêm|ngoài phạm vi/);
   assert.match(await send('cảm ơn bro',[],DEFAULT_GARDEN),/^Không có gì/);
   assert.match(await send('hello bro, nấu phở thế nào?',[],DEFAULT_GARDEN),/ngoài phạm vi/);
   globalThis.fetch=async()=>{throw Error('offline');};const offline:string[]=[];
   const fallback=await send('hello',[],{...DEFAULT_GARDEN,id:'api-greeting'},p=>offline.push(p));
   assert.deepEqual(offline,['local']);assert.match(fallback,/Chào bạn/);
  }
 }finally{globalThis.fetch=previous;}
});
