import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../public/sw.js',import.meta.url),'utf8');
function setup(){
 const handlers=new Map<string,(event:any)=>void>(),cached=new Map<string,Response>(),calls:{options:any}[]=[];
 const key=(input:any)=>new URL(typeof input==='string'?input:input.url,'https://fixture.test').href;
 let offline=false,html=false,quota=false;
 const cache={match:async(input:any)=>cached.get(key(input))?.clone(),put:async(input:any,response:Response)=>{if(quota)throw Error('quota');cached.set(key(input),response.clone());}};
 vm.runInNewContext(source,{URL,Response,console,caches:{open:async()=>cache},
  self:{location:{origin:'https://fixture.test'},addEventListener:(name:string,handler:any)=>handlers.set(name,handler)},
  fetch:async(_input:any,options:any)=>{calls.push({options});if(offline)throw Error('offline');const response=new Response(html?'<!doctype html>SPA':'current app',{headers:{'content-type':html?'text/html':'text/javascript'}});Object.defineProperty(response,'type',{value:'basic'});return response;}});
 return {cached,calls,setOffline:()=>{offline=true;},setHtml:()=>{html=true;},setQuota:()=>{quota=true;},
  request:async(path:string,mode='cors')=>{let response:Promise<Response>|undefined;handlers.get('fetch')!({request:{url:key(path),method:'GET',mode,headers:new Headers()},respondWith:(value:Promise<Response>)=>{response=value;}});return response!;}};
}
test('SW rejects HTML posing as a module instead of poisoning the chunk cache',async()=>{
 const env=setup();env.setHtml();const response=await env.request('/assets/missing.js');
 assert.equal(response.status,503);assert.equal(env.cached.size,0);
});
test('SW preserves cached hashed chunks for an open tab without an online fetch',async()=>{
 const env=setup();env.cached.set('https://fixture.test/assets/old.js',new Response('old valid chunk'));env.setOffline();
 assert.equal(await (await env.request('/assets/old.js')).text(),'old valid chunk');assert.equal(env.calls.length,0);
});
test('SW revalidates navigation and retains a canonical offline fallback across garden URLs',async()=>{
 const env=setup();await env.request('/?garden=fixture','navigate');assert.equal(env.calls[0].options.cache,'no-cache');
 assert.ok(env.cached.has('https://fixture.test/'));env.setOffline();
 assert.equal((await env.request('/?garden=another-fixture','navigate')).status,200);
});
test('SW cache quota failure does not discard a successful network response',async()=>{
 const env=setup();env.setQuota();assert.equal((await env.request('/assets/current.js')).status,200);
});
