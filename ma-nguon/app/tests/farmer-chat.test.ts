import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_GARDEN} from '../src/services/demoDataService';
import {localStorageService} from '../src/services/localStorageService';
import {roomStorageService} from '../src/services/roomStorageService';
import {sendTreeCRSMessage} from '../src/services/aiService';
test('ordinary CRS questions call hosted AI with honest progress, unmodified AI reply and guarded fallback',async()=>{
 const storage=new Map<string,string>();Object.assign(globalThis,{localStorage:{getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>storage.set(k,v),removeItem:(k:string)=>storage.delete(k)},window:Object.assign(new EventTarget(),{setTimeout,clearTimeout})});
 const garden={...DEFAULT_GARDEN,id:'friendly-test'};localStorageService.saveGardens([garden]);
 roomStorageService.addOrUpdateTreeLocation({id:'tree-uuid-1234',gardenId:garden.id,name:'Cây số một',spotNumber:1,variety:'',row:1,col:1});
 roomStorageService.addMeasurement({id:'sensor-friendly',gardenId:garden.id,spotId:'tree-uuid-1234',timestamp:Date.now()-1000,ph:5.86,ec:0.2,moisture:45,temperature:28,simulated:false,crs:null,locationName:'Cây số một',dayStr:'27/10/2026',timeStr:'09:00',sessionName:'Khác',syncedToCloud:false});
 const original=globalThis.fetch;let calls=0;const phases:string[]=[];
 try{
  globalThis.fetch=async()=>{calls++;return new Response(JSON.stringify({text:'Bạn nên theo dõi độ chua của đất qua những lần đo đã lưu. Nếu cây có biểu hiện lạ, bạn mô tả thêm giúp mình nhé.'}),{status:200,headers:{'Content-Type':'application/json'}});};
  const answer=await sendTreeCRSMessage('CRS của cây này đang thế nào?',[],garden,'tree-uuid-1234',p=>phases.push(p));
  assert.equal(calls,1);assert.ok(phases.includes('ai'));assert.ok(phases.includes('done'));assert.match(answer,/Bạn nên theo dõi độ chua/);assert.doesNotMatch(answer,/20,26/);assert.doesNotMatch(answer,/tree-uuid|cd-ph-power|Đối chiếu hồ sơ|µg\/kg/);
  globalThis.fetch=async()=>{throw Error('offline');};const offline:string[]=[];
  const fallback=await sendTreeCRSMessage('CRS của cây này đang thế nào?',[],garden,'tree-uuid-1234',p=>offline.push(p));
  assert.ok(offline.includes('fallback'));assert.match(fallback,/20,26/);
  const formula:string[]=[];await sendTreeCRSMessage('Công thức CRS là gì?',[],garden,'tree-uuid-1234',p=>formula.push(p));assert.deepEqual(formula,['local']);
 }finally{globalThis.fetch=original;}
});
