import {formatCrSValue} from '../services/crsPresentation';
import {useDisplayMode} from '../services/displayMode';
import {phiYenReview} from '../data/phiYenReadings';
import React,{useEffect,useMemo,useState} from 'react';
import {ResponsiveContainer,ComposedChart,Line,XAxis,YAxis,Tooltip,Legend,CartesianGrid} from 'recharts';
import type {Garden} from '../types';
import {roomStorageService,type DetailedMeasurement} from '../services/roomStorageService';
import {effectiveTreeGarden} from '../services/treeCareContext';
import {soilTextureLabel} from '../config/soilParams';
import {limingSummary} from '../services/gardenLiming';
import {readingPhIndex} from '../services/phIndex';
import {researchRecordLabel} from '../services/fptResearchGarden';
import {CD_MODEL,CRS_ILLUSTRATION,calculateCdResearch,crsFromPH,cdFromCRS,crsResearchBand,type CdResearchResult} from '../utils/cdResearchModel';
import {readCdAnalyses,saveCdAnalysis,exportCdAnalyses,type CdSavedAnalysis} from '../services/cdResearchHistory';
import {DurianPhSummary} from './DurianPhSummary';
import {IncrementalCdResult} from './IncrementalCdResult';
import {CrsLimeResearch} from './CrsLimeResearch';
import type {gardenCrsOverview} from '../services/gardenOverview';
import {EvidenceSolutionsPanel} from './EvidenceSolutionsPanel';

const initialResearchView=()=>typeof window!=='undefined'&&new URLSearchParams(window.location?.search||'').get('solutions')==='1'?'solutions':'result';
const number=(value:number|null,digits=3)=>value===null?'—':value.toLocaleString('vi-VN',{maximumFractionDigits:digits});
export function CdResearchResultView({result,shortLabel=false,readingSelector,hideScore=false}:{result:CdResearchResult;shortLabel?:boolean;readingSelector?:React.ReactNode;hideScore?:boolean}) {
 return <section className="space-y-3 rounded-2xl border bg-white p-4" aria-label="Kết quả mô hình Cd">
  <h3 className="font-extrabold">{result.input.mode==='measured'?'Kết quả từ pH đã đo':'Phân tích cũ · chỉ đọc'}</h3>
  {!hideScore&&<div className="rounded-2xl border-2 p-3 text-center" style={{borderColor:result.band.color,color:result.band.color}}><span className="text-sm font-bold">{shortLabel?'Điểm CRS':'CRS (Dự đoán độ linh động Cadimi)'}</span><b className="my-1 block text-4xl">{number(result.crsDisplay,2)} <small className="text-base">/100</small></b><strong>{result.band.label}</strong><p className="text-sm">{result.L!==null?'pH + Vôi':'Chỉ pH'}</p><p className="text-sm font-semibold">Cd linh động dự đoán {number(result.cPred,4)} {result.cdUnit}</p>{result.crsDisplay!==null&&<><div role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={result.crsDisplay} aria-label="Thanh CRS giới hạn hiển thị 0 đến 100" className="mt-3 h-3 overflow-hidden rounded-full bg-slate-200"><div className="h-full" style={{width:`${result.crsDisplay}%`,backgroundColor:result.band.color}}/></div><div className="mt-1 flex justify-between text-xs"><span>0</span><span>25</span><span>50</span><span>75</span><span>100</span></div></>}</div>}
  {readingSelector}
  <DurianPhSummary ph={result.input.phMeasured}/>
  <div className="rounded-xl bg-emerald-50 p-3"><h4 className="text-sm font-bold">Cd linh động · dự đoán</h4><b className="text-2xl">{number(result.cPred,4)}</b><p className="text-xs">{result.cdUnit} · Cd linh động là phần cadimi dễ hòa tan trong đất, được app dự đoán từ {result.L!==null?'pH và lịch sử vôi':'pH'}</p><p className="mt-1 text-xs">Không phải số đo Cd trực tiếp hoặc kết quả xét nghiệm.</p></div>
  <p className={`rounded-xl p-3 text-sm ${result.status==='research'?'bg-slate-50':'bg-amber-50 text-amber-950'}`}>{result.status==='research'?'pH nằm trong khoảng đã dùng xây dựng công thức. Kết quả còn thử nghiệm, chưa được kiểm tra độc lập ngoài vườn.':result.reasons.join(' ')}</p>
  <p className="text-xs text-slate-600">{CRS_ILLUSTRATION}</p>
  <details className="cdg-disclosure text-sm"><summary>Giải thích thêm &amp; cách tính</summary><div className="space-y-2"><p>{result.band.advice}</p><p>Công thức CRS đang dùng: {result.L!==null?`Nhánh kết hợp pH + vôi (L = ${number(result.L,3)})`:'Nhánh theo pH (L = 0)'}.{result.input.limeSelectionNote?` ${result.input.limeSelectionNote}`:''}</p><p>pH đã đo: {number(result.input.phMeasured)} · pH dùng tính: {number(result.phUsed)}</p><p>Điểm tính trước khi giới hạn thang: {number(result.crsRaw,6)} · CRS hiển thị: {number(result.crsDisplay,2)}. Cd dự đoán dùng điểm tính đầy đủ, không dùng điểm đã giới hạn trong thang 0–100.</p><p>Cd = CRS × C_ref / 100 · C_ref = {number(result.cRef,5)} {result.cdUnit} (Cd của mẫu đối chứng chưa bón vôi)</p><p>Kết quả không thay thế xét nghiệm Cd, không suy Cd tổng, Cd trong cây hay quả. pH phù hợp cho cây được đánh giá riêng với CRS.</p><p className="break-all text-xs">Phiên bản: {result.version}</p></div></details>
 </section>;
}
export function CdResearchCharts(){
 const [chart,setChart]=useState('ph');
 const data=Array.from({length:201},(_,i)=>{const x=3+6*i/200,raw=crsFromPH(x);return {x,model:raw===null||raw>100?null:chart==='ph'?raw:cdFromCRS(raw)};});
 const yLabel=chart==='ph'?'CRS (0–100)':'Cd dự đoán (µg/kg)';
 return <section className="space-y-3"><nav className="flex flex-wrap gap-2" aria-label="Biểu đồ mô hình">{[['ph','CRS / pH đo'],['cd','Cd dự đoán / pH đo']].map(([key,label])=><button type="button" className={`min-h-11 rounded-xl border px-3 text-sm font-bold ${chart===key?'bg-emerald-900 text-white':'bg-white'}`} aria-pressed={chart===key} key={key} onClick={()=>setChart(key)}>{label}</button>)}</nav><div className="h-72" role="img" aria-label={`${yLabel} theo pH thực đo`}><ResponsiveContainer width="100%" height="100%"><ComposedChart data={data} margin={{left:10,right:12,top:15,bottom:28}}><CartesianGrid strokeDasharray="3 3"/><XAxis type="number" dataKey="x" domain={[3,9]} label={{value:'pH thực đo (pH)',position:'bottom',offset:10,fontSize:11}} tickFormatter={n=>Number(n).toLocaleString('vi-VN',{maximumFractionDigits:1})} fontSize={11}/><YAxis width={55} label={{value:yLabel,angle:-90,position:'insideLeft',fontSize:11}} fontSize={11}/><Tooltip/><Legend verticalAlign="top"/><Line dataKey="model" name="Mô hình từ pH đo" stroke="#166534" dot={false} isAnimationActive={false}/></ComposedChart></ResponsiveContainer></div><p className="text-xs text-slate-600">Đường cong từ công thức hiện tại; không phải dữ liệu vừa đo của vườn. Đường cong bỏ trống khi CRS vượt 100 (pH dưới 4,445) hoặc pH ≤ 4,05. Không phải đồ thị dự báo theo thời gian.</p></section>;
}
export function CdResearchPanel({garden,records,treeId,illustration=false,heading,onSolutions,gardenSummary,countLabel,onSelectReading,selectedReadingId}:{garden:Garden;heading?:string;onSolutions?:(reading?:DetailedMeasurement)=>void;gardenSummary?:ReturnType<typeof gardenCrsOverview>;countLabel?:string;onSelectReading?:(reading?:DetailedMeasurement)=>void;selectedReadingId?:string;records:DetailedMeasurement[];treeId?:string;illustration?:boolean}) {
 const displayMode=useDisplayMode();
 const scoped=useMemo(()=>records.filter(r=>!r.researchSource&&!phiYenReview(r).excluded&&r.gardenId===garden.id&&(!treeId||r.spotId===treeId)).sort((a,b)=>b.timestamp-a.timestamp),[records,garden.id,treeId]);
 const [recordId,setRecordId]=useState('');
 const [history,setHistory]=useState<CdSavedAnalysis[]>([]),[notice,setNotice]=useState(''),[savedView,setView]=useState(initialResearchView);
 const view=onSolutions?'result':savedView;
 useEffect(()=>{setRecordId('');setView(initialResearchView());try{setHistory(illustration?[]:readCdAnalyses(garden.id,treeId));}catch(e){setNotice(String(e));}},[garden.id,treeId,illustration]);
 const record=scoped.find(r=>r.id===(selectedReadingId??recordId))||scoped[0];
 const allHistory=[...scoped.filter(r=>r.cdAnalysis).map(r=>({...r.cdAnalysis!,id:`source-${r.id}`,gardenId:r.gardenId,treeId:r.spotId,ownerScope:'source-import'})),...history].filter(r=>!r.input.researchSource);
 const context=record?.soilContext;
 const now=Date.now();
 const tree=record&&typeof localStorage!=='undefined'?roomStorageService.getTreeLocations(garden.id).find(t=>t.id===record.spotId):undefined;
 const indexInput=readingPhIndex(effectiveTreeGarden(garden,tree),record,now).analysis?.input;
 const result=calculateCdResearch({mode:'measured',phMeasured:record?.ph??null,measuredAt:record?.timestamp??null,source:record?.researchSource?`${record.researchSource.sourceFile} · ${record.researchSource.sheet}!${record.researchSource.phCell}`:illustration?'Dữ liệu minh họa':record?.manualMethod?record.manualMethod:record?.deviceId?'Cảm biến ESP32 / Firebase':'Bản ghi đã lưu · nguồn chưa xác nhận',gardenId:garden.id,treeId:record?.spotId??treeId??null,measurementId:record?.id??null,soilTexture:context?.soilTexture??'unknown',clayPercent:context?.clayPercent??null,soilContext:context??null,researchSource:record?.researchSource,limeAmount:null,limeUnit:null,confirmedZero:false,sameExperimentalConditions:false,limingL:indexInput?.limingL,limeSelectionNote:indexInput?.limeSelectionNote,...(record?{sensors:{ec:record.ec,moisture:record.moisture,temperature:record.temperature}}:{})},now);
 const readingSelector=<label className="block text-sm font-bold">Lần đo đang xem<select aria-label="Lần đo đầu vào" className="mt-1 min-h-12 w-full rounded-xl border bg-white px-2" value={record?.id??''} onChange={e=>{const id=e.target.value;setRecordId(id);onSelectReading?.(scoped.find(row=>row.id===id));}}>{!scoped.length&&<option value="">Chưa có lần đo</option>}{scoped.map(r=><option key={r.id} value={r.id}>{r.locationName} · {researchRecordLabel(r)} · pH {formatCrSValue(r.ph)}</option>)}</select></label>;
 const band=crsResearchBand(gardenSummary?.meanCrs??null);
 return <section className="space-y-3" data-research-panel>{(!onSolutions||!gardenSummary)&&<header className={onSolutions?'sr-only':undefined}><h2 className="text-xl font-extrabold">{heading??'CRS (Dự đoán độ linh động Cadimi)'}</h2><p className="text-xs text-slate-600">Từ số đo đã lưu · không phải số trực tiếp</p></header>}
 {!onSolutions&&<nav className="flex flex-wrap gap-2">{[['result','Kết quả'],['solutions','Giải pháp'],['charts','Đồ thị'],['history','Lịch sử'],...(!treeId?[['lime','Đối chiếu vôi']]:[])].map(([id,label])=><button type="button" className={`min-h-11 rounded-xl border px-3 font-bold ${view===id?'bg-emerald-900 text-white':'bg-white'}`} key={id} onClick={()=>setView(id)} aria-pressed={view===id}>{label}</button>)}</nav>}
 {view==='lime'&&readingSelector}
 {view==='result'&&<>
 {gardenSummary&&<section className="space-y-2 rounded-2xl border-2 bg-white p-3" style={{borderColor:band.color}} aria-label="CRS trung bình toàn vườn">
  <h2 className="font-extrabold">CRS trung bình toàn vườn</h2>
  <div className="flex flex-wrap items-baseline gap-x-2" style={{color:band.color}}><b className="text-4xl leading-none">{number(gardenSummary.meanCrs,1)} <small className="text-base">/ 100</small></b><strong>{band.label}</strong></div>
  <p className="text-sm">pH trung bình {number(gardenSummary.meanPh,2)} · {gardenSummary.phCount} cây{gardenSummary.crsCount!==gardenSummary.phCount?` · ${gardenSummary.crsCount} cây tính CRS`:''}</p>
  <p className="text-xs text-slate-600">{countLabel}</p>
  <p className="border-t border-emerald-100 pt-2 text-sm"><b>Lần đo đang xem</b>{record?` · ${record.locationName}${record.corner?` · Góc ${record.corner}`:''}`:' · Chưa có lần đo'}<br/>CRS <b>{number(result.crsDisplay,1)} / 100</b>{result.crsDisplay!==null?` · ${result.band.label} · ${result.L!==null?'pH + Vôi':'Chỉ pH'}`:''}</p>
 </section>}
 <CdResearchResultView result={result} shortLabel={!!heading||!!onSolutions} hideScore={!!gardenSummary} readingSelector={readingSelector}/>
 <button type="button" className="cdg-primary-button w-full" onClick={()=>onSolutions?onSolutions(record):setView('solutions')}>Xem giải pháp có nguồn →</button>
 {!illustration&&displayMode==='research'&&<IncrementalCdResult garden={garden} reading={record}/>}
 <details className="cdg-disclosure text-sm"><summary>Thông tin lần đo</summary><p className="text-xs">Nguồn: {result.input.source}. Thời điểm đo: {record?researchRecordLabel(record):'chưa có'}.</p>{context?<><p>Sa cấu: {soilTextureLabel(context.soilTexture)}</p><p>Vôi: {limingSummary(context.limingHistory)}</p></>:<p>Lần đo cũ chưa lưu kèm sa cấu/vôi. Không tự gán hồ sơ vườn hiện tại vào lịch sử.</p>}<p>Vôi và sa cấu trong hồ sơ là dữ liệu đối chiếu. Có lượng CaCO₃ của mẫu đất thí nghiệm thì dùng mục Đối chiếu vôi.</p></details>
 <button type="button" disabled={illustration||result.phUsed===null} className="cdg-primary-button w-full disabled:opacity-40" onClick={()=>{try{const saved=saveCdAnalysis(result);setHistory(h=>[...h,saved]);setNotice('Đã lưu phân tích riêng trên máy. Số đo và điểm cũ giữ nguyên.');}catch(e){setNotice(String(e));}}}>Lưu kết quả tính · trên máy</button></>}
 {view==='solutions'&&<EvidenceSolutionsPanel garden={garden} reading={record} records={scoped}/>}{view==='charts'&&<CdResearchCharts/>}{view==='lime'&&!treeId&&<CrsLimeResearch ph={result.phUsed}/>}{view==='history'&&<section className="space-y-3"><button className="cdg-secondary-button" type="button" disabled={!allHistory.length} onClick={()=>exportCdAnalyses(allHistory)}>Tải kết quả · tệp JSON</button><p className="text-xs">Kết quả tính được lưu riêng, không thay số đo cũ. Hiện chỉ lưu trên máy này, chưa gửi lên hệ thống.</p>{!allHistory.length&&<p>Chưa lưu phân tích mới.</p>}{[...allHistory].reverse().map(row=><details key={row.id} className="cdg-disclosure"><summary>{row.input.mode==='lime'?'Phân tích vôi cũ · chỉ đọc':'pH thực đo'}{row.input.researchSource?` · nhóm ${row.input.researchSource.groupId}/${row.input.researchSource.replicate}`:''} · CRS {number(row.crsRaw,2)} · tính lúc {new Date(row.calculatedAt).toLocaleString('vi-VN')}</summary><CdResearchResultView result={row}/><p className="text-xs">Đo: {row.input.measuredAt?new Date(row.input.measuredAt).toLocaleString('vi-VN'):'không có'} · phiên bản {row.version}</p></details>)}</section>}
 {notice&&<p role="status" className="text-sm">{notice}</p>}
 <details className="cdg-disclosure"><summary>Công thức &amp; điều cần lưu ý</summary><div className="space-y-2 text-sm"><p className="break-all text-xs">Phiên bản {CD_MODEL.version}</p><p>pH_used = pH_measured (nhánh không vôi, L = 0).</p><p>CRS = 100 × ((pH − 4,04972) / 0,39528)^(−1,04905).</p><p>Cd dự đoán = CRS × 4,15625 / 100 (µg/kg). pH ≤ 4,05 nằm ngoài miền xác định của hàm.</p><p>Nhánh pH + vôi dùng lượng CaCO₃ của mẫu đất thí nghiệm trong mục Đối chiếu vôi.</p><p>Miền pH đo hiệu chỉnh 4,445–7,565 trên một nền đất. Chưa kiểm định độc lập hoặc ngoài vườn.</p><p>Mô hình được xây dựng từ dữ liệu tham chiếu; kết quả với vườn mới cần được kiểm tra độc lập.</p><p>Sa cấu mô tả nền đất hiệu chỉnh. EC, ẩm, nhiệt dùng để theo dõi đất. Không dự báo thời gian hoặc pH tương lai. Tham khảo, nên hỏi cán bộ khuyến nông.</p></div></details></section>;
}
