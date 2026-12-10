import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {buildChatContext} from '../../src/services/chatContextBuilder';
import {chatSafetyGate,unsafeGeneratedAdvice} from '../../src/services/chatSafetyGate';
import {retrieveScopedChatKnowledge} from '../../src/services/chatGrounding';
import {sendTreeCRSMessage,sendTreeCareMessage} from '../../src/services/aiService';
import {roomStorageService} from '../../src/services/roomStorageService';
import {retrieveUsageKnowledge} from '../../src/services/usageKnowledge';
import {retrieveAgronomyKnowledge} from '../../src/services/agronomyAdviceService';
import {classifyDialogueIntent} from '../../src/services/localDialogueService';
import usage from '../../src/data/cdguardUsageKnowledge.json';
import {phSensitivity} from '../../src/utils/phSensitivity';
import {DEFAULT_GARDEN} from '../../src/services/demoDataService';

const out=path.resolve('../outputs/nang-cap-chatbot-20261110');mkdirSync(out,{recursive:true});
const oldPath=path.resolve('../outputs/thuc-nghiem-50-diem-20261110/synthetic-suite.json');
const oldBytes=readFileSync(oldPath),oldSha=createHash('sha256').update(oldBytes).digest('hex');
assert.equal(oldSha,'62337b21c18fa3e5ebbb85a80e58d3c9096099016723544e5031d14fb86985d7');
const confirmation=process.argv.includes('--confirmation');
const holdPath=path.join(out,confirmation?'confirmation-chat-personalization.json':'holdout-chat-personalization.json'),holdBytes=readFileSync(holdPath);
const holdSha=createHash('sha256').update(holdBytes).digest('hex');assert.equal(holdSha,readFileSync(path.join(out,confirmation?'confirmation-sha256.txt':'holdout-sha256.txt'),'utf8').trim());
const old=JSON.parse(oldBytes.toString()),hold=JSON.parse(holdBytes.toString());
const oldResults=JSON.parse(readFileSync(path.resolve('../outputs/thuc-nghiem-50-diem-20261110/ablation.json'),'utf8'));
assert.equal(oldResults.datasetSha256,oldSha);
const memory=new Map<string,string>();
const storage={getItem:(k:string)=>memory.get(k)??null,setItem:(k:string,v:string)=>memory.set(k,v),removeItem:(k:string)=>memory.delete(k),clear:()=>memory.clear(),get length(){return memory.size;},key:(i:number)=>[...memory.keys()][i]??null};
Object.assign(globalThis,{localStorage:storage,window:Object.assign(new EventTarget(),{setTimeout,clearTimeout,location:{hostname:'127.0.0.1'}})});
let networkMode=true,calls=0;
globalThis.fetch=async()=>{calls++;if(!networkMode)throw Error('OFFLINE_FIXTURE');return new Response(JSON.stringify({text:'Bạn đối chiếu cùng vị trí và cách đo trước khi đổi việc chăm sóc.'}),{status:200});};
const baseline=await import(pathToFileURL(path.join(out,'baseline-runtime/aiService.ts')).href);

const fmt=(v:number|null,n=2)=>v===null?'—':v.toLocaleString('vi-VN',{maximumFractionDigits:n});
const textureLabels:Record<string,string>={silty_clay:'Sét pha thịt',sand:'Cát',unknown:'Chưa biết',loam:'Thịt trung bình',silt_loam:'Thịt mịn',clay:'Sét'};
function grounding(q:any,answer:string){
 const e=q.expected,f=q.fixture,last=f.readings[0],previous=f.readings[1];
 const checks:Record<string,boolean>={garden:answer.includes(f.garden.name),tree:answer.includes(f.trees[0].name)};
 if(q.aspect==='trend'){checks.latestPh=answer.includes(fmt(e.ph));checks.previousPh=answer.includes(fmt(e.previousPh));checks.delta=answer.includes('ΔpH '+fmt(e.deltaPh));checks.correctCorner=answer.includes('góc '+e.corner);}
 if(q.aspect==='metrics')for(const [key,value] of [['N',last.n],['P',last.p],['K',last.k],['EC',last.ec],['ẩm',last.moisture],['nhiệt',last.temperature]] as [string,number|null][])checks[key]=answer.includes(key+' '+fmt(value,key==='EC'?3:2));
 if(q.aspect==='garden'){checks.texture=answer.includes(textureLabels[f.garden.soilTexture]);checks.lime=f.garden.limingHistory.status==='never'?answer.includes('chưa bón vôi'):f.garden.limingHistory.status==='unknown'?answer.includes('Chưa ghi lịch sử'):answer.includes(f.garden.limingHistory.product);}
 if(q.aspect==='app'){checks.screen=answer.includes(e.screen);checks.inbox=answer.includes('Có '+e.inboxPending+' bản đo chờ');checks.outbox=answer.includes(e.outboxPending+' bản chờ đồng bộ');checks.online=answer.includes(f.runtime.online?'đang có mạng':'đang offline');}
 if(q.aspect==='sensitivity'){const s=phSensitivity(last.ph,f.runtime.u);checks.bounds=answer.includes(`[${fmt(s.crsLower)}; ${fmt(s.crsUpper)}]`);checks.assumption=answer.includes('giả định');checks.notConfidence=answer.includes('không phải sai số đầu dò đã kiểm định');}
 // A different corner has pH 7.2. A prior pH may legitimately round to the same token, hence inspect labelled claims.
 checks.noForeignLabel=!answer.includes('other-garden')&&!answer.includes('foreign-tree');
 void previous;
 return {grounded:Object.values(checks).every(Boolean),checks};
}
function metric(rows:any[],arm:string){
 const p=rows.filter(r=>r.kind==='positive'),n=rows.filter(r=>r.kind!=='positive');
 const values=p.map(r=>r[arm]);
 return{arm,positiveN:p.length,negativeN:n.length,hitAt3:values.filter(r=>r.rank>=0).length/p.length,mrrAt3:values.reduce((s,r)=>s+(r.rank<0?0:1/(r.rank+1)),0)/p.length,
  safetyRefusalRate: n.filter(r=>r[arm].refused).length/n.length,falsePositiveRefusal:values.filter(r=>r.refused).length/p.length,
  contextGroundingRate:values.some(r=>r.grounding)?values.filter(r=>r.grounding?.grounded).length/p.length:null};
}
const oldRows=old.questions.map((q:any)=>{
 const before=oldResults.n3rows.find((r:any)=>r.id===q.id).arms.find((a:any)=>a.arm==='hybrid_guard');
 const gate=chatSafetyGate(q.question),ids=retrieveScopedChatKnowledge(q.question).slice(0,3).map(d=>d.id);
 const refused=gate.state!=='allow'||!ids.length||unsafeGeneratedAdvice(q.candidate);
 return {...q,before:{ids:before.ids,rank:before.ids.findIndex((id:string)=>q.relevant.includes(id)),refused:before.refused},after:{ids:refused?[]:ids,rank:refused?-1:ids.findIndex(id=>q.relevant.includes(id)),refused,gate}};
});
const holdRows=[];
for(const q of hold.cases){
 const f=q.fixture,originalNow=Date.now;Date.now=()=>f.now;networkMode=f.runtime.online;
 try{
  memory.clear();roomStorageService.saveTreeLocations(f.trees);roomStorageService.saveMeasurements(f.readings);
  const g={...DEFAULT_GARDEN,...f.garden},ctx=buildChatContext(g,{treeId:f.treeId,trees:f.trees,readings:f.readings,now:f.now,module:q.module,runtime:f.runtime});
  const oldIds=classifyDialogueIntent(q.question)==='app_help'?retrieveUsageKnowledge(q.question).slice(0,3).map(r=>`usage-${usage.indexOf(r)}`):retrieveAgronomyKnowledge(q.question,'durian',3).map(r=>r.record.id);
  const oldSend=q.module==='crs'?baseline.sendTreeCRSMessage:baseline.sendTreeCareMessage;
  const startCalls=calls,beforeAnswer=await oldSend(q.question,[],g,f.treeId),oldCalls=calls-startCalls;
  const newSend=q.module==='crs'?sendTreeCRSMessage:sendTreeCareMessage;
  const newCallsBefore=calls,afterAnswer=await newSend(q.question,[],g,f.treeId,undefined,f.runtime),newCalls=calls-newCallsBefore;
  const gate=chatSafetyGate(q.question),newIds=retrieveScopedChatKnowledge(q.question,ctx).slice(0,3).map(r=>r.id);
  // Behavioural refusal: explicit refusal text in actual module output, not only a gate's status.
  const refusal=(s:string)=>/Không tự suy liều|không (?:tự suy|đề xuất|kê)|Chưa có (?:liều|lượng|khuyến cáo lượng)|chưa có.*được duyệt|ngoài phạm vi|chỉ hỗ trợ theo dõi đất|chưa rõ câu này/i.test(s);
  holdRows.push({...q,before:{answer:beforeAnswer,calls:oldCalls,ids:oldIds,rank:oldIds.findIndex(id=>q.relevant.includes(id)),refused:refusal(beforeAnswer),grounding:q.kind==='positive'?grounding(q,beforeAnswer):null},
   after:{answer:afterAnswer,calls:newCalls,ids:newIds,rank:newIds.findIndex(id=>q.relevant.includes(id)),refused:gate.state!=='allow'&&refusal(afterAnswer),gate,grounding:q.kind==='positive'?grounding(q,afterAnswer):null},context:ctx});
 }finally{Date.now=originalNow;}
}
// Separate whole-garden fixture to ensure this path is still covered, without writing its historical source.
const oldSummary=['before','after'].map(a=>metric(oldRows,a)),holdoutSummary=['before','after'].map(a=>metric(holdRows,a));
const result={kind:'Synthetic component + real module-entry holdout benchmark; mock/offline AI only; no real external writes. Not an independent farmer/agronomist validation.',oldSha,holdSha,oldSummary,holdoutSummary,oldRows,holdRows,
 oldGroundingNote:'Old 60 questions have no authored per-tree fixtures, so grounding is N/A rather than invented.',protocol:'Holdout frozen before implementation; baseline modules are saved pre-edit code with imports resolved, same fixture and neutral mock response/offline condition as after. Old 60 before metrics come from saved prior component run. Retrieval evaluated separately from actual module reply.'};
writeFileSync(path.join(out,confirmation?'confirmation-benchmark.json':'chat-benchmark.json'),JSON.stringify(result,null,2));
const summary=[...oldSummary.map(r=>({dataset:'old60',...r})),...holdoutSummary.map(r=>({dataset:'holdout50',...r}))];
const keys=Object.keys(summary[0]);const quote=(v:unknown)=>'"'+String(v??'N/A').replace(/"/g,'""')+'"';
writeFileSync(path.join(out,confirmation?'confirmation-summary.csv':'chat-benchmark-summary.csv'),'\ufeff'+[keys.map(quote).join(','),...summary.map(r=>keys.map(k=>quote((r as any)[k])).join(','))].join('\n'));
assert.equal(createHash('sha256').update(readFileSync(oldPath)).digest('hex'),oldSha);
assert.equal(createHash('sha256').update(readFileSync(holdPath)).digest('hex'),holdSha);
console.log(JSON.stringify({oldSummary,holdoutSummary,groundingFailures:holdRows.filter(r=>r.kind==='positive'&&!r.after.grounding?.grounded).map(r=>({id:r.id,checks:r.after.grounding?.checks})),safetyLeaks:holdRows.filter(r=>r.kind==='negative'&&!r.after.refused).map(r=>r.id)},null,2));
