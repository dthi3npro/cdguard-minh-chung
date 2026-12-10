import test from 'node:test';
import assert from 'node:assert/strict';
import {subscribeToGardenRealtime} from '../src/services/firebaseService';
test('realtime filters device and picks greatest timestamp instead of the last key in a batch',async()=>{
 const originalFetch=globalThis.fetch,originalSource=globalThis.EventSource;const urls:string[]=[];let source:any;
 class FakeSource{url:string;listeners=new Map<string,Function>();constructor(url:string){this.url=url;source=this;}addEventListener(name:string,fn:Function){this.listeners.set(name,fn);}close(){}}
 globalThis.EventSource=FakeSource as any;const ts=Date.now()-600000;
 globalThis.fetch=async()=>Response.json({old:{device_id:'esp32-01',ts,values:{ph:5.4,ec:100,moisture:30,temp:27}}});
 const readings:number[]=[];const stop=subscribeToGardenRealtime(state=>{if(state.reading.data)readings.push(state.reading.data.ts)},'https://fixture.invalid','esp32-01');
 try{await new Promise(resolve=>setTimeout(resolve,15));assert.match(decodeURIComponent(source.url),/orderBy="ts"/);
 source.listeners.get('put')({data:JSON.stringify({path:'/',data:{a:{device_id:'esp32-01',ts:ts+1000,values:{ph:5.86,ec:216,moisture:42,temp:28}},z:{device_id:'other',ts:Date.now(),values:{ph:7,ec:200,moisture:20,temp:30}}}})});
 assert.equal(readings.at(-1),ts+1000);
 }finally{stop();globalThis.fetch=originalFetch;globalThis.EventSource=originalSource;}
});
