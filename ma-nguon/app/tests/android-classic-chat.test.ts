import test from 'node:test';
import assert from 'node:assert/strict';
import {createAndroidClassicChat} from '../src/services/androidClassicChat';
import type {ChatContext} from '../src/services/chatContextBuilder';
import {tfidfRuleGate} from '../src/services/tfidfRuleGate';

const context={
 module:'crs',garden:{name:'Vườn Riêng Z',id:'private-garden-id',soilTextureLabel:'Sét pha thịt'},
 tree:{name:'Cây 03',id:'private-tree-id',corner:2,latestMeasurementId:'private-measurement-id',
  metrics:{ph:5.31,ec:.34,moisture:28},result:{crs:29.63,band:'Chỉ số vừa',status:'research'},previousPh:5.76},
 app:{suitableChecks:[],remediation:null},
} as unknown as ChatContext;

test('keyless chat sends the selected reading but leaves out recorded identities and keys',async()=>{
 const question='Giải thích CRS của Cây 03 ở Vườn Riêng Z';
 const expected=tfidfRuleGate(question,'medium');
 assert.ok(expected.top.length>0);
 let calls=0;
 const chat=createAndroidClassicChat(async options=>{
  calls++;
  assert.equal(options.url,'https://text.pollinations.ai/openai');
  assert.equal(options.headers?.Authorization,undefined);
  assert.equal(options.data.model,'openai-fast');
  const serialized=JSON.stringify(options.data);
  assert.match(serialized,/5\.31/);
  assert.match(serialized,/29\.63/);
  assert.doesNotMatch(serialized,/Vườn Riêng Z|Cây 03|private-(garden|tree|measurement)-id/);
  const payload=JSON.parse(options.data.messages[1].content);
  assert.equal(payload.intent,expected.intent);
  assert.deepEqual(payload.faq.map((entry:{id:string})=>entry.id),expected.top.map(({entry})=>entry.id));
  assert.ok(payload.faq.every((entry:{answer:string})=>entry.answer.length>0));
  return {status:200,data:{choices:[{message:{content:'CRS 29,63. pH 5,31.'}}]},headers:{},url:options.url};
 },()=>0);
 const signal=new AbortController().signal;
 assert.equal(await chat(question,context,signal),'CRS 29,63. pH 5,31.');
 await assert.rejects(chat('Giải thích CRS của cây này',context,signal),/CLASSIC_COOLDOWN/);
 assert.equal(calls,1);
});

test('keyless chat never sends a question outside the FAQ domain',async()=>{
 const chat=createAndroidClassicChat(async()=>assert.fail('Provider called outside domain'));
 await assert.rejects(chat('quasar xyzzy krypton',context,new AbortController().signal),/CLASSIC_OUT_OF_DOMAIN/);
});

test('free chat honors Retry-After and skips a canceled request',async()=>{
 let calls=0,now=0;
 const chat=createAndroidClassicChat(async options=>{
  calls++;
  return {status:402,data:null,headers:{'Retry-After':'90'},url:options.url};
 },()=>now);
 await assert.rejects(chat('Giải thích CRS',context,new AbortController().signal),/CLASSIC_HTTP_402/);
 now=46000;
 await assert.rejects(chat('Giải thích pH',context,new AbortController().signal),/CLASSIC_COOLDOWN/);
 now=91000;
 await assert.rejects(chat('Giải thích pH',context,AbortSignal.abort()));
 assert.equal(calls,1);
});
