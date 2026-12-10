import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {createServer} from 'node:http';
import {fileURLToPath} from 'node:url';
import {configureStaticWeb} from '../server/staticWeb';
test('HTML/SW revalidate, missing chunks return 404 instead of HTML, SPA deep links still work',async()=>{
 const app=express();configureStaticWeb(app,fileURLToPath(new URL('./fixtures/static-web',import.meta.url)));
 const server=createServer(app);await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  const url=`http://127.0.0.1:${(server.address() as {port:number}).port}`;
  const index=await fetch(url+'/?garden=fixture');assert.match(index.headers.get('cache-control')||'',/no-cache/);assert.match(await index.text(),/fixture web/);
  const missing=await fetch(url+'/assets/TrendsTab-removed.js');assert.equal(missing.status,404);assert.doesNotMatch(missing.headers.get('content-type')||'',/html/);assert.match(missing.headers.get('cache-control')||'',/no-store/);
  const route=await fetch(url+'/garden/fixture');assert.equal(route.status,200);assert.match(route.headers.get('cache-control')||'',/no-cache/);
 }finally{await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));}
});
