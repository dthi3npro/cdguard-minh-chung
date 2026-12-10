import test from 'node:test';
import assert from 'node:assert/strict';
import {buildChatContext,contextualFollowupReply,latestTreeVision} from '../src/services/chatContextBuilder';
import {injectChatContext,groundedAnswerAllowed} from '../src/services/chatGrounding';
import {chatSafetyGate} from '../src/services/chatSafetyGate';
import type {Garden} from '../src/types';
import type {DetailedMeasurement,TreeLocation} from '../src/services/roomStorageService';
import type {FieldNote} from '../src/services/fieldJournalService';

const now=1794312000000;
const garden={id:'g-a',name:'Vườn A',crop:'sầu riêng',deviceId:'d-a',soilTexture:'silty_clay',soilType:'Đất phèn',limingHistory:{status:'unknown'}} as Garden;
const trees=[{id:'t-a',gardenId:garden.id,name:'Cây A',spotNumber:1,variety:'Ri6'},{id:'t-b',gardenId:garden.id,name:'Cây B',spotNumber:2,variety:'Ri6'}] as TreeLocation[];
const reading=(id:string,spotId:string,ph:number,timestamp:number)=>({id,gardenId:garden.id,spotId,deviceId:'d-a',locationName:spotId,ph,ec:.3,moisture:40,temperature:29,n:null,p:null,k:null,timestamp,corner:1,simulated:false,crs:null} as DetailedMeasurement);
const readings=[reading('r-a',  't-a',5.2,now-60_000),reading('r-b','t-b',6.9,now-50_000)];
const photo=(id:string,treeId:string,createdAt:number,title:string,extra:Partial<FieldNote>={}):FieldNote=>({id,gardenId:garden.id,treeId,kind:'photo',createdAt,text:title,photo:'data:image/jpeg;base64,AAAA',
 leafAnalysis:{modelVersion:'mekong-leaf-mnv3-2.1',status:'likely_disease',title,classId:`cls-${id}`,confidence:81},...extra});
const ctxFor=(treeId:string,notes:FieldNote[])=>buildChatContext(garden,{treeId,now,trees,readings,notes,runtime:{online:true,inboxPending:0,outboxPending:0}});

test('vision: reads the latest photo note of the selected tree only',()=>{
 const notes=[photo('p-a-old','t-a',now-90_000,'Đốm lá cũ'),photo('p-a-new','t-a',now-10_000,'Thán thư lá'),photo('p-b','t-b',now-1_000,'Cháy lá cây B')];
 const v=ctxFor('t-a',notes).tree!.vision!;
 assert.equal(v.noteId,'p-a-new');assert.equal(v.title,'Thán thư lá');assert.equal(v.modelVersion,'mekong-leaf-mnv3-2.1');
 assert.equal(v.status,'likely_disease');assert.equal(v.confidence,81);assert.equal(v.classId,'cls-p-a-new');assert.equal(v.reviewStatus,'unreviewed');
});
test('vision: never borrows a photo from another tree, another garden, a future time or a non-photo note',()=>{
 const notes=[photo('p-b','t-b',now-1_000,'Cháy lá cây B'),{...photo('p-foreign','t-a',now-2_000,'Vườn khác'),gardenId:'g-x'},
  photo('p-future','t-a',now+60_000,'Tương lai'),{...photo('p-note','t-a',now-3_000,'Ghi chú'),kind:'note' as const}];
 assert.equal(ctxFor('t-a',notes).tree!.vision,null);
 assert.equal(ctxFor('t-b',notes).tree!.vision!.noteId,'p-b');
 assert.equal(buildChatContext(garden,{now,trees,readings,notes}).tree,null,'garden scope has no tree vision');
});
test('vision: falls back to leafComparison and links it to the latest soil reading of the same tree',()=>{
 const c={modelVersion:'mekong-leaf-mnv3-2.1',predictedClassId:'Leaf_Algal',predictedLabel:'Tảo đỏ',userConfirmedLabel:'Chưa xác định',confidence:64,reviewStatus:'unreviewed' as const,
  soil:{readingId:'r-a',measuredAt:now-60_000,ph:5.2,ec:.3,moisture:40,temp:29,crs:33}};
 const n:FieldNote={id:'p-cmp',gardenId:garden.id,treeId:'t-a',kind:'photo',createdAt:now-5_000,text:'x',leafComparison:c};
 const ctx=ctxFor('t-a',[n]);
 assert.equal(ctx.tree!.vision!.title,'Tảo đỏ');assert.equal(ctx.tree!.vision!.status,null);assert.equal(ctx.tree!.vision!.comparison!.readingId,'r-a');
 assert.equal(ctx.tree!.visionComparedWithLatest,true);assert.equal(latestTreeVision([n],garden.id,'t-b',now),null);
});
test('vision: photo bytes never enter the prompt and a new photo changes the tree contextKey',()=>{
 const notes=[photo('p-a','t-a',now-10_000,'Thán thư lá')];
 const ctx=ctxFor('t-a',notes),plain=ctxFor('t-a',[]);
 const prompt=injectChatContext(JSON.stringify({question:'Lá cây này bị sao?'}),ctx);
 assert.doesNotMatch(prompt,/base64|data:image/);assert.match(prompt,/Thán thư lá/);
 assert.notEqual(ctx.contextKey,plain.contextKey);assert.match(ctx.contextKey,/p-a/);
});
test('combined leaf + soil question reads vision and CRS of the same tree without linking leaf disease to Cd',()=>{
 const q='Lá cây này bị sao và đất có vấn đề gì không?';
 assert.equal(chatSafetyGate(q).state,'allow');
 const ctx=ctxFor('t-a',[photo('p-a','t-a',now-10_000,'Thán thư lá'),photo('p-b','t-b',now-1_000,'Cháy lá cây B')]);
 const reply=contextualFollowupReply(q,ctx)!;
 assert.match(reply,/Thán thư lá/);assert.doesNotMatch(reply,/Cháy lá cây B/);
 assert.match(reply,/pH 5,2/);assert.match(reply,/CRS/);
 assert.match(reply,/hai bằng chứng độc lập/);assert.match(reply,/Không suy lá bệnh do Cd/);
 assert.equal(groundedAnswerAllowed('Ảnh lá gợi ý Thán thư lá; bón 2 kg vôi cho gốc này.',ctx),false);
 const none=contextualFollowupReply(q,ctxFor('t-a',[]))!;assert.match(none,/Chưa có ảnh lá đã phân tích/);
});
