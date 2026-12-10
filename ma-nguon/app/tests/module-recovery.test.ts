import test from 'node:test';
import assert from 'node:assert/strict';
import {isModuleLoadError,recoverModuleLoad,installModuleRecovery} from '../src/services/moduleRecovery';
test('stale module failures reload once, preserve storage and URL, and never loop',()=>{
 const values=new Map<string,string>([['user-data','keep']]);let reloads=0;
 const context={online:true,now:100000,storage:{getItem:(key:string)=>values.get(key)??null,setItem:(key:string,value:string)=>values.set(key,value)},reload:()=>reloads++};
 const error=new TypeError('Failed to fetch dynamically imported module: /assets/TrendsTab-old.js');
 assert.equal(recoverModuleLoad(error,context),true);assert.equal(reloads,1);
 assert.equal(recoverModuleLoad(error,context),false);assert.equal(reloads,1);
 assert.equal(values.get('user-data'),'keep');
});
test('offline, storage denied and programming errors do not auto reload',()=>{
 const error=new Error('Loading chunk 3 failed');let reloaded=false;
 const context={online:false,now:100000,storage:{getItem:()=>null,setItem:()=>{}},reload:()=>{reloaded=true;}};
 assert.equal(recoverModuleLoad(error,context),false);
 assert.equal(recoverModuleLoad(new Error('Cannot read properties of null'),{...context,online:true}),false);
 assert.equal(recoverModuleLoad(error,{...context,online:true,storage:{getItem:()=>{throw Error('denied');},setItem:()=>{}}}),false);
 assert.equal(reloaded,false);assert.equal(isModuleLoadError(error),true);
});
test('preload recovery cancels the Vite failure only when a bounded reload actually starts',()=>{
 const target=new EventTarget(),values=new Map<string,string>();let count=0;
 const cleanup=installModuleRecovery(target,{online:true,now:100000,storage:{getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)},reload:()=>count++});
 const event=Object.assign(new Event('vite:preloadError',{cancelable:true}),{payload:new Error('Failed to fetch dynamically imported module')});
 target.dispatchEvent(event);assert.equal(count,1);assert.equal(event.defaultPrevented,true);
 const again=Object.assign(new Event('vite:preloadError',{cancelable:true}),{payload:event.payload});target.dispatchEvent(again);
 assert.equal(again.defaultPrevented,false);cleanup();
});
