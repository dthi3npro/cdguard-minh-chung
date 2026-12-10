import React, {useEffect,useState} from 'react';
import {appendIncrementalSamples,createIncrementalStudy,evaluateIncrementalStudy,predictIncrementalCd,restoreIncrementalStudy} from '../services/incrementalCd';
import {downloadText} from '../services/hardwareFeedback';
import {readIntegratedStudy,saveIntegratedStudy} from '../services/incrementalCdIntegration';

export function IncrementalLearningPanel({gardenId}:{gardenId:string}){
 const [study,setStudy]=useState(createIncrementalStudy),[json,setJson]=useState(''),[confirmed,setConfirmed]=useState(false);
 const [notice,setNotice]=useState(''),[error,setError]=useState(''),[ph,setPh]=useState('');
 useEffect(()=>{setJson('');setConfirmed(false);setNotice('');setPh('');try{setStudy(readIntegratedStudy(gardenId)||createIncrementalStudy());setError('');}catch(cause){setStudy(createIncrementalStudy());setError((cause as Error).message);}},[gardenId]);
 const metrics=evaluateIncrementalStudy(study),prediction=ph.trim()?predictIncrementalCd(study,Number(ph)):null;
 const number=(value:number|null|undefined)=>value==null?'Chưa tính':value.toLocaleString('vi-VN',{maximumFractionDigits:4});
 const button='min-h-12 rounded-xl border border-emerald-800 p-3 font-semibold text-emerald-950';
 function load(mode:'learn'|'restore'){
  try{
   if(!confirmed)throw new Error('Cần xác nhận đã đối chiếu phiếu lab và đúng mẫu đất.');
   const raw=JSON.parse(json);
   if(!raw||typeof raw!=='object'||Array.isArray(raw)||!Array.isArray(raw.samples))throw new Error('JSON phải có danh sách samples; dùng mẫu tệp trống để chuẩn bị.');
   const next=mode==='restore'?restoreIncrementalStudy(raw):appendIncrementalSamples(readIntegratedStudy(gardenId)||study,raw.samples);
   const saved=saveIntegratedStudy(gardenId,next);
   setStudy(saved);setError('');setJson('');setConfirmed(false);
   setNotice(`Đã ${mode==='restore'?'mở phiên bản':'học mẫu mới'} · bản ${saved.revision}. Đã lưu trên máy cho vườn này, dự đoán mới cập nhật ngay trong CRS. Công thức CRS đang dùng không thay đổi.`);
  }catch(cause){setError((cause as Error).message);setNotice('');}
 }
 function save(value:unknown,name:string){try{downloadText(JSON.stringify(value,null,2),name,'application/json');setError('');setNotice('Đã yêu cầu tải tệp. Kiểm tra tệp đã lưu trước khi rời màn hình.');}catch(cause){setError((cause as Error).message);}}
 return <section className="space-y-4 text-sm text-emerald-950" aria-label="Incremental Learning thử nghiệm">
  <header className="space-y-2 rounded-2xl border border-amber-300 bg-amber-50 p-4">
   <h2 className="text-lg font-bold">Học từ mẫu mới · Incremental Learning</h2>
   <p><strong>Mô hình thử nghiệm, tính riêng với CRS hiện tại.</strong> Học phần chênh lệch giữa dự đoán và Cd phòng lab bằng hồi quy RLS. Không tự học từ Cd do app tính.</p>
   <p>Mẫu đối chiếu phải thuộc vườn riêng, cùng sa cấu và phương pháp xét nghiệm. Phiếu lab do người phụ trách kiểm tra; app chỉ kiểm tra cấu trúc dữ liệu.</p>
  </header>
  <div className="grid grid-cols-2 gap-2 rounded-xl bg-emerald-50 p-3" aria-label="Trạng thái mô hình thử nghiệm">
   <span>Phiên bản <strong>{study.revision}</strong></span><span>Đã học <strong>{study.model.count} mẫu</strong></span>
   <span>Đối chiếu <strong>{metrics.count} mẫu</strong></span><span>Trạng thái <strong>{study.model.count?'Đang dùng thử':'Chờ mẫu lab'}</strong></span>
  </div>
  {study.samples[0]&&<p className="break-words">Sa cấu: {study.samples[0].soilTexture} · Chiết: {study.samples[0].extractionMethod} · Phân tích: {study.samples[0].analyticalMethod}</p>}
  <details className="cdg-disclosure"><summary>Cách chuẩn bị dữ liệu</summary>
   <p>Mỗi dòng là một mẫu độc lập: mã mẫu/nhóm/số đo/vườn, pH, Cd lab (µg/kg đất khô), sa cấu USDA, phương pháp chiết và phân tích, mã phiếu, thời điểm đo/lấy mẫu. Dùng mã vườn ẩn danh; không đưa thông tin cá nhân.</p>
   <p>role=train để học; role=validation để đối chiếu. Không nhập A/B của cùng mẫu như hai mẫu độc lập hoặc dùng lại 8 nhóm xây dựng công thức gốc. Chỉ nhận Cd chiết/linh động trên đất khô; mẫu thiếu Cd lab, chưa rõ đơn vị hoặc dưới giới hạn định lượng chưa được dùng.</p>
   <p>Đã tự lưu mô hình theo tài khoản và vườn trên máy này. Chưa tự ghép với Firebase hay nhãn H2–H4. Nên tải thêm tệp để sao lưu; bộ này chưa nằm trong sao lưu vườn.</p>
   <button type="button" className={button} onClick={()=>save({...createIncrementalStudy(),sampleFields:{sampleId:'Mã mẫu độc lập',groupId:'Mã nhóm, dùng chung nếu là lượt lặp',readingId:'Mã số đo thiết bị',gardenId:'Mã vườn ẩn danh',role:'train hoặc validation',ph:null,labCd:null,cdUnit:'µg/kg',cdFraction:'extractable',massBasis:'dry_soil',usedInBaselineCalibration:false,soilTexture:'ID USDA',extractionMethod:'Theo phiếu lab',analyticalMethod:'Theo phiếu lab',labReportId:'Mã phiếu',measuredAt:'Unix milliseconds',sampledAt:'Unix milliseconds',labVerified:false,sameSampleConfirmed:false,researchConsent:false,sensorSource:'device'}},'CDGuard-incremental-mau-trong.json')}>Tải mẫu tệp trống</button>
   <p>Chép các trường sampleFields thành từng phần tử trong samples, thay nội dung bằng dữ liệu đã xác minh. Không có số đo minh họa được điền sẵn.</p>
  </details>
  <label className="block space-y-2">Nạp JSON trên máy (không gửi lên mạng)
   <input type="file" accept=".json,application/json" className="block w-full" onChange={async e=>{try{const file=e.target.files?.[0];if(!file)return;if(file.size>10_000_000)throw new Error('Tệp quá lớn (tối đa 10 MB).');setJson(await file.text());setError('');setConfirmed(false);}catch(cause){setError((cause as Error).message);}}}/>
  </label>
  <label className="block">Nội dung JSON<textarea aria-label="Dữ liệu mẫu Incremental Learning" rows={5} value={json} onChange={e=>{setJson(e.target.value);setConfirmed(false);}} className="mt-1 w-full rounded-xl border p-3 font-mono text-xs"/></label>
  <label className="flex items-start gap-2"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/><span>Tôi đã kiểm tra phiếu lab, ghép đúng mẫu và có quyền dùng dữ liệu nghiên cứu.</span></label>
  <div className="grid gap-2 sm:grid-cols-2">
   <button type="button" className={`${button} bg-emerald-900 text-white disabled:opacity-50`} disabled={!confirmed||!json.trim()} onClick={()=>load('learn')}>Kiểm tra & học mẫu mới</button>
   <button type="button" className={button} disabled={!confirmed||!json.trim()} onClick={()=>load('restore')}>Mở phiên bản đã lưu</button>
   <button type="button" className={button} onClick={()=>save(study,`CDGuard-incremental-ban-${study.revision}.json`)}>Tải phiên bản hiện tại</button>
  </div>
  <section className="space-y-2 rounded-xl border p-3" aria-label="Sai số trên mẫu đối chiếu">
   <h3 className="font-bold">Đối chiếu với kết quả phòng lab</h3>
   <p>MAE / RMSE (µg/kg đất khô): càng nhỏ, sai lệch trên bộ này càng thấp.</p>
   <p>Công thức hiện tại: <strong>{number(metrics.baseline?.mae)} / {number(metrics.baseline?.rmse)}</strong></p>
   <p>Bản học thử: <strong>{number(metrics.candidate?.mae)} / {number(metrics.candidate?.rmse)}</strong></p>
   {!metrics.candidate&&<p>Chưa đủ mẫu học và mẫu đối chiếu từ vườn riêng để tính sai số.</p>}
   <p>Không tự kích hoạt dù sai số giảm. Dùng đi dùng lại bộ đối chiếu không thay thế kiểm định độc lập mới.</p>
  </section>
  <label className="block">Thử dự đoán riêng từ pH (không lưu số đo)<input type="number" step="any" value={ph} onChange={e=>setPh(e.target.value)} className="mt-1 w-full rounded-xl border p-3"/></label>
  {prediction&&<p>Công thức hiện tại: <strong>{number(prediction.baseline)}</strong> · Bản học thử: <strong>{number(prediction.candidate)}</strong> µg/kg. Ngoài miền hoặc chưa học thì chưa tính; kết quả chưa dùng để khuyến cáo.</p>}
  {notice&&<p role="status">{notice}</p>}{error&&<p role="alert" className="text-red-800">{error} Không thay đổi phiên bản đang mở.</p>}
 </section>;
}
