import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchFirebaseReadingsSince, fetchLatestFirebaseReading } from '../src/services/firebaseService';

test('missing timestamp index falls back to the complete snapshot, including a newer low-key packet',async()=>{
 const original=globalThis.fetch, urls:string[]=[];
 const ts=Date.now();
 globalThis.fetch=async(input)=>{const url=String(input);urls.push(url);
  if(url.includes('orderBy'))return new Response(JSON.stringify({error:'Index not defined'}),{status:400});
  if(url.endsWith('/data.json'))return Response.json({
   'esp32-01_7eb2e4c6_024dd3f0':{device_id:'esp32-01',ts,values:{ph:4.26,ec:0,moisture:0,temp:24.8,n:0,p:0,k:0}},
   'esp32-01_fd791985_e5da17a3':{device_id:'esp32-01',ts:ts-15000,values:{ph:6.23,ec:173,moisture:25.8,temp:28.1}},
   'other-device':{device_id:'other',ts:ts+1000,values:{ph:7,ec:100,moisture:28,temp:25}},
  });
  throw new Error('Unexpected network request');
 };
 try{
  const first=await fetchLatestFirebaseReading('https://fallback-fixture.invalid','esp32-01');
  const nextPoll=await fetchLatestFirebaseReading('https://fallback-fixture.invalid','esp32-01');
  assert.equal(first.success,true);assert.equal(first.data?.ts,ts);assert.equal(first.data?.ph,4.26);assert.equal(first.data?.deviceId,'esp32-01');
  assert.equal(first.data?.ec,0);assert.equal(first.data?.k,0);assert.ok(first.data?.qualityFlags?.length);
  assert.deepEqual(nextPoll,first);assert.equal(urls.filter(url=>url.endsWith('/data.json')).length,1);
  assert.match(decodeURIComponent(urls[0]),/orderBy="ts"/);assert.ok(urls.every(url=>!url.includes('auth=')));
 }
 finally{globalThis.fetch=original;}
});

test('unavailable Firebase reports its HTTP failure instead of claiming no readings exist',async()=>{const original=globalThis.fetch;globalThis.fetch=async()=>new Response('{}',{status:500});try{const result=await fetchLatestFirebaseReading('https://fixture.invalid','esp32-01');assert.equal(result.success,false);assert.match(result.errorMsg!,/HTTP 500/);}finally{globalThis.fetch=original;}});

test('automatic measurement retrieves every newer packet in chronological order', async t => {
 const after=Date.now()-10000;
 const values={ph:4.26,ec:0,moisture:0,temp:24.8};
 t.mock.method(globalThis,'fetch',async (input:RequestInfo|URL)=>{
  const url=new URL(String(input));
  assert.equal(url.searchParams.get('orderBy'),'"ts"');
  assert.equal(url.searchParams.get('startAt'),String(after));
  assert.equal(url.searchParams.has('limitToLast'),false);
  return Response.json({
   a:{device_id:'esp32-01',ts:after+2000,values},
   z:{device_id:'esp32-01',ts:after+1000,values},
   other:{device_id:'other',ts:after+1000,values},
  });
 });
 const batch=await fetchFirebaseReadingsSince('esp32-01',after);
 assert.deepEqual(batch.map(r=>r.data?.ts),[after+1000,after+2000]);
 assert.ok(batch.every(r=>r.data?.qualityFlags?.length));
});
