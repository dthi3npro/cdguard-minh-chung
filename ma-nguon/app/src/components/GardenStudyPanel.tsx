/** @deprecated Archived presentation mapping only. Not field observations; never mount in the normal app. */
import React,{useState} from 'react';
import {studyForGarden} from '../services/gardenStudy';
import {fptDataset} from '../services/fptResearchGarden';
const number=(n:number|null|undefined,digits=4)=>typeof n==='number'&&Number.isFinite(n)?n.toLocaleString('vi-VN',{maximumFractionDigits:digits}):'—';
export function GardenStudyPanel({gardenId}:{gardenId:string}){
 const study=studyForGarden(gardenId),[view,setView]=useState<'samples'|'field'>('samples'),[limit,setLimit]=useState(20);
 if(!study)return null;
 return <section data-garden-study={gardenId} className="space-y-3 rounded-2xl border border-emerald-200 bg-white p-3 text-emerald-950">
  <header><h2 className="text-xl font-extrabold">8 mẫu thí nghiệm của vườn</h2><p className="mt-1 text-sm">{study.replicate==='A'?'Phi Yến · lượt A':'Tuấn Tường · lượt B'} · vôi từ 0 đến 0,96 g / 20 g đất</p></header>
  <p className="rounded-xl bg-emerald-50 p-3 text-sm"><b>{study.fieldCount} {study.replicate==='A'?'bản ghi ngoài vườn':'bản ghi nguồn (có bản thử máy)'}</b> và <b>8 lượt pH thí nghiệm</b> là hai phần riêng. Phân A/B cho vườn theo xác nhận của chủ dự án ngày 27/10/2026; file gốc không ghi tên vườn.</p>
  <p className="text-lg font-extrabold">CRS TB 8 lượt pH thí nghiệm: {number(study.experimentSummary.mean,2)} / 100</p>
  <nav className="grid grid-cols-2 gap-2" aria-label="Dữ liệu vườn và mẫu thí nghiệm"><button type="button" aria-pressed={view==='samples'} onClick={()=>setView('samples')} className={`min-h-11 rounded-xl border px-2 font-bold ${view==='samples'?'bg-emerald-900 text-white':''}`}>8 mẫu thí nghiệm</button><button type="button" aria-pressed={view==='field'} onClick={()=>setView('field')} className={`min-h-11 rounded-xl border px-2 font-bold ${view==='field'?'bg-emerald-900 text-white':''}`}>Số đo gốc ({study.fieldCount})</button></nav>
  {view==='samples'?<>
   <p className="text-xs text-slate-600">CRS/Cd dự đoán dùng pH riêng của lượt {study.replicate}. Lượng vôi là thông tin thí nghiệm, không đưa vào công thức CRS. Cd xét nghiệm cuối trong Excel là trung bình A/B, chưa có Cd cuối riêng từng vườn; không tính đây là 16 mẫu kiểm định độc lập.</p>
   {study.samples.map((s,index)=><details key={s.code} className="rounded-xl border border-emerald-200 p-3" data-study-sample={s.code}><summary className="cursor-pointer font-bold">Mẫu {String(index+1).padStart(2,'0')} · {number(s.limeGPer20g,3)} g vôi / 20 g đất<span className="mt-1 block text-sm font-semibold">pH {number(s.ph,2)} · CRS {number(s.model.crsDisplay,2)}</span></summary>
    <dl className="mt-3 space-y-2 text-sm"><div><dt>pH thí nghiệm · lượt {study.replicate}</dt><dd className="font-bold">{number(s.ph,2)}</dd></div><div><dt>CRS (Dự đoán độ linh động Cadimi) · Điểm tính hiện tại (0–100)</dt><dd className="font-bold">{number(s.model.crsDisplay,2)} · {s.model.band.label}</dd></div><div><dt>Cd dự đoán từ mô hình</dt><dd className="font-bold">{number(s.model.cPred)} µg/kg</dd></div><div className="rounded-xl bg-amber-50 p-2"><dt>{s.cdGroupMeanLabel}</dt><dd>{number(s.cdGroupMean,5)} µg/kg · <b>không phải Cd riêng của vườn</b></dd></div></dl>
    {s.model.phExtrapolated&&<p className="mt-2 text-xs text-amber-900">pH ngoài miền hiệu chỉnh, chỉ tham khảo ngoại suy.</p>}
    <p className="mt-2 break-words text-xs text-slate-500">Nguồn: {fptDataset.sourceFile} · {fptDataset.sheet}!{s.phCell} · mã gốc {s.code} · chưa có ngày lấy mẫu trong file.</p>
    {s.closestField&&<div className="mt-3 rounded-xl border border-slate-200 p-3 text-xs"><b>Đối chiếu pH gần nhất trong các số đo còn lại</b><p>pH ngoài vườn {number(s.closestField.ph,2)} ↔ pH thí nghiệm {number(s.ph,2)} · lệch {number(s.closestField.differencePH,2)}.</p><p className="break-all">Bản gốc: {s.closestField.id}{s.closestField.treeId?` · cây ${s.closestField.treeId}`:''}</p><p className="mt-1 font-semibold">Chỉ gợi ý đối chiếu; chưa có mã để xác nhận đây là cùng mẫu gửi xét nghiệm. Không thay số đo gốc hoặc chuyển kết quả xét nghiệm vào bản này.</p></div>}
   </details>)}
  </>:<>
   <p className="text-sm">Giữ toàn bộ bản gốc, kể cả số cần xác minh. {study.replicate==='B'?'Tuấn Tường có 208 bản, trong đó 2 bản có ghi chú thử máy. Thiếu mã cây/góc và thời điểm chuẩn nên không tự gán cây hoặc đổi serial Excel thành giờ đo.':'Phi Yến gồm 60 bản trước mưa; 60 bản sau mưa mô phỏng vẫn bị ẩn theo yêu cầu trước.'}</p>
   {study.field.slice(0,limit).map((r,index)=><details key={r.id} className="rounded-xl border p-3 text-sm"><summary className="cursor-pointer"><b>Bản {index+1} · pH {number(r.ph,2)}</b>{r.excluded&&<span className="ml-2 text-amber-800">Cần xác minh</span>}</summary><p className="mt-2">EC {number(r.ec,3)} ({r.ecUnit}) · ẩm {number(r.moisture,1)}% · nhiệt {number(r.temperature,1)}°C</p><p>Cây: {r.treeId||'chưa có mã cây'}</p><p>Thời điểm: {r.measuredAt?new Date(r.measuredAt).toLocaleString('vi-VN'):'chưa có thời điểm chuẩn'}</p>{!r.measuredAt&&<p>ts nguồn giữ nguyên: {r.rawTimestamp}</p>}{r.reason&&<p className="text-amber-800">{r.reason}</p>}<p className="break-all text-xs text-slate-500">Mã nguồn: {r.id}</p></details>)}
   {limit<study.field.length&&<button type="button" className="min-h-11 w-full rounded-xl border font-bold" onClick={()=>setLimit(n=>n+20)}>Xem thêm số đo gốc</button>}
  </>}
  <p className="text-xs text-slate-500">CRS/Cd dự đoán không thay xét nghiệm. Sa cấu và vôi thực tế vẫn cập nhật chung ở hồ sơ vườn; không ghi mức vôi thí nghiệm thành lượng đã bón ngoài vườn.</p>
 </section>;
}
