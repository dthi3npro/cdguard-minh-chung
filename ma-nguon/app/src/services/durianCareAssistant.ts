import records from '../data/durianCareKnowledge.json';
import model from '../data/agronomyRetrievalModel.json';
import { retrieveAgronomyKnowledge } from './agronomyAdviceService';
import { detectCrop } from '../data/leafDiseaseCatalog';
import type { ChatMessage } from '../types';
import { assistantQuestionContext, normalizeAssistantText } from './assistantConversation';
import { enforceLimeAdvice } from './limeAdviceGuard';
import {unsafeGeneratedAdvice} from './chatSafetyGate';

export const CARE_DISCLAIMER='Thông tin tham khảo, nên hỏi cán bộ khuyến nông.';
export const DURIAN_CARE_BRAIN={version:model.version,records:records.length,sources:new Set(records.flatMap(r=>r.sources.map(s=>s.url))).size,languageModelFineTuned:false};
const index=new Map(records.map(r=>[r.id,r]));
export function durianCareKnowledge(question:string,history:ChatMessage[],crop:string,stages:string[]=[]){
 const resolved=assistantQuestionContext(question,history),normalized=normalizeAssistantText(resolved);
 const durian=/sau\s*rieng|durian|\bri\s*6\b|monthong|musang/i.test(normalizeAssistantText(crop));
 const askedCrop=detectCrop(question);
 if(!durian||askedCrop&&askedCrop!=='durian')return {version:model.version,records:[],sources:[],scopeMismatch:!!askedCrop,questionContext:resolved};
 // Prioritize the current question so a new topic can replace the previous turn's topic.
 const direct=retrieveAgronomyKnowledge(question,'durian',48).filter(hit=>index.has(hit.record.id));
 const contextual=retrieveAgronomyKnowledge(resolved,'durian',48).filter(hit=>index.has(hit.record.id));
 const ranked=[...new Map([...direct,...contextual].map(hit=>[hit.record.id,hit])).values()];
 const overview=/can (?:lam|kiem tra)|hom nay|tong quan|vuon.*the nao/.test(normalized);
 const matches=ranked.slice(0,3).map(hit=>index.get(hit.record.id)!);
 if(!matches.length&&overview){
  const staged=records.find(r=>r.stages.some(stage=>stages.includes(stage)));
  matches.push(staged||records[0]);
 }
 const sources=matches.flatMap(r=>r.sources.map(s=>({title:s.title,url:s.url})));
 return {version:model.version,records:matches,sources:[...new Map(sources.map(s=>[s.url,s])).values()],scopeMismatch:false,questionContext:resolved.slice(-1200)};
}
export type CareKnowledge=ReturnType<typeof durianCareKnowledge>;
export const CARE_BRAIN_INSTRUCTIONS=[
 'Được diễn giải kiến thức đã truy xuất trong knowledge và cảnh báo có nguồn trong context; không tra trí nhớ để tự bổ sung phác đồ. Kiến thức là hướng dẫn chung, không phải kết luận cây đang mắc bệnh.',
 'Khi hỏi tưới: hỏi giai đoạn, mưa/tưới gần đây, đất vùng rễ và nước đọng; phân biệt thiếu nước với rễ suy do úng. Không chốt lít/phút/lịch tưới từ một phần trăm ẩm chưa hiệu chuẩn.',
 'Khi hỏi bệnh: gọi là khả năng cần kiểm tra; phân biệt triệu chứng tương tự. Hỏi vị trí, thời điểm, tốc độ lan và ảnh cần chụp. Héo nhanh, thâm gốc/chảy nhựa hoặc lan rộng cần cán bộ BVTV sớm.',
 'Không kê tên thuốc, cách pha, phối trộn, tiêm thân, lịch phun hoặc liều viết bằng chữ. Không chốt thiếu dinh dưỡng từ N/P/K cảm biến; không chỉ dẫn xiết nước tự động.',
 'Chỉ nói thông tin thời tiết, bệnh và giai đoạn đã có trong hồ sơ/quan sát người dùng. Hồ sơ không có ảnh nghĩa là chưa xem ảnh; chưa có thời tiết trực tiếp.',
 'Không chép URL, không tự bịa tên nguồn. App sẽ gắn đúng nguồn đã truy xuất sau câu trả lời. Nếu không có tài liệu khớp, hỏi thêm thay vì bịa.',
 'Không tạo điểm CRS hoặc liều vôi; chuyển câu hỏi chuyên trách đó sang Trợ lý CRS. Kết thúc bằng câu tham khảo, nên hỏi cán bộ khuyến nông.',
];
export function careSourceFooter(knowledge:CareKnowledge){
 return knowledge.sources.length?'\n\n**Nguồn đối chiếu:**\n'+knowledge.sources.slice(0,3).map(s=>`• [${s.title}](${s.url})`).join('\n'):'';
}
export function careStoredReadings(question:string,readings:{measuredAt:number;ph?:number;ec?:number;moisture?:number;temperature?:number;n?:number|null;p?:number|null;k?:number|null;treeId?:string}[]){
 const q=normalizeAssistantText(question);
 if(!/\bph\b|\bec\b|do am|nhiet|so do|chi so|npk|n\s*[/,]\s*p\s*[/,]\s*k/.test(q))return '';
 const r=readings[0];if(!r)return '\n\nChưa có số đo đã lưu trong phạm vi này.';
 const value=(v:number|null|undefined,digits:number)=>typeof v==='number'&&Number.isFinite(v)?v.toLocaleString('vi-VN',{maximumFractionDigits:digits}):'—';
 const npk=/npk|n\s*[/,]\s*p\s*[/,]\s*k/.test(q)?` N ${value(r.n,2)}; P ${value(r.p,2)}; K ${value(r.k,2)} (giá trị gốc đã lưu, chưa xác nhận đơn vị; ước lượng, tham khảo).`:'';
 return `\n\n**Mẫu gần nhất đã lưu · ${new Date(r.measuredAt).toLocaleString('vi-VN')}:** pH ${value(r.ph,2)}; EC đất ${value(r.ec,3)} dS/m; ẩm ${value(r.moisture,1)}%; nhiệt ${value(r.temperature,1)} °C.${npk}${r.treeId?' Mẫu của một cây, không phải trung bình toàn vườn.':''} Chỉ là dữ liệu ghi nhận, chưa xác nhận bệnh, độ mặn nước hay đủ/thiếu dinh dưỡng.`;
}
export function localCareAnswer(knowledge:CareKnowledge,scopeName:string,alerts:{message:string;actions:string[]}[],unavailable=false,readingText=''){
 const entries=knowledge.records.slice(0,2);
 const heading=unavailable?'**Đối chiếu tài liệu trong app**\n\n':'';
 const alertText=alerts.length?'\n\n**Cảnh báo đã lưu:** '+alerts.slice(0,2).map(a=>a.message).join(' '):'';
 if(knowledge.scopeMismatch)return `${heading}Bạn đang mở ${scopeName}, nhưng câu hỏi nhắc loại cây khác. Mình chưa áp hướng dẫn sầu riêng cho cây đó; hãy chọn đúng hồ sơ. ${CARE_DISCLAIMER}`;
 const latest=normalizeAssistantText(knowledge.questionContext.split('\n').at(-1)||'');
 const asksSources=/nguon|tai lieu|nghien cuu|bang chung|can cu/.test(latest);
 const asksNext=/lam gi|lam sao|xu ly|tiep theo|truoc tien|kiem tra gi|gio sao/.test(latest);
 const asksWhy=/tai sao|vi sao|nghia la|la gi|giai thich/.test(latest);
 const summaries=entries.map(r=>r.summary).join(' ');
 if(entries.length&&asksSources)return `${heading}**${scopeName}**\n${summaries}\n\nĐây là bản tóm tắt tài liệu, chưa được kiểm chứng hiệu quả trên cây của bạn.${careSourceFooter(knowledge)}\n\n${CARE_DISCLAIMER}`;
 return `${heading}**${scopeName}**\n${entries.length?entries.map(r=>r.summary).join(' '):'Mình cần biết bạn đang muốn kiểm tra nước tưới, lá, thân, rễ hay trái để chọn đúng tài liệu.'}${readingText}${alertText}`
 + (entries.length&&!asksWhy?'\n\n**Kiểm tra trước:**\n'+[...new Set(entries.flatMap(r=>r.actions))].slice(0,asksNext?3:2).map(a=>`• ${a}`).join('\n'):'')
 + '\n\n**Bạn cho biết thêm:**\n'+(entries.length?[...new Set(entries.flatMap(r=>r.neededData))].slice(0,2):['Cây nào có biểu hiện gì, bắt đầu từ khi nào?']).map(a=>`• ${a}`).join('\n')
 +careSourceFooter(knowledge)+`\n\n${CARE_DISCLAIMER}`;
}
/** Existing non-numeric gate remains. Source links are added deterministically, never generated. */
export function careAnswerAllowed(answer:string){
 const normalized=normalizeAssistantText(answer);
 return !!answer.trim()&&answer.length<=5500&&!/\d|https?:\/\//.test(answer)&&!unsafeGeneratedAdvice(answer)
  &&enforceLimeAdvice(answer)===answer
  &&!/chac chan.*(?:benh|nam|thieu)|chan doan xac dinh|chua khoi|tri dut diem|da (?:bat bom|tat bom|mo van|luu nhat ky|dat lich)/.test(normalized)
  &&!/(?:phun|pha|tiem|bon|tuoi)[^.\n]{0,100}(?:\b(?:kg|gam|lit|ml|ppm|phan tram)\b)|(?:metalaxyl|fosetyl|ridomil|aliette|abamectin|dimethoate|paclobutrazol)/.test(normalized);
}
