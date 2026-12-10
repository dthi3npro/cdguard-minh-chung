import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {createServer} from 'node:http';
import {mkdtempSync,writeFileSync,rmSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {configureStaticWeb} from '../server/staticWeb';

test('static serving blocks private server bundles/maps for GET/HEAD and encoded paths',async()=>{
 const dir=mkdtempSync(path.join(tmpdir(),'cdguard-static-private-'));
 for(const name of ['server.cjs','server.cjs.map','SERVER.CJS','index.html'])writeFileSync(path.join(dir,name),name==='index.html'?'<html>public fixture</html>':'private fixture');
 mkdirSync(path.join(dir,'assets'));writeFileSync(path.join(dir,'assets','client.js'),'public fixture');writeFileSync(path.join(dir,'assets','client.js.map'),'private fixture');
 const app=express();configureStaticWeb(app,dir);const server=createServer(app);await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));
 try{
  const url=`http://127.0.0.1:${(server.address() as {port:number}).port}`;
  for(const file of ['/server.cjs','/server.cjs.map','/SERVER.CJS','/%73erver.cjs','/server%2ecjs','/assets/client.js.map','/server.cjs?download=1'])for(const method of ['GET','HEAD']){
   const r=await fetch(url+file,{method});assert.equal(r.status,404,file);assert.match(r.headers.get('cache-control')||'',/no-store/);assert.doesNotMatch(await r.text(),/private fixture/);
  }
  assert.equal((await fetch(url+'/assets/client.js')).status,200);assert.equal((await fetch(url+'/garden/fixture')).status,200);
 }finally{await new Promise<void>(r=>server.close(()=>r()));assert.ok(dir.startsWith(path.join(tmpdir(),'cdguard-static-private-')));rmSync(dir,{recursive:true,force:true});}
});
