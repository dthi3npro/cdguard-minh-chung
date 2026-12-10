import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_GARDEN} from '../src/services/demoDataService';
import {roomStorageService} from '../src/services/roomStorageService';
import {readTreeCRSContext} from '../src/services/treeCRSContext';
import {readGardenAssistantContext} from '../src/services/gardenAssistantContext';
import {sendGardenCRSMessage,sendTreeCRSMessage} from '../src/services/aiService';
import {LIME_DATA_NOTICE,asksForLimeDose,enforceLimeAdvice} from '../src/services/limeAdviceGuard';

test('trace concentration and undissolved lime are not confused with application amounts',()=>{
 const text='Cd linh động dự đoán 3,46 µg/kg. Kiểm tra vệt vôi chưa tan.';
 assert.equal(enforceLimeAdvice(text),text);
 for(const amount of ['2 tan','hai tấn','một nắm','vài nắm','2 kg']){
  assert.equal(enforceLimeAdvice(`${text} Bón ${amount} vôi.`),LIME_DATA_NOTICE);
 }
});

test('CRS assistants share sourced product guidance and recorded garden lime, never prescribe from province',async()=>{
 const storage=new Map<string,string>();Object.assign(globalThis,{localStorage:{getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>storage.set(k,v),removeItem:(k:string)=>storage.delete(k)},window:Object.assign(new EventTarget(),{setTimeout,clearTimeout})});
 const garden={...DEFAULT_GARDEN,id:'lime-guide-test',province:'Thành phố Cần Thơ',limingHistory:{status:'applied' as const,product:'Vôi đã ghi của chủ vườn',amountPerTreeKg:1.5}};
 roomStorageService.addOrUpdateTreeLocation({id:'tree-guide',gardenId:garden.id,name:'Cây thử',spotNumber:1,variety:'',row:1,col:1});
 const original=JSON.stringify([...storage]);
 for(const context of [readTreeCRSContext(garden,'tree-guide'),readGardenAssistantContext(garden,'crs')]){
  assert.ok('limeGuidance' in context);
  assert.equal(context.limeGuidance?.recordedProduct,'Vôi đã ghi của chủ vườn');
  assert.equal(context.limeGuidance?.regionalReference,null);
  assert.equal(context.limeGuidance?.dose,null);
 }
 const before=JSON.stringify(garden),previous=globalThis.fetch;
 assert.equal(asksForLimeDose('Nên chọn loại vôi theo tỉnh Cần Thơ?'),false);
 assert.equal(asksForLimeDose('Tính lượng vôi cho vườn'),true);
 try{
  globalThis.fetch=async()=>{throw Error('offline');};
  for(const answer of [await sendGardenCRSMessage('Nên chọn loại vôi nào theo địa chỉ?',[],garden),await sendTreeCRSMessage('Dùng Dolomite được không?',[],garden,'tree-guide')]){
   assert.match(answer,/Vôi đã ghi của chủ vườn/);assert.match(answer,/Dolomite/);assert.match(answer,/Vôi nông nghiệp/);
   assert.match(answer,/Chưa có khuyến cáo riêng đã kiểm chứng/);assert.match(answer,/wasi.org.vn/);
   assert.doesNotMatch(answer,/\d+(?:[.,]\d+)?\s*(?:kg|g)\b/);
  }
  const dose=await sendGardenCRSMessage('Bón bao nhiêu kg vôi?',[],garden);
  assert.match(dose,/chưa có|Chưa có/);assert.doesNotMatch(LIME_DATA_NOTICE,/ρ|NCV|Máy tính vôi/);
  globalThis.fetch=async()=>new Response(JSON.stringify({text:'Bón 4 kg vôi mỗi gốc.'}),{status:200});
  const phases:string[]=[];
  const rejected=await sendGardenCRSMessage('Dùng loại vôi nào?',[],garden,p=>phases.push(p));
  assert.ok(phases.includes('fallback'));assert.ok(!phases.includes('done'));assert.doesNotMatch(rejected,/4 kg/);assert.match(rejected,/wasi.org.vn/);
 }finally{globalThis.fetch=previous;}
 assert.equal(JSON.stringify(garden),before);
 assert.equal(JSON.stringify([...storage]),original);
});
