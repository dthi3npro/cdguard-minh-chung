import test from 'node:test';
import assert from 'node:assert/strict';
import {buildChatContext,contextualFollowupReply} from '../src/services/chatContextBuilder';
import {groundedAnswerAllowed,retrieveScopedChatKnowledge} from '../src/services/chatGrounding';
import {enforcePendingCrs,PENDING_CRS_NOTICE} from '../src/services/pendingCrsGuard';
import {readingPhIndex} from '../src/services/phIndex';
import {CD_MODEL} from '../src/utils/cdResearchModel';
import {DEFAULT_GARDEN} from '../src/services/demoDataService';
import type {DetailedMeasurement} from '../src/services/roomStorageService';
const memory=new Map<string,string>();Object.assign(globalThis,{localStorage:{getItem:(k:string)=>memory.get(k)??null,setItem:(k:string,v:string)=>memory.set(k,v),removeItem:(k:string)=>memory.delete(k)},window:Object.assign(new EventTarget(),{setTimeout,clearTimeout})});
const garden={...DEFAULT_GARDEN,id:'chat-quality-test',name:'Vườn thử'};
const tree={id:'T-SIM-09',gardenId:garden.id,name:'Cây 09',spotNumber:9,variety:'Ri6'};
const now=Date.now();
const reading={id:'sensor-chat-quality',gardenId:garden.id,spotId:tree.id,locationName:tree.name,timestamp:now-1000,deviceId:'test-device',corner:4,ph:6.5,ec:.121,moisture:13.6,temperature:29.6,simulated:false,crs:null} as DetailedMeasurement;
const fixture=(ph=6.5)=>buildChatContext(garden,{treeId:tree.id,now,trees:[tree],readings:[{...reading,ph}],module:'crs'});

test('verified tree names and retrieved FAQ citations do not trigger false numeric refusals',()=>{
 const c=fixture(),q='Giải thích CRS của cây này';
 const faq=retrieveScopedChatKnowledge(q,c).find(r=>/^FAQ-/.test(r.id))!;assert.ok(faq);
 assert.equal(groundedAnswerAllowed('Cây 09: pH 6,5.',c),true);
 assert.equal(groundedAnswerAllowed(`Cây 09: pH 6,5. Mô hình ${c.policy.modelVersion.replaceAll('-','‑')}.`,c),true);
 assert.equal(groundedAnswerAllowed(`Cây 09: pH 6,5. 【${faq.id}】`,c,q),true);
 assert.equal(groundedAnswerAllowed(`Cây 09: pH 6,5. 【${faq.id.replace('-','‑')}】`,c,q),true);
 assert.equal(groundedAnswerAllowed('Cây 09: pH 6,5. 【FAQ-999】',c,q),false);
 for(const a of ['Cây 09: pH 9.','Cây 27: pH 6,5.','CRS 88.','Bón hai ký vôi.','Đo lại sau 7 ngày.'])assert.equal(groundedAnswerAllowed(a,c,q),false,a);
});
test('risk question answers actual CRS and actions, rather than asking what the user wants',()=>{
 const low=fixture(),reply=contextualFollowupReply('Cây này rủi ro gì?',low);
 assert.ok(reply);assert.match(reply,/14,75/);assert.match(reply,/6,5/);assert.match(reply,/thấp/i);assert.match(reply,/Nguồn:/);assert.doesNotMatch(reply,/Bạn muốn|bón thêm vôi/i);
 assert.match(reply,/^\*\*Cây 09, góc 4: Nguy cơ Cd linh động mức thấp theo CRS\./);
 const acidic=buildChatContext(garden,{treeId:tree.id,now,trees:[tree],module:'crs',readings:[
  {...reading,ph:5.31},{...reading,id:'earlier-acid-reading',timestamp:now-30*86400000,ph:5.76}
 ]});
 const acidReply=contextualFollowupReply('Cây này rủi ro gì?',acidic)!;
 assert.match(acidReply,/^\*\*Cây 09, góc 4: Nguy cơ Cd linh động mức vừa theo CRS\./);
 assert.match(acidReply,/pH giảm từ 5,76 xuống 5,31.*CRS dự đoán tăng/);
 const high=fixture(4.6),a=contextualFollowupReply('Cây này có nguy cơ gì?',high)!;
 assert.ok(a.includes(high.tree!.result!.crs!.toLocaleString('vi-VN',{maximumFractionDigits:2})));
 assert.doesNotMatch(a,/14,75/);
 const missing={...low,tree:{...low.tree!,result:null}};
 assert.match(contextualFollowupReply('Cây này rủi ro gì?',missing)!,/chưa đủ|Chưa đủ/);
 assert.equal(contextualFollowupReply('Cây này rủi ro gì?',{...low,module:'care'}),null);
});

test('colloquial acidic soil question gives a sourced next step',()=>{
 const reply=contextualFollowupReply('Đất chua quá xử lý sao?',fixture(5.31));
 assert.ok(reply);
 assert.match(reply,/đất (?:hơi )?chua/i);
 assert.match(reply,/thoát nước|rà loại phân|nhu cầu vôi/i);
 assert.match(reply,/Tài liệu làm cơ sở:.*https:\/\//);
});

test('legacy CRS guard separates model names and FAQ citations from numerical CRS claims',()=>{
 const result=readingPhIndex(garden,reading,now).analysis!;
 const text=`pH cho biết độ chua của đất; CRS dùng pH làm đầu vào. (Nguồn: mô hình ${CD_MODEL.version.replaceAll('-','‑')}).`;
 assert.equal(enforcePendingCrs(text,result),text);
 const citation='CRS dùng để sàng lọc, không phải kết quả xét nghiệm 【FAQ-046】.';
 assert.equal(enforcePendingCrs(citation,result),citation);
 const parenthetical='CRS dùng để sàng lọc (nguồn: FAQ‑046).';assert.equal(enforcePendingCrs(parenthetical,result),parenthetical);
 assert.equal(enforcePendingCrs('CRS 88 【FAQ-046】.',result),PENDING_CRS_NOTICE);
 assert.equal(enforcePendingCrs('pH 9, CRS 88.',result),PENDING_CRS_NOTICE);
});

test('tree and corner labels in an online reply are not mistaken for the CRS score',()=>{
 const c=fixture(),result=readingPhIndex(garden,reading,now).analysis!;
 const answer='CRS của cây 09 ở góc 4 là **14,75**. pH 6,5.';
 assert.equal(groundedAnswerAllowed(answer,c),true);
 const scope={name:tree.name,corner:4};
 assert.equal(enforcePendingCrs(answer,result,null,scope),answer);
 assert.equal(enforcePendingCrs(answer.replace('14,75','88'),result,null,scope),PENDING_CRS_NOTICE);
});
