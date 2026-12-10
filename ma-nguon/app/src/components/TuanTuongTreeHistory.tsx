import React from 'react';
import {crsContinuousColor} from '../services/currentGardenCrs';
import {cdFromCRS} from '../utils/cdResearchModel';
import {tuanTuongGroupForTree,tuanTuongTreeSummary} from '../services/tuanTuongTrees';
import {fieldPointCrs} from '../services/gardenFieldData';

const fmt=(n:number)=>Number.isFinite(n)?n.toLocaleString('vi-VN',{maximumFractionDigits:2}):'—';
export function TuanTuongTreeHistory({gardenId,treeId}:{gardenId:string;treeId:string}){
 const group=tuanTuongGroupForTree(gardenId,treeId);if(!group)return null;
 const summary=tuanTuongTreeSummary(gardenId,treeId)!;
 return <section className="my-3 space-y-2 rounded-2xl border border-emerald-200 bg-white p-3" aria-label="Số đo gốc theo cây">
  <h3 className="font-extrabold">4 số đo gốc · {group.label}</h3>
  <p className="text-xs text-slate-600">Góc 1–4 theo thứ tự 4 dòng nguồn của cây. Chưa xác nhận ngày giờ hay vị trí thực địa. EC chưa rõ đơn vị.</p>
  <div className="space-y-2 rounded-2xl p-4" style={crsContinuousColor(summary.crs)}><h4 className="text-sm font-bold">CRS (Dự đoán độ linh động Cadimi)</h4><p className="text-3xl font-extrabold">{summary.crs===null?'Chưa đủ căn cứ':fmt(summary.crs)+' /100'}</p><p className="text-sm font-semibold">CRS lịch sử · {summary.count}/4 mẫu hợp lệ{summary.count>0&&summary.count<4?' · kết quả chưa đủ 4 mẫu':''}</p>{summary.crs!==null&&<p className="text-sm">Cd linh động dự đoán: {cdFromCRS(summary.crs).toLocaleString('vi-VN',{maximumFractionDigits:4})} µg/kg · không phải số đo Cd trực tiếp.</p>}</div>
  <p className="text-xs text-amber-800">Tính CRS cho từng mẫu hợp lệ rồi lấy trung bình, không tính CRS từ pH trung bình. Mẫu bị gắn cờ hoặc thử máy vẫn giữ bên dưới nhưng không tính chung. pH ngoài 4,445–7,565 nằm ngoài phạm vi hiệu chuẩn; kết quả chỉ tham khảo.</p>
  {group.readings.map((row,index)=><details key={row.id} className="rounded-xl border border-slate-200 p-3 text-sm"><summary className="cursor-pointer font-bold">Góc {index+1} · pH {fmt(row.ph)} · CRS {fieldPointCrs(row)===null?'chưa tính được':fmt(fieldPointCrs(row)!)}{row.excluded?' · Cần kiểm tra':''}</summary><p>EC {fmt(row.ec)} · đơn vị chưa xác nhận · Ẩm {fmt(row.moisture)}% · Nhiệt {fmt(row.temperature)}°C</p><p>CRS từ pH: {fieldPointCrs(row)===null?'không dùng tính chung (mẫu bị gắn cờ hoặc pH không phù hợp)':fmt(fieldPointCrs(row)!)} · dự đoán, không phải xét nghiệm.</p><p className="text-xs text-slate-600">Ngày giờ chưa xác nhận · Mã nguồn: {row.id}</p>{row.reason&&<p className="text-amber-800">{row.reason}</p>}</details>)}
 </section>;
}
