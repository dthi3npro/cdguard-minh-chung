import test from 'node:test';
import assert from 'node:assert/strict';
import {readGardenAssistantContext,buildGardenAssistantPrompt} from '../src/services/gardenAssistantContext';
import {TUAN_TUONG_GARDEN} from '../src/services/gardenFieldData';
import {sendGardenCareMessage,sendGardenCRSMessage} from '../src/services/aiService';

test('both assistants know source history exists even without saved per-tree measurements',async()=>{
 const store=new Map<string,string>();Object.assign(globalThis,{localStorage:{getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>store.set(k,v),removeItem:(k:string)=>store.delete(k)},window:Object.assign(new EventTarget(),{setTimeout,clearTimeout})});
 for(const module of ['crs','care'] as const){
  const context=readGardenAssistantContext(TUAN_TUONG_GARDEN,module);
  assert.equal(context.sourceHistory?.readingCount,208);
  assert.equal(context.sourceHistory?.treeCount,52);
  assert.equal(context.sourceHistory?.measurementTimeConfirmed,false);
  assert.equal(context.sourceHistory?.npk,null);
  const prompt=JSON.parse(buildGardenAssistantPrompt('Vườn có dữ liệu gì?',context));
  assert.equal(prompt.context.sourceHistory.readingCount,208);
  assert.match(prompt.instructions.join("\n"),/Không mô tả CRS trung bình được tính từ pH trung bình/);
  assert.match(prompt.instructions.join("\n"),/Cd dự đoán được app tính từ CRS/);
  if(module==='crs')assert.ok(!('ec' in context.sourceHistory!.metrics));
  else assert.equal(context.sourceHistory?.metrics.ec,null);
 }
 const previous=globalThis.fetch;try{
  globalThis.fetch=async()=>{throw Error('offline');};
  for(const send of [sendGardenCareMessage,sendGardenCRSMessage]){
   const answer=await send('Vườn có dữ liệu gì?',[],TUAN_TUONG_GARDEN);
   assert.match(answer,/208/);assert.match(answer,/52/);
   assert.doesNotMatch(answer,/Chưa có số đo đã lưu|chọn cây, đo rồi lưu/i);
  }
 }finally{globalThis.fetch=previous;}
});
