import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {createServer} from 'node:http';
import {createChatRequestGuard,chatBodyErrorHandler} from '../server/chatRequestGuard';

async function fixture(run:(url:string,calls:()=>number)=>Promise<void>,options:Parameters<typeof createChatRequestGuard>[0]={}) {
 const app=express();let upstream=0;
 app.use(express.json({limit:'64kb'}));app.use('/api/chat',chatBodyErrorHandler);
 app.post('/api/chat',createChatRequestGuard(options),(_req,res)=>{upstream++;res.json({text:'test only'});});
 const server=createServer(app);await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));
 try{await run(`http://127.0.0.1:${(server.address() as {port:number}).port}`,()=>upstream);}finally{await new Promise<void>(r=>server.close(()=>r()));}
}
const post=(url:string,body:unknown,headers:Record<string,string>={})=>fetch(url+'/api/chat',{method:'POST',headers:{'Content-Type':'application/json',...headers},body:typeof body==='string'?body:JSON.stringify(body)});

test('chat schema rejects malformed payloads before upstream; valid purposes work',async()=>{
 await fixture(async(url,calls)=>{
  const invalid=[null,[],{}, {prompt:12},{prompt:''},{prompt:'   '},{prompt:'x',purpose:'admin'},{prompt:'x',purpose:12},{prompt:'x',extra:'ignored?'},{prompt:'x'.repeat(24001)}];
  for(const value of invalid){const r=await post(url,JSON.stringify(value));assert.ok([400,413].includes(r.status),String(r.status));}
  assert.equal((await post(url,'{broken')).status,400);
  assert.equal((await post(url,{prompt:'x'}, {'Content-Type':'text/plain'})).status,415);
  assert.equal((await post(url,JSON.stringify({prompt:'x'.repeat(70000)}))).status,413);
  assert.equal(calls(),0);
  for(const purpose of ['chat','analysis','care_entry'])assert.equal((await post(url,{prompt:'Cách đo đất?',purpose})).status,200);
  assert.equal((await post(url,{prompt:'Cách đo đất?'})).status,200);assert.equal(calls(),4);
 },{maxRequests:1000});
});

test('all 100 requests over limit are blocked; X-Forwarded-For cannot bypass; window resets',async()=>{
 let now=1000;
 await fixture(async(url,calls)=>{
  for(let i=0;i<10;i++)assert.equal((await post(url,{prompt:'hello'})).status,200);
  const blocked=await Promise.all(Array.from({length:100},(_,i)=>post(url,{prompt:'hello'},{'X-Forwarded-For':`192.0.2.${i}`})));
  assert.equal(blocked.filter(r=>r.status===429).length,100);assert.ok(blocked.every(r=>Number(r.headers.get('retry-after'))>0));assert.equal(calls(),10);
  now+=60000;assert.equal((await post(url,{prompt:'hello'})).status,200);assert.equal(calls(),11);
 },{maxRequests:10,windowMs:60000,now:()=>now});
});

test('invalid attempts also consume the rate budget',async()=>{
 await fixture(async(url,calls)=>{assert.equal((await post(url,{prompt:4})).status,400);assert.equal((await post(url,{prompt:'ok'})).status,429);assert.equal(calls(),0);},{maxRequests:1});
});

test('in-flight limit rejects excess and releases capacity when response closes',async()=>{
 const app=express();app.use(express.json());const held:express.Response[]=[];
 app.post('/api/chat',createChatRequestGuard({maxConcurrent:2,maxRequests:100}),(_req,res)=>held.push(res));
 const server=createServer(app);await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));
 const url=`http://127.0.0.1:${(server.address() as {port:number}).port}`;
 try{
  const first=post(url,{prompt:'a'}),second=post(url,{prompt:'b'});
  for(let i=0;i<100&&held.length<2;i++)await new Promise(r=>setTimeout(r,5));assert.equal(held.length,2);
  assert.equal((await post(url,{prompt:'c'})).status,429);held.splice(0).forEach(r=>r.json({text:'done'}));await Promise.all([first,second]);
  const third=post(url,{prompt:'d'});for(let i=0;i<100&&held.length<1;i++)await new Promise(r=>setTimeout(r,5));assert.equal(held.length,1);held[0].json({text:'done'});assert.equal((await third).status,200);
 }finally{held.forEach(r=>r.end());await new Promise<void>(r=>server.close(()=>r()));}
});
