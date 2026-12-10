import React from 'react';
import {LIMING_PRODUCT_CHOICES,regionalLimeReference} from '../config/limingProducts';
export function LimeProductHints({province='',ward=''}:{province?:string;ward?:string}){
 const location=[ward,province].filter(Boolean).join(', '),regional=regionalLimeReference(province);
 return <details className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3"><summary className="cursor-pointer text-sm font-bold">Gợi ý chọn loại vôi · xem trước khi dùng</summary><div className="mt-3 space-y-3 text-sm">
  <p>{location?`Khu vực vườn: ${location}.`:'Chọn tỉnh/xã để đối chiếu tài liệu khu vực.'}</p>
  {regional?<div className="rounded-lg bg-white p-3"><p>{regional.note}</p><a className="mt-2 block min-h-11 py-2 text-xs font-semibold underline" href={regional.url} target="_blank" rel="noreferrer">{regional.title}</a></div>:<p>Chưa có khuyến cáo riêng đã kiểm chứng cho địa chỉ này. Không tự chọn loại vôi chỉ từ tên tỉnh/xã.</p>}
  {LIMING_PRODUCT_CHOICES.map(product=><div key={product.value}><b>{product.label}:</b> {product.note}<a href={product.source.url} target="_blank" rel="noreferrer" className="block min-h-11 py-2 text-xs underline">{product.source.title}</a></div>)}
  <p className="text-xs text-slate-600">Cần kiểm tra pH, tình trạng đất và kết quả phân tích liên quan trước khi chốt loại vôi. Đây là nguyên tắc tham khảo, không phải chỉ định cho vườn hoặc liều bón. Tham khảo, nên hỏi cán bộ khuyến nông.</p>
 </div></details>;
}
