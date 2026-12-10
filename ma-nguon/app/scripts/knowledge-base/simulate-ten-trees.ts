import {writeFileSync} from 'node:fs';
import {buildEvidencePlanFromContext} from '../../src/services/evidenceSolutions';
import {crsFromPH,crsResearchBand,cdFromCRS,CD_RESEARCH_SAMPLES} from '../../src/utils/cdResearchModel';
import {KB_SOURCES,type KnowledgeContext} from '../../src/services/knowledgeProtocolSelector';
import {limeProductForRing} from '../../src/utils/limePrescription';

type Scenario = {
 age:number; height:number; canopy:number; ph:number; ec:number; moisture:number; temp:number;
 stage:string; soil:string; lime:'never'|'applied'|'unknown'; note:string;
 previousEc?:number; drySeason?:boolean; water?:boolean; fruitCd?:number;
};
const cases:Scenario[]=[
 {age:8,height:6.2,canopy:5.4,ph:6.8,ec:.78,moisture:54,temp:28.6,stage:'nuoi_trai',soil:'loam',lime:'never',note:'pH trên khoảng quản lý tham khảo'},
 {age:10,height:7.5,canopy:6.1,ph:5.9,ec:.92,moisture:55,temp:28.8,stage:'truoc_thu_hoach',soil:'silty_clay',lime:'applied',fruitCd:.062,note:'Có phiếu ICP-MS thịt quả vượt mốc đối chiếu'},
 {age:6,height:4.8,canopy:4.1,ph:5.7,ec:.65,moisture:18,temp:36.2,stage:'ra_hoa',soil:'loam',lime:'never',note:'Đang ra hoa, điểm đo khô và nóng'},
 {age:9,height:6.9,canopy:6.0,ph:5.6,ec:2.65,moisture:54,temp:30.2,stage:'nuoi_trai',soil:'silty_clay',lime:'applied',previousEc:1.1,drySeason:true,note:'EC khối đất tăng từ 1,1 lên 2,65 dS/m, có nguy cơ mặn'},
 {age:5,height:4.3,canopy:3.6,ph:5.1,ec:.72,moisture:56,temp:29.1,stage:'ra_dot',soil:'silty_clay',lime:'unknown',note:'Chưa rõ vườn đã bón vôi hay chưa'},
 {age:7,height:5.6,canopy:4.9,ph:4.9,ec:.72,moisture:58,temp:29.5,stage:'sau_thu_hoach',soil:'silty_clay',lime:'never',note:'Đất ráo, vườn chưa bón vôi'},
 {age:7,height:5.6,canopy:4.9,ph:4.9,ec:.72,moisture:58,temp:29.5,stage:'sau_thu_hoach',soil:'silty_clay',lime:'applied',note:'Cùng đầu vào với cây 06, khác lịch sử vôi'},
 {age:4,height:3.7,canopy:3.1,ph:4.75,ec:.48,moisture:42,temp:31,stage:'ra_dot',soil:'sandy_loam',lime:'never',note:'Đất thịt pha cát, chưa bón vôi'},
 {age:8,height:6.3,canopy:5.6,ph:4.6,ec:.95,moisture:88,temp:27.5,stage:'ra_dot',soil:'silty_clay',lime:'unknown',water:true,note:'Xác nhận nước đọng quanh gốc sau mưa'},
 {age:11,height:7.8,canopy:6.5,ph:4.5,ec:.73,moisture:57,temp:29.2,stage:'sau_thu_hoach',soil:'silty_clay',lime:'never',note:'CRS rất cao, mặt đất ráo, chưa bón vôi'},
];
const now=Date.parse('2026-11-13T17:00:00+07:00');
const probeNpk=[[47,24,73],[42,35,70],[28,16,41],[54,31,86],[31,14,45],[35,19,53],[36,19,52],[25,12,37],[40,21,59],[29,13,43]];
const beforeLime={ph:4.65,ec:0.69,moisture:56,npk:[34,18,51],date:'25/10/2026'};
// A synthetic lab prescription expressed as pure CaCO₃ equivalent per hectare
// of treated surface. This is a conversion example, not a pH-to-dose model.
const limePrescription={kgCaCo3EquivalentPerHa:1000,innerRadiusM:0.5,outerRadiusM:2.45,ccePercent:90};
const {areaM2:treatedArea,productKg:limeProductKg}=limeProductForRing(limePrescription.kgCaCo3EquivalentPerHa,limePrescription.innerRadiusM,limePrescription.outerRadiusM,limePrescription.ccePercent)!;
const vn=(n:number,d=2)=>n.toLocaleString('vi-VN',{maximumFractionDigits:d});
const stages:Record<string,string>={nuoi_trai:'Nuôi trái',truoc_thu_hoach:'Trước thu hoạch',ra_hoa:'Ra hoa',ra_dot:'Ra đọt',sau_thu_hoach:'Sau thu hoạch'};
const soils:Record<string,string>={loam:'Thịt trung bình',silty_clay:'Sét pha thịt',sandy_loam:'Thịt pha cát'};
const e=(v:string)=>v.replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]!));
const list=(items:string[])=>'<ul>'+items.map(x=>'<li>'+e(x)+'</li>').join('')+'</ul>';
const control=CD_RESEARCH_SAMPLES[0];
const lastTreatment=CD_RESEARCH_SAMPLES.at(-1)!;
const reduction=(1-lastTreatment.cMeasured/control.cMeasured)*100;
const labComparison=`<article id="lab"><h2>Đối chiếu Cd hòa tan trong thí nghiệm của nhóm</h2>
<p><strong>Giảm ${vn(reduction)}% giữa mẫu không vôi và nghiệm thức CaCO₃ cao nhất.</strong> Cd hòa tan ghi trong bộ hiệu chỉnh: ${vn(control.cMeasured,4)} → ${vn(lastTreatment.cMeasured,4)} µg/kg đất khô. Các hàng dưới là các nghiệm thức riêng của cùng bộ dữ liệu, không phải các ngày theo dõi trên một cây.</p>
<div class="scroll"><table><thead><tr><th>CaCO₃ (g/20 g đất khô)</th><th>pH đo</th><th>Cd hòa tan ghi nhận (µg/kg đất khô)</th><th>Giảm so với đối chứng</th></tr></thead><tbody>${CD_RESEARCH_SAMPLES.map(x=>`<tr><td>${vn(x.L,3)}</td><td>${vn(x.phMeasured,3)}</td><td>${vn(x.cMeasured,4)}</td><td>${vn((1-x.cMeasured/control.cMeasured)*100)}%</td></tr>`).join('')}</tbody></table></div>
<p>Nguồn nội bộ: Số liệu Cd FPT.xlsx, 8 nhóm nghiệm thức lưu trong bộ hiệu chỉnh CDGuard. Mức cao nhất trong bảng chỉ thuộc thí nghiệm, không dùng để quy đổi sang liều ngoài vườn. Bộ số này chưa xác nhận mức giảm Cd tổng hoặc Cd trong quả.</p>
<p>Bằng chứng bổ sung: <a href="https://www.sciencedirect.com/science/article/pii/S0304389420312334">Thí nghiệm cột đất về vôi và vận chuyển Cd hòa tan</a>.</p></article>`;
const results=cases.map((s,i)=>{
 const id=String(i+1).padStart(2,'0'),name='Cây '+id,corner=i%4+1;
 const [nRaw,pRaw,kRaw]=probeNpk[i];
 const context:KnowledgeContext={
  gardenContext:{gardenId:'VUON-THU-'+id,gardenName:'Vườn mô phỏng '+id,soilTexture:s.soil,
   waterCondition:{salinityRiskSeason:s.drySeason??false},limingHistoryShared:{status:s.lime,scope:'garden_shared',...(s.lime==='applied'?{product:'CaCO₃',amountKg:2,appliedOn:'2026-10-26'}:{})}},
  treeContext:{treeId:'T-THU-'+id,treeName:name,growthStage:s.stage,corner,siteContext:s.water?'C_LOW_SPOT':'B_MID_BED',
   measurement:{measurementId:'M-THU-'+id,measuredAt:new Date(now-60000).toISOString(),method:'es_soil_7in1',ecMethod:'bulk_probe',depthCm:15,ph:s.ph,ecDsM:s.ec,moisturePct:s.moisture,tempC:s.temp,nRaw,pRaw,kRaw,standingWater:s.water??false,qualityFlags:[]},
   comparableHistory:{comparable:s.previousEc!==undefined||id==='07',previousEcDsM:id==='07'?beforeLime.ec:s.previousEc??null,previousPh:id==='07'?beforeLime.ph:null},recentActions:s.lime==='applied'?[{actionType:'lime',description:'CaCO₃, 2 kg ghi trong hồ sơ chung của vườn mô phỏng',performedOn:'2026-10-26'}]:[],leafObservation:null,
   labResults:s.fruitCd===undefined?null:{cdFruitMgKgFresh:s.fruitCd,cdFruitMethod:'ICP-MS',sampledAt:'2026-11-10',belowLoq:false}},
 };
 const raw=crsFromPH(s.ph)!;
 return {id,name,s,context,raw,band:crsResearchBand(raw).label,cd:cdFromCRS(raw),plan:buildEvidencePlanFromContext(context,now)};
});
type Checkpoint={day:number;ph:number;ec:number;moisture:number;event:string;drained?:boolean;limeRecorded?:boolean};
const timelines:Checkpoint[][]=[
 [{day:14,ph:6.8,ec:.78,moisture:54,event:'Giữ cách chăm sóc hiện tại, không bón vôi'},{day:45,ph:6.7,ec:.76,moisture:55,event:'Quan sát định kỳ'}],
 [{day:7,ph:5.9,ec:.90,moisture:55,event:'Tách lô và giữ phiếu xét nghiệm'},{day:45,ph:6.1,ec:.87,moisture:56,event:'Chưa có phiếu quả mới, giữ trạng thái đối chiếu lô'}],
 [{day:2,ph:5.7,ec:.65,moisture:37,event:'Kiểm tra béc và điều chỉnh tưới'},{day:8,ph:5.7,ec:.66,moisture:48,event:'Đất ẩm hơn, tiếp tục quan sát hoa'}],
 [{day:3,ph:5.6,ec:1.9,moisture:56,event:'Đã rà nguồn nước, lấy số EC đất mới'},{day:18,ph:5.6,ec:1.1,moisture:54,event:'Theo dõi EC sau thay đổi nguồn tưới'}],
 [{day:7,ph:5.1,ec:.71,moisture:54,event:'Vẫn đang rà nhật ký vôi chung'},{day:28,ph:5.0,ec:.74,moisture:56,event:'Chưa xác nhận được lịch sử vôi'}],
 [{day:14,ph:5.02,ec:.75,moisture:57,event:'Giả lập đã bón 2,01 kg theo phiếu của Cây 06',limeRecorded:true},{day:45,ph:5.3,ec:.73,moisture:58,event:'Đối chiếu pH sau xử lý'},{day:90,ph:5.55,ec:.72,moisture:58,event:'pH giả lập đã vào khoảng quản lý tham khảo'}],
 [{day:21,ph:4.9,ec:.72,moisture:58,event:'Kiểm tra vùng bón cũ, pH giữ nguyên'},{day:60,ph:4.87,ec:.74,moisture:55,event:'pH giả lập giảm nhẹ, cần rà điều kiện vùng rễ'}],
 [{day:10,ph:4.75,ec:.49,moisture:47,event:'Đã rà vật liệu hữu cơ và lấy mẫu đất'},{day:60,ph:4.9,ec:.48,moisture:50,event:'Đối chiếu số đo mới và tình trạng đất'}],
 [{day:2,ph:4.6,ec:.94,moisture:85,event:'Khơi rãnh, nước vẫn còn đọng'},{day:6,ph:4.55,ec:.92,moisture:64,event:'Nước đã rút, rà lịch sử vôi và pH',drained:true},{day:30,ph:4.7,ec:.82,moisture:55,event:'Theo dõi vùng rễ sau khi hết úng',drained:true}],
 [{day:7,ph:4.5,ec:.72,moisture:57,event:'Chuẩn bị phiếu nhu cầu vôi, chưa bón'},{day:30,ph:4.5,ec:.74,moisture:55,event:'Chưa có đủ dữ kiện chọn lượng, CRS giữ nguyên'},{day:75,ph:4.48,ec:.75,moisture:53,event:'pH giả lập giảm, ưu tiên rà lại điều kiện đất'}],
];

function timelineCard(context:KnowledgeContext, baseline:number, points:Checkpoint[]){
 const initial=context.treeContext.measurement!;
 const anchors=[{day:0,ph:initial.ph!,ec:initial.ecDsM!,moisture:initial.moisturePct!,event:'Số đo ban đầu'},...points];
 const daily=Array.from({length:anchors.at(-1)!.day+1},(_,day)=>{
  const end=anchors.findIndex(point=>point.day>=day);
  if(anchors[end].day===day)return anchors[end];
  const a=anchors[end-1],b=anchors[end],t=(day-a.day)/(b.day-a.day);
  return {day,ph:a.ph+(b.ph-a.ph)*t,ec:a.ec+(b.ec-a.ec)*t,moisture:a.moisture+(b.moisture-a.moisture)*t,event:'Nội suy để xem kịch bản'};
 });
 const rows=points.map(point=>{
  const at=now+point.day*86400000;
  const next=structuredClone(context);
  const m=next.treeContext.measurement!;
  Object.assign(m,{measurementId:m.measurementId+'-D'+point.day,measuredAt:new Date(at).toISOString(),ph:point.ph,ecDsM:point.ec,moisturePct:point.moisture});
  if(point.drained)m.standingWater=false;
  if(points.some(p=>p.day<=point.day&&p.limeRecorded)){
   Object.assign(next.gardenContext.limingHistoryShared,{status:'applied',product:'Vôi CCE 90%',amountKg:limeProductKg,appliedOn:'2026-11-13'});
  }
  const nextPlan=buildEvidencePlanFromContext(next,at);
  const score=crsFromPH(point.ph)!;
  const delta=score-baseline;
  const nextFollow=nextPlan.followUp;
  const follow=nextFollow.earliestDays===null?'Chưa xác định ngày cố định':`${nextFollow.earliestDays}–${nextFollow.latestDays??nextFollow.earliestDays} ngày`;
  return `<tr><td>Ngày ${point.day}<br>${e(point.event)}</td><td>pH ${vn(point.ph)} · EC ${vn(point.ec)} dS/m · Ẩm ${vn(point.moisture)}%<br><strong>CRS ${vn(score)}</strong> (${delta>0?'+':''}${vn(delta)} điểm so với ban đầu)</td><td>${list(nextPlan.selectedActions.map(a=>a.title))}<small>${follow} · ${e(nextFollow.triggerEvent)}</small></td></tr>`;
 }).join('');
 const max=daily.at(-1)!.day;
 const levels=daily.map(x=>crsFromPH(x.ph)!);
 const chart=levels.map((score,day)=>`${10+day/max*380},${110-score}`).join(' ');
 return `<details open><summary>Diễn biến ngắn và dài ngày</summary><p>Mốc ngày và số đo bên dưới là đầu vào giả lập. Mỗi mốc tính CRS từ pH mới và chạy lại bộ chọn việc.</p><div class="scroll"><table><thead><tr><th>Mốc và việc đã làm</th><th>Số đo tại cùng góc</th><th>Checklist sau khi có số mới</th></tr></thead><tbody>${rows}</tbody></table></div>
 <details><summary>Xem CRS từng ngày · ngày 0 đến ${max}</summary><p>Đường CRS từ 0 đến 100 điểm. Giá trị giữa hai mốc là nội suy pH trong kịch bản, dùng để minh họa đường diễn biến.</p>
 <svg viewBox="0 0 400 120" width="400" style="max-width:100%" role="img" aria-label="Đường CRS theo ngày"><rect x="10" y="10" width="380" height="100" fill="#edf6ef"/><polyline points="${chart}" fill="none" stroke="#147850" stroke-width="2"/></svg>
 <div class="scroll"><table><thead><tr><th>Ngày</th><th>pH giả lập</th><th>CRS</th><th>Ghi chú</th></tr></thead><tbody>${daily.map((x,i)=>`<tr><td>${x.day}</td><td>${vn(x.ph,3)}</td><td>${vn(levels[i])}</td><td>${e(x.event)}</td></tr>`).join('')}</tbody></table></div></details></details>`;
}

const cards=results.map(({id,name,s,context,raw,band,cd,plan},index)=>{
 const f=plan.followUp;
 const m=context.treeContext.measurement!;
 const lime=context.gardenContext.limingHistoryShared;
 const refs=KB_SOURCES.filter(x=>new Set([...plan.sources.map(y=>y.sourceId),...f.sourceIds]).has(x.sourceId));
 return `<article id="c${id}"><h2>${name} · CRS ${vn(raw)}/100 <small>${band}</small></h2>
 <p>${s.age} tuổi · cao ${vn(s.height)} m · tán rộng ${vn(s.canopy)} m · ${stages[s.stage]} · ${soils[s.soil]}</p>
 <p>Góc ${context.treeContext.corner}, sâu 15 cm · pH ${vn(s.ph)} · EC ${vn(s.ec)} dS/m · Ẩm ${vn(s.moisture)}% · ${vn(s.temp)} °C · Cd ước tính ${vn(cd,4)} µg/kg</p>
 <p><b>N/P/K đầu dò:</b> N ${m.nRaw} · P ${m.pRaw} · K ${m.kRaw} (số thô mô phỏng, chỉ tham khảo)</p>
 <p><b>Vôi chung vườn:</b> ${lime.status==='applied'?'Đã bón '+lime.product+' ngày 26/10/2026 · '+lime.amountKg+' kg ghi trong hồ sơ vườn mô phỏng':lime.status==='never'?'Chưa bón':'Chưa rõ lịch sử'}</p>
 ${id==='06'?`<details open><summary>Tính lượng vôi cho vùng dưới tán · phiếu và nhãn mô phỏng</summary>
 <ul><li>Phiếu mẫu đất giả lập: ${vn(limePrescription.kgCaCo3EquivalentPerHa)} kg CaCO₃ tương đương/ha diện tích xử lý.</li>
 <li>Vùng rải đã xác định trong ca thử: bán kính trong ${vn(limePrescription.innerRadiusM)} m, bán kính ngoài ${vn(limePrescription.outerRadiusM)} m. Diện tích = π × (r ngoài² − r trong²) = ${vn(treatedArea)} m².</li>
 <li>Vôi trên nhãn giả lập có CCE ${limePrescription.ccePercent}% (khả năng trung hòa so với CaCO₃ tinh khiết).</li></ul>
 <p><b>Lượng sản phẩm quy đổi: ${vn(limeProductKg)} kg cho vùng rải của Cây 06.</b> Tính bằng mức trên phiếu × diện tích vùng rải ÷ 10.000 ÷ (CCE/100).</p>
 <p>Áp dụng phép quy đổi này khi phiếu ghi theo CaCO₃ tương đương. Nếu phiếu đã ghi lượng của đúng sản phẩm, dùng trực tiếp lượng đó theo diện tích. Cây 07 đã bón nên đối chiếu nhật ký trước khi cân nhắc bón thêm.</p></details>`:''}
 ${id==='07'?`<details open><summary>Nhật ký trước và sau bón vôi · cùng góc, cùng độ sâu</summary>
 <ul><li>Trước bón · ${beforeLime.date}: pH ${vn(beforeLime.ph)}, CRS ${vn(crsFromPH(beforeLime.ph)!)}, EC ${vn(beforeLime.ec)} dS/m, ẩm ${beforeLime.moisture}%, N/P/K ${beforeLime.npk.join(' / ')}.</li>
 <li>26/10/2026: ghi nhận bón CaCO₃ trong hồ sơ chung vườn. Lượng đã ghi không phải liều app đề xuất cho cây.</li>
 <li>Sau bón · 13/11/2026: pH ${vn(s.ph)}, CRS ${vn(raw)}, EC ${vn(s.ec)} dS/m, ẩm ${s.moisture}%, N/P/K ${m.nRaw} / ${m.pRaw} / ${m.kRaw}.</li></ul>
 <p>Hai lần đo là dữ liệu mô phỏng. Chênh lệch pH/CRS chưa xác nhận Cd trong đất hoặc quả đã giảm.</p></details>`:''}
 <p>${e(s.note)}${s.fruitCd===undefined?'':` · Cd thịt quả ${vn(s.fruitCd,3)} mg/kg tươi`}</p>
 <h3>Việc bộ chọn đề xuất</h3>${list(plan.selectedActions.map(x=>x.title))}
 <details><summary>Các bước và tài liệu</summary>${list(plan.steps)}
 <p>${refs.map(x=>x.urlOrDoi.startsWith('https://')?`<a href="${e(x.urlOrDoi)}">${x.sourceId}</a>`:x.sourceId).join(' · ')}</p></details>
 <h3>Kiểm tra sau xử lý</h3><p>${f.earliestDays===null?'Chưa xác định ngày cố định':`${f.earliestDays}–${f.latestDays??f.earliestDays} ngày`} · ${e(f.triggerEvent)}</p>${list(f.measurements)}
 ${f.delayConditions.length?`<p>Hoãn khi ${e(f.delayConditions.join(' · '))}</p>`:''}
 ${timelineCard(context,raw,timelines[index])}</article>`;
}).join('');
const html=`<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CDGuard · 10 cây mô phỏng</title><style>
body{font:16px/1.55 system-ui;background:#f3f8f5;color:#143b2e;margin:0}main{max-width:1080px;margin:auto;padding:22px}article{background:white;border:1px solid #cbded3;border-radius:15px;padding:18px;margin:18px 0}h2,h3,p{margin:8px 0}small{font-size:.8em}nav{display:flex;flex-wrap:wrap;gap:10px}a{color:#176445}nav a{padding:6px 10px;background:white;border-radius:7px}summary{cursor:pointer;font-weight:700}li{margin:5px 0}.scroll{overflow-x:auto}table{width:100%;min-width:640px;border-collapse:collapse}th,td{padding:10px;vertical-align:top;text-align:left;border:1px solid #cbded3}th{background:#e7f2eb}td ul{padding-left:19px;margin:0 0 8px}
</style><main><h1>CDGuard · 10 cây mô phỏng</h1><p>Dữ liệu tổng hợp chạy qua bộ chọn giải pháp hiện tại. Mỗi cây có pH, EC, ẩm, nhiệt và N/P/K giả lập. N/P/K đầu dò chỉ để tham khảo. Mở Cây 07 để xem nhật ký trước và sau bón vôi.</p><nav><a href="#lab">Đối chiếu thí nghiệm thật</a>${results.map(({id,name,raw})=>`<a href="#c${id}">${name} · ${vn(raw)}</a>`).join('')}</nav>${labComparison}${cards}</main></html>`;
const output=process.argv[2];
if(!output)throw new Error('Cần chỉ định đường dẫn HTML đầu ra.');
writeFileSync(output,html);
console.table(results.map(({name,raw,plan})=>({name,CRS:vn(raw),protocol:plan.protocolId,days:plan.followUp.earliestDays,actions:plan.selectedActions.map(x=>x.actionId).join(', ')})));
