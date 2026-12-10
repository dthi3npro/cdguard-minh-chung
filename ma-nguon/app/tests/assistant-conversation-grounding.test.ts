import test from 'node:test';
import assert from 'node:assert/strict';
import {sendGardenCRSMessage} from '../src/services/aiService';
import {DEFAULT_GARDEN} from '../src/services/demoDataService';
import {roomStorageService} from '../src/services/roomStorageService';
import {readGardenAssistantContext} from '../src/services/gardenAssistantContext';
const map=new Map<string,string>();
Object.assign(globalThis,{localStorage:{getItem:(k:string)=>map.get(k)??null,setItem:(k:string,v:string)=>map.set(k,v),removeItem:(k:string)=>map.delete(k)},window:Object.assign(new EventTarget(),{setTimeout,clearTimeout,location:{hostname:'127.0.0.1'}})});
roomStorageService.seedPhiYenMeasurements();
const ctx=readGardenAssistantContext(DEFAULT_GARDEN,'crs');
const mean='currentCrs' in ctx ? ctx.currentCrs?.mean ?? ctx.fieldHistoricalCrs?.mean : null;
assert.notEqual(mean,null);
const expected=mean!.toLocaleString('vi-VN',{maximumFractionDigits:1});
let answer=`CRS trung bình của vườn là ${expected}.`;
const before=globalThis.fetch;
globalThis.fetch=async()=>new Response(JSON.stringify({text:answer}),{status:200,headers:{'Content-Type':'application/json'}});
test('phi yen questions keep one disclaimer and guard numerical claims',async()=>{
 try {
  for(const q of ['chào bạn','cách sử dụng sản phẩm','CRS vườn này thế nào','CRS là gì','bón bao nhiêu kg vôi','nên dùng loại vôi nào','app có tự học không']){
   const result=await sendGardenCRSMessage(q,[],DEFAULT_GARDEN);
   assert.equal((result.match(/Tham khảo thêm cán bộ khuyến nông\. CRS không thay xét nghiệm\./g)||[]).length,1,q);
   assert.doesNotMatch(result,/Từ số đo đã lưu/);
   if(q==='CRS vườn này thế nào'){assert.match(result,new RegExp(expected.replace(',','[,]')));assert.match(result,/CRS trung bình của vườn là/);}
   if(q==='chào bạn')assert.doesNotMatch(result,/\d/);
   if(q==='cách sử dụng sản phẩm')assert.match(result,/Chọn hoặc tạo vườn/);
   if(q==='bón bao nhiêu kg vôi')assert.doesNotMatch(result,/\d+\s*kg/i);
  }
  answer='Cd 0,9 mg/kg';const bad=await sendGardenCRSMessage('CRS vườn này thế nào',[],DEFAULT_GARDEN);assert.doesNotMatch(bad,/0,9\s*mg\/kg/);
  answer=`pH ${expected}`;const swapped=await sendGardenCRSMessage('CRS vườn này thế nào',[],DEFAULT_GARDEN);assert.doesNotMatch(swapped,new RegExp(`pH ${expected}`));
  answer=`CRS trung bình của vườn là ${expected}, chỉ số vừa.`;const wrongBand=await sendGardenCRSMessage('CRS vườn này thế nào',[],DEFAULT_GARDEN);assert.doesNotMatch(wrongBand,/chỉ số vừa/i);
 } finally {globalThis.fetch=before;}
});
