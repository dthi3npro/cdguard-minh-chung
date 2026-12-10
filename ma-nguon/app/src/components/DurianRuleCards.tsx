import {useId,useState,type KeyboardEvent} from 'react';
import {ArrowRight,BookOpen,ChevronDown,Droplets,Leaf,Sprout,TriangleAlert} from 'lucide-react';
import {materials,type AlertLevel,type evaluateDurianRules} from '../config/cdguard_rules_engine';
import {crsResearchBand} from '../utils/cdResearchModel';

const levels:Record<AlertLevel,string>={Info:'Theo dõi',Warning:'Cần lưu ý',High:'Cảnh báo cao',Critical:'Ưu tiên xử lý'};
export function DurianRuleCards({result,crs,simulated=false,showStatus=true,missingChannels=[],ph=null,fieldPreview=false,waterAdvice,fertilizerAdvice}:{fieldPreview?:boolean;waterAdvice?:string;fertilizerAdvice?:string;result:NonNullable<ReturnType<typeof evaluateDurianRules>>|null;missingChannels?:string[];ph?:number|null;crs:number|null;simulated?:boolean;showStatus?:boolean}){
 const id=useId(),[active,setActive]=useState(0),band=crsResearchBand(crs);
 const actions=[{title:'Cải tạo Đất',icon:Sprout,items:result?.soil_intervention??[ph!==null&&ph<5.5?'Rà lịch vôi, loại đất và lần bón gần nhất trước khi chọn vật tư hạ chua.':ph!==null&&ph>6.5?'Tạm ngừng bón thêm vôi; kiểm tra dấu hiệu thiếu vi lượng.':'Giữ mặt liếp thoáng; kiểm tra có nước đọng quanh gốc không.']},{title:'Phân & Khóa Cd',icon:Leaf,items:result?.nutrient_intervention??[fertilizerAdvice??'Ghi lại loại phân và lần bón gần nhất; chưa suy liều từ CRS hoặc NPK đầu dò.']},{title:'Chế độ Nước',icon:Droplets,items:result?.irrigation_protocol??[waterAdvice??'Khơi thông rãnh nếu có nước đọng; xác nhận VWC trước khi đổi lịch tưới.']}];
 const prohibited=result?.prohibited_actions??[...(fertilizerAdvice?[fertilizerAdvice]:[]),'Không tưới ngập hoặc tự tăng liều vôi/phân theo CRS.'];
 function moveTab(event:KeyboardEvent<HTMLDivElement>){
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
  event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?2:(active+(event.key==='ArrowRight'?1:2))%3;
  setActive(next);event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
 }
 return <section className="dss-actions" aria-label="Giải pháp theo tình trạng">
  {showStatus&&result&&<section className={`dss-surface dss-shared-state dss-level-${result.alert_level}`} aria-label="Kết quả cảnh báo"><span className="dss-eyebrow">{levels[result.alert_level]} · {simulated?'Dữ liệu minh họa':'Lần đo đang xem'}</span><h2>{result.primary.title}</h2><p>CRS (Dự đoán độ linh động Cadimi): <strong style={{color:band.color}}>{crs===null?'Chưa đủ căn cứ':crs.toLocaleString('vi-VN',{maximumFractionDigits:2})+'/100 · '+band.label}</strong></p></section>}
  <div className="dss-tabs" role="tablist" aria-label="Nhóm hành động" onKeyDown={moveTab}>{actions.map((action,index)=><button key={action.title} type="button" role="tab" id={`${id}-tab-${index}`} aria-controls={`${id}-panel-${index}`} aria-selected={active===index} tabIndex={active===index?0:-1} onClick={()=>setActive(index)}><action.icon size={17} aria-hidden="true"/>{action.title}</button>)}</div>
  <section className="dss-surface dss-action-panel" role="tabpanel" id={`${id}-panel-${active}`} aria-labelledby={`${id}-tab-${active}`} tabIndex={0}>
   <div className="dss-panel-heading"><div><span className="dss-eyebrow">Việc nên làm</span><h2>{actions[active].title}</h2></div><ArrowRight size={20} aria-hidden="true"/></div>
   {!result&&!fieldPreview&&<p className="dss-missing" role="status">Cần thêm: {missingChannels.join(', ')||'số đo đủ điều kiện'}.</p>}<ol className="dss-action-list">{actions[active].items.map((item,index)=><li key={item}><span className="dss-step" aria-hidden="true">{index+1}</span><p>{item.split(/(?<=[.!?])\s+/)[0]}</p></li>)}</ol>
  </section>
  <details className="dss-avoid"><summary><TriangleAlert size={19} aria-hidden="true"/><div><strong>{fieldPreview?'Những việc tuyệt đối tránh lúc này':'Tuyệt đối tránh'}</strong><p>{prohibited[0]}</p></div><ChevronDown size={17} aria-hidden="true"/></summary><ul>{prohibited.map(text=><li key={text}>{text}</li>)}</ul></details>
  <details className="dss-science"><summary><BookOpen size={19} aria-hidden="true"/><strong>Xem chi tiết kỹ thuật &amp; Tài liệu đối chiếu</strong><ChevronDown size={17} aria-hidden="true"/></summary><div className="dss-science-body">
   <h3>Vì sao có gợi ý này?</h3><p>{result?.primary.physiological_risk_analysis||'Chưa đủ kênh đo để áp luật tương tác. Các bước đang hiện chỉ là kiểm tra ban đầu.'}</p><p>Luật khớp: {result?.matched.map(rule=>rule.rule_id).join(' · ')||'Chưa đủ tổ hợp để áp một luật cụ thể'}. Ưu tiên thoát nước khi quá ướt; cấm kỵ được hợp nhất từ mọi luật khớp.</p>
   <h3>Hướng dẫn đầy đủ</h3>{actions.map(action=><section key={action.title}><h4>{action.title}</h4><ul>{action.items.map(item=><li key={item}>{item}</li>)}</ul></section>)}<h3>CRS và cảnh báo đất là hai kết quả riêng</h3><p>CRS giữ nguyên mô hình theo pH của app; EC, VWC, Zn và giai đoạn dùng để chọn việc. CRS thấp không xác nhận Cd trong đất hay quả đạt chuẩn. Dữ liệu mô phỏng không kiểm chứng hiệu quả cải tạo.</p>
   <h3>Vật tư cần đối chiếu điều kiện</h3><p>Đây là các lựa chọn từ ma trận nghiên cứu, không phải công thức trộn chung hay liều khuyên dùng. “Khóa Cd” là mục tiêu hạn chế tính linh động, không đồng nghĩa loại hết Cd.</p>
   <div className="dss-materials">{materials.map(material=><article key={material.id}><h4>{material.name}</h4><p>{material.when}</p><small>{material.check}</small></article>)}</div>
   <h3>Phương pháp đo & nguồn</h3><p>Nguồn: Ma trận đất sầu riêng.docx · Bảng 2, mục 3–5; đã chuẩn hóa EC trên 1,5 mS/cm và thêm R-08. Đây là luật nguyên mẫu, cần đối chiếu tại vườn trước khi áp dụng.</p><p>Chỉ so EC cùng phương pháp; không thay EC đất bằng ECe hoặc EC nước tưới. VWC là nước theo thể tích, không tự thay bằng phần trăm ẩm đầu dò. ZIP/NRAMP và phức Cd–Cl giải thích cơ chế tham khảo, không xác nhận lượng Cd rễ/quả của cây đang xem.</p>
  </div></details>
 </section>;
}
