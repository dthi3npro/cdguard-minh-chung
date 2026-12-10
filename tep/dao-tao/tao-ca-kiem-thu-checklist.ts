import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { choosePrioritySolution, solutionText, SOLUTION_FORBIDDEN } from '../../../../CDGuard-source-4dot-20261202/src/services/solutionDecision';
import { treeSoilCare } from '../../../../CDGuard-source-4dot-20261202/src/services/treeSoilCare';
import type { Garden } from '../../../../CDGuard-source-4dot-20261202/src/types';
import type { DetailedMeasurement, TreeLocation } from '../../../../CDGuard-source-4dot-20261202/src/services/roomStorageService';
import type { CareStage } from '../../../../CDGuard-source-4dot-20261202/src/alerts/types';

const root = resolve('output/CDGuard_Minh_Chung_Tai_Cho');
const now = Date.parse('2026-12-02T09:00:00+07:00');
const tree = { id:'T1', gardenId:'g', spotNumber:1, name:'Cây minh họa', variety:'Ri6', treeAge:7, canopyWidth:6 } as TreeLocation;
const never = {status:'never'};
const applied = {status:'applied',appliedOn:'2026-11-20',amountPerTreeKg:1.5,ringInnerM:.6,ringOuterM:1.8,soilTilled:true};
const sheet = {bufferMgKgPh:400,initialPh:4.8,targetPh:5.8,depthCm:10,densityTPerM3:1.2,envPercent:85,innerM:.5,outerM:3,product:'vôi nông nghiệp CaCO₃',savedAt:now};
const garden = (stage: string, limingHistory: object = never) => ({id:'g',name:'Vườn minh họa',crop:'Sầu riêng',soilTexture:'clay_loam',limingHistory,careProfile:{stage}} as unknown as Garden);
const reading = (ph:number, extra:Partial<DetailedMeasurement> = {}):DetailedMeasurement => ({
  id:'r1',gardenId:'g',spotId:'T1',locationName:tree.name,timestamp:now-86400000,dayStr:'',timeStr:'',sessionName:'Sáng',
  corner:2,ph,ec:.3,moisture:45,temperature:29,crs:null,syncedToCloud:false,simulated:false,...extra,
});

const scenarios = [
  {label:'Đất chua, có nước đọng', ph:4.8, water:true, expected:'drainage'},
  {label:'pH phù hợp, vẫn có nước đọng', ph:6.1, water:true, expected:'drainage'},
  {label:'Đất chua, vừa bón vôi', ph:4.9, lime:applied, expected:'after-lime'},
  {label:'Đất chua sau thu hoạch, có phiếu đất', ph:4.8, stage:'sau_thu_hoach', sheet, expected:'lime-plan'},
  {label:'Đất chua, thiếu giai đoạn và phiếu đất', ph:4.8, expected:'lime-plan-pending'},
  {label:'Đất chua khi đang nuôi trái', ph:4.9, stage:'nuoi_trai', expected:'protect-roots'},
  {label:'pH phù hợp, duy trì đất', ph:6.1, expected:'maintain'},
  {label:'pH cao, dừng bón vôi', ph:7.4, expected:'high-ph'},
  {label:'pH 4,2 ở ngoài miền mô hình', ph:4.2, expected:'lime-plan-pending'},
  {label:'Chưa có số pH', ph:null, expected:'no-ph'},
];
const crsCases = scenarios.map((s,i)=>{
  const stage=s.stage??'unknown';
  const result=choosePrioritySolution({garden:garden(stage,s.lime),tree,
    reading:s.ph===null?undefined:reading(s.ph,{manualMethod:'Máy đo pH (nhập tay)'}),
    standingWater:!!s.water,soilSheet:s.sheet,now});
  const id='CRS-'+String(i+1).padStart(2,'0');
  assert.equal(result.case,s.expected,id);
  assert.doesNotMatch(solutionText(result),SOLUTION_FORBIDDEN,id);
  assert.ok(result.steps.every(step=>step.what&&step.how&&step.where&&step.doneWhen),id);
  if(s.sheet)assert.ok(result.limePlan && result.limePlan.productKg>0,id);
  if(s.expected==='lime-plan-pending'||s.expected==='after-lime')assert.equal(result.limePlan,null,id);
  return {id,kind:'crs',label:s.label,isTestData:true,expected:s.expected,
    input:{ph:s.ph,stage,standingWater:!!s.water,limingHistory:s.lime??never,soilSheet:s.sheet??null},
    result:{case:result.case,title:result.title,why:result.why,crs:result.crsText,steps:result.steps,next:result.next,pending:result.pending,limePlan:result.limePlan,sources:result.sources}};
});

const soilScenarios = [
  {label:'Đất đọng ẩm, góc 4 ướt nhất',ph:4.9,moisture:[88,90,86,95],ec:1.8,stage:'nuoi_trai',metric:'moisture',status:'very-high',rule:'R-03',corner:4},
  {label:'Đất chua và EC cao',ph:4.9,moisture:[58,59,60,61],ec:1.8,metric:'ec',status:'very-high',rule:'R-02'},
  {label:'EC đúng mốc 1,5 dS/m',ph:6.2,moisture:[60,60,60,60],ec:1.5,metric:'ec',status:'ok',rule:'R-07'},
  {label:'Đất rất khô ngoài kỳ xiết nước',ph:6.2,moisture:[25,27,28,29],ec:.8,metric:'moisture',status:'very-low',rule:'R-05',corner:1},
  {label:'Ẩm 60% khi đang xiết nước',ph:6.2,moisture:[60,60,60,60],ec:1,stage:'xiet_nuoc',metric:'moisture',status:'high',rule:'R-04'},
  {label:'Ẩm 60% sau thu hoạch',ph:6.2,moisture:[60,60,60,60],ec:1,stage:'sau_thu_hoach',metric:'moisture',status:'ok',rule:'R-07'},
  {label:'Nhập pH tay, không có độ ẩm',ph:5.2,moisture:null,ec:null,metric:'moisture',status:'missing',rule:''},
  {label:'Nhập pH tay, không có EC',ph:5.2,moisture:null,ec:null,metric:'ec',status:'missing',rule:''},
];
const soilCases = soilScenarios.map((s,i)=>{
  const id='DAT-'+String(i+1).padStart(2,'0');
  const rows=[1,2,3,4].map((corner,j)=>reading(s.ph,{id:'r-'+corner,corner:corner as DetailedMeasurement['corner'],
    moisture:s.moisture?.[j],ec:s.ec??undefined,temperature:s.moisture?29:undefined,
    ...(s.moisture?{}:{manualMethod:'Máy đo pH (nhập tay)'})}));
  const found=treeSoilCare(garden(s.stage??'unknown'),tree.id,rows,{stage:s.stage as CareStage|undefined,now}).find(x=>x.metric===s.metric);
  assert.ok(found,id);
  assert.equal(found.status,s.status,id);
  assert.equal(found.rule,s.rule,id);
  if(s.corner)assert.equal(found.corner,s.corner,id);
  if(s.status==='missing')assert.equal(found.checkable,false,id);
  const {metric,status,rule,corner,value,unit,title,action,checkable,sources}=found;
  return {id,kind:'soil',label:s.label,isTestData:true,expected:s.status,
    input:{ph:s.ph,moisturePctByCorner:s.moisture,ecDsM:s.ec,stage:s.stage??'unknown'},
    result:{metric,status,rule,corner,value,unit,title,action,checkable,sources}};
});
const rows=[...crsCases,...soilCases];
assert.equal(new Set(rows.map(row=>row.id)).size,18);
assert.ok(rows.every(row=>row.result.sources.every(source=>/^https?:\/\//.test(source.url))));
const jsonl=rows.map(row=>JSON.stringify(row)).join('\n')+'\n';
writeFileSync(resolve(root,'tep/dao-tao/checklist-ca-kiem-thu.jsonl'),jsonl);

const escape = (value: unknown) => String(value??'—').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]!));
const stages:Record<string,string>={unknown:'Chưa ghi giai đoạn',sau_thu_hoach:'Sau thu hoạch',nuoi_trai:'Nuôi trái',xiet_nuoc:'Xiết nước'};
const inputText=(row:typeof rows[number])=>row.kind==='crs'&&'limingHistory' in row.input
  ? ['pH '+(row.input.ph?.toLocaleString('vi-VN')??'chưa có'),stages[row.input.stage],row.input.standingWater?'Có nước đọng':'Không ghi nhận nước đọng',row.input.soilSheet?'Có phiếu đất':'Thiếu phiếu đất'].join(' · ')
  : ['pH '+row.input.ph?.toLocaleString('vi-VN'),stages[row.input.stage],'Ẩm '+('moisturePctByCorner' in row.input ? row.input.moisturePctByCorner?.join(' / ')??'chưa có':'chưa có'),'EC '+('ecDsM' in row.input ? row.input.ecDsM?.toLocaleString('vi-VN')??'chưa có':'chưa có')].join(' · ');
const render=(row:typeof rows[number])=>{
  const result=row.result;
  const sources=[...new Map(result.sources.map(s=>[s.url,s])).values()];
  const body='steps' in result
    ? '<p>'+escape(result.crs)+'</p>'+ (result.steps.length?'<ol>'+result.steps.map(s=>'<li><b>'+escape(s.what)+'</b> · '+escape(s.how)+'<br><small>Vị trí '+escape(s.where)+' · Xong khi '+escape(s.doneWhen)+'</small></li>').join('')+'</ol>':'')+'<p>'+escape(result.pending??result.next)+'</p>'
    : '<p>'+escape(result.action)+(result.rule?' · Luật '+escape(result.rule):'')+'</p>';
  return '<details><summary>'+escape(row.id+' · '+row.label)+'</summary><p>'+escape(inputText(row))+'</p><p><b>'+escape(result.title)+'</b></p>'+body+
    (sources.length?'<ul>'+sources.map(s=>'<li><a href="'+escape(s.url)+'">'+escape(s.title)+'</a> · '+escape(s.scope)+'</li>').join('')+'</ul>':'')+'</details>';
};
const escSource = 'https://ppd.gov.vn/tin-moi-nhat-289/quy-trinh-canh-tac-sau-rieng-ben-vung-bao-dam-an-toan-thuc-pham.html';
const section='<div class="example" id="checklist-ca-kiem-thu"><h3>18 ca kiểm thử checklist và chăm sóc đất</h3><p>Dữ liệu giả lập có nhãn isTestData. Mỗi ca ghi đầu vào, kết quả mong đợi và đầu ra thật của bộ quy tắc trong mã nguồn. Bộ này dùng để kiểm thử và minh họa quá trình xây dựng luật.</p><p><a class="button" href="data:application/octet-stream;base64,'+Buffer.from(jsonl).toString('base64')+'" download="checklist-ca-kiem-thu.jsonl">Tải 18 ca JSONL</a></p><h4>10 ca Giải pháp CRS</h4>'+crsCases.map(render).join('')+'<h4>8 ca Chăm sóc đất</h4>'+soilCases.map(render).join('')+'</div>';
const dataPath=resolve(root,'Du_Lieu.html');
const data=readFileSync(dataPath,'utf8');
const marker='<a class="button" href="tep/dao-tao/checklist-quy-trinh.json">';
assert.ok(data.includes(marker));
const buttonIndex=data.indexOf(marker);
const insertion=data.lastIndexOf('<div class="buttons">',buttonIndex);
assert.ok(insertion>data.indexOf('id="checklist"'));
const dataWithoutOld=data.replace(/<div class="example" id="checklist-ca-kiem-thu">[\s\S]*?<\/div>/,'');
const cleanInsert=dataWithoutOld.lastIndexOf('<div class="buttons">',dataWithoutOld.indexOf(marker));
writeFileSync(dataPath,dataWithoutOld.slice(0,cleanInsert)+section+dataWithoutOld.slice(cleanInsert));
const trainPath=resolve(root,'Cach_Train.html');
const train=readFileSync(trainPath,'utf8');
const trainMarker='<pre>node --import tsx --test tests/solution-decision.test.ts';
assert.ok(train.includes(trainMarker));
if(!train.includes('Du_Lieu.html#checklist-ca-kiem-thu')){
 writeFileSync(trainPath,train.replace(trainMarker,'<p><a class="button" href="Du_Lieu.html#checklist-ca-kiem-thu">Xem 18 tình huống và kết quả ngay trên trang Dữ liệu</a></p><p>Để bổ sung ca, đặt trước nhánh hoặc trạng thái mong đợi, chạy lại luật với dữ liệu giả lập rồi đối chiếu đầu ra và nguồn. Ví dụ nguồn kỹ thuật cho vôi theo giai đoạn <a href="'+escSource+'">Quy trình canh tác sầu riêng theo Quyết định 1899</a>.</p>'+trainMarker.replace('tests/solution-decision.test.ts','tests/solution-decision.test.ts tests/tree-soil-care.test.ts')));
}
console.log('Verified '+rows.length+' scenarios and generated data/training pages.');
