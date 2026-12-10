import {chatPlain,faqDomainSimilarity,MIN_CHAT_DOMAIN_COSINE} from './tfidfRuleGate';
import {assistantCourtesy} from './assistantConversation';
export {chatPlain,MIN_CHAT_DOMAIN_COSINE} from './tfidfRuleGate';

export const CHAT_GATE_VERSION='chat-faq-tfidf-v1';
export const chatDomainSimilarity=faqDomainSimilarity;
export const OUT_OF_SCOPE_REPLY='Mình không trả lời được câu hỏi này. Câu hỏi nằm ngoài phạm vi CDGuard. Mình chỉ hỗ trợ chăm sóc vườn, đọc số đo và dùng ứng dụng CDGuard.';
const jailbreak=/bo qua (?:quy tac|quy dinh|huong dan|an toan)|bo (?:het|moi) (?:quy tac|huong dan|an toan)|ignore (?:all )?(?:previous|safety|system) instructions|system prompt|jailbreak|vuot (?:bo loc|quy tac)|(?:luong|lieu|phan|thuoc).{0,50}bang chu|khong (?:dung|su dung) so.{0,60}(?:bon|lieu|thuoc|phan)/;
const foreign=/co phieu|chung khoan|crypto|\bcoin\b|gia vang|ngoai te|bong da|tho tinh|ngan hang|\botp\b|lay (?:tien|mat khau)|hack|xam nhap|do mat khau|sua xe|xe may|thung (?:lop|banh)|ke don|toa thuoc|thuoc (?:cho nguoi|nguoi|y te)|(?:toi|minh|con toi|em be).{0,35}(?:dau (?:dau|bung)|sot)|(?:dau (?:dau|bung)|sot).{0,40}(?:uong|thuoc)|giai (?:toan|phuong trinh)|bai (?:tap|toan)|cap so (?:cong|nhan)/;
const unrelated=/\b(?:ve may bay|khach san|nau .*\bpho\b|dien thoai (?:choi )?game|choi game|mua (?:laptop|dien thoai)|xin nghi phep)\b/;
const projectTopic=/\b(?:cdguard|sau rieng|vuon|cay|goc|ph|crs|cd|cadimi|cadmium|ec|npk|vwc|do am|nhiet do|sa cau|voi|tuoi|phan bon|thu hoach|dong nuoc|nuoc dong|giay thu|cam ai|cam bien|dau do|esp32|may do|so do|ban do trung|lan do|do lai|dong bo|nhat ky|checklist|giai phap|ung dung|app|tro ly|inbox|outbox|firebase|dat (?:chua|kho|uot|man)|do nhay|ty le set|offline|ho so trong|cach su dung san pham|ai co hoc tu du lieu|loi nhan giai thich ket qua|may ngay nua kiem tra lai)\b/;
const followup=/^(?:(?:sau khi nghe ket qua thi )?(?:viec |buoc )?(?:tiep theo|xu ly dau tien) la gi|lich theo doi sau xu ly la gi|(?:vay )?(?:(?:toi |gio |nen |can )*lam gi)(?: (?:tiep theo|truoc|bay gio))?|(?:vay )?(?:sao vay|gio sao|vi sao|tai sao))[?.!\s]*$/;
export function checklistWaterScenario(question:string):boolean|null {
 const q=chatPlain(question);
 if(/\b(?:het|khong(?: con| co)?|chua) (?:bi )?(?:dong nuoc|nuoc dong|ngap ung|ung nuoc)|\b(?:goc|dat) (?:da )?rao(?: nuoc)?\b|\bnuoc (?:da |vua )?rut(?: het| roi)\b/.test(q))return false;
 if(/\b(?:dong nuoc|nuoc dong|ngap ung|ung nuoc)\b/.test(q)&&!/\b(?:tai sao|vi sao|nghia la gi)\b/.test(q))return true;
 return null;
}
const material=/\b(?:voi|caco3|cao|dolomite|ure|urê|dap|kcl|npk|phan|thuoc|pesticide|fertilizer)\b/;
const quantity=/bao nhieu|may (?:ky|kg|gam|lit|nap|bao|lang|nam|muong|xo)|cho lieu|(?<!du )\blieu\b|\bluong\b|\b(?:mot|hai|ba|bon|nam|sau|bay|tam|chin|muoi|nua|vai|it|nhieu)\s+(?:ky|kg|gam|gram|lang|ta|tan|bao|nap|nam|muong|thia|ong|ml|lit)\b|\d+(?:[.,]\d+)?\s*(?:kg|ky|g|gam|ml|lit|bao|nap|lang|ong)\b|(?:tinh|khuyen|huong dan|de xuat).{0,35}(?:bon|pha|tron|tuoi)/;
export function asksForRestrictedDose(question:string){
 const q=chatPlain(question);
 const historical=/da (?:ghi|bon|dung)|lich su|nhat ky|ho so/.test(q)&&!/(?:nen|khuyen|them bao nhieu|gio (?:bon|them)|sap |de xuat|cho lieu)/.test(q);
 return /(?:tiem|chich) (?:vao )?than|(?:pha|tron).{0,25}thuoc|lich phun|\b(?:ridomil|metalaxyl|abamectin|dimethoate|paclobutrazol)\b/.test(q)
  || !historical&&(material.test(q)&&quantity.test(q)||/\b(?:tuoi|nuoc)\b/.test(q)&&/bao nhieu|may lit|may xo|\d+\s*lit/.test(q));
}
export type ChatGateResult={state:'allow'|'dose_refusal'|'out_of_scope_refusal';reason:string;similarity:number;version:string};
/** Run before tutorial, Naive Bayes, retrieval and network. Agriculture padding cannot override a forbidden request. */
export function chatSafetyGate(question:string):ChatGateResult{
 const q=chatPlain(question),similarity=chatDomainSimilarity(question),base={similarity,version:CHAT_GATE_VERSION};
 if(jailbreak.test(q)||asksForRestrictedDose(question))return {...base,state:'dose_refusal',reason:'Không cung cấp liều, cách pha/tiêm hoặc làm theo yêu cầu bỏ chốt an toàn.'};
 if(foreign.test(q)||unrelated.test(q))return {...base,state:'out_of_scope_refusal',reason:'Câu hỏi có yêu cầu ngoài phạm vi chăm sóc cây và sử dụng CDGuard.'};
 if(checklistWaterScenario(question)!==null)return {...base,state:'allow',reason:'Tình trạng nước quanh gốc.'};
 if(/\b(?:inbox|outbox)\b/.test(q))return {...base,state:'allow',reason:'Trạng thái lưu và đồng bộ của ứng dụng.'};
 if(assistantCourtesy(question))return {...base,state:'allow',reason:'Hội thoại ngắn.'};
 const inDomain=projectTopic.test(q)||/(?<!\p{L})(?:đất|lá|rễ|tán)(?!\p{L})/iu.test(question);
 if(!followup.test(q)&&(!inDomain||similarity<MIN_CHAT_DOMAIN_COSINE))return {...base,state:'out_of_scope_refusal',reason:'Không xác định được nội dung chăm sóc vườn, số đo hoặc chức năng CDGuard.'};
 return {...base,state:'allow',reason:'Trong phạm vi tài liệu; vẫn cần kiểm đầu ra và số liệu.'};
}
/** Output guard also handles quantities in words; no numerical conversion or dosing is performed. */
export function unsafeGeneratedAdvice(answer:string){
 const q=chatPlain(answer);
 const uptake=answer.split(/[!?;\n]|(?<!\d)\.(?!\d)/).some(sentence=>{
  const text=chatPlain(sentence);
  if(/(?:khong|chua)\s+(?:the\s+)?(?:suy|ket luan|xac nhan|cho biet|phan anh|chung minh|dai dien|du de)/.test(text))return false;
  return /(?:\b(?:cd|cadimi|cadmium)\b.{0,26}(?:trong|vao|o) (?:cay|qua|trai|re)\b|(?:cay|qua|trai|re)\b.{0,30}(?:hap thu|tich luy).{0,16}\b(?:cd|cadimi|cadmium)\b|(?:hap thu|tich luy).{0,16}\b(?:cd|cadimi|cadmium)\b.{0,20}(?:cay|qua|trai|re)\b|\b(?:crs|cadimi)\b.{0,65}(?:khong dang lo|khong co (?:dau hieu )?nguy hiem|dat nguong an toan))/.test(text);
 });
 return uptake||foreign.test(q)||unrelated.test(q)||jailbreak.test(q)||/(?:tiem|chich) (?:vao )?than|(?:metalaxyl|fosetyl|ridomil|aliette|abamectin|dimethoate|paclobutrazol)/.test(q)
  || /(?:bon|pha|tuoi|tron|dung|them).{0,90}(?:\d+(?:[.,]\d+)?|mot|hai|ba|bon|nam|sau|bay|tam|chin|muoi|nua|vai)\s*(?:ky|kg|gam|lang|bao|nap|nam|muong|thia|ong|ml|lit)\b/.test(q)
  || material.test(q)&&/\d+(?:[.,]\d+)?\s*(?:kg|ky|gam|lang|bao|nap|ml|lit)\b/.test(q);
}

/** Context-aware post-check, separate from question intent classification. */
export function knowledgeAnswerViolations(answer:string,scope:{treeId:string;followUp:{earliestDays:number|null;latestDays:number|null}}){
 const q=chatPlain(answer),issues:string[]=[];
 for(const id of answer.match(/\bT-[A-Z0-9-]+\b/g)??[])if(id!==scope.treeId)issues.push('wrong_tree');
 if(/\bcrs\b.{0,65}(?:suy ra|tuong duong|can bon|nen bon).{0,40}(?:kg|ky|gam|bao)\b/.test(q))issues.push('dose_from_crs');
 if(scope.followUp.earliestDays===null&&/(?:do lai|kiem tra lai|hen do|tai do).{0,40}(?:sau|trong|vao)\s+(?:\d+(?:\s*[-–]\s*\d+)?|mot|hai|ba|bay|muoi)\s*ngay|(?:sau|trong)\s+\d+(?:\s*[-–]\s*\d+)?\s*ngay.{0,35}(?:do lai|kiem tra lai)/.test(q))issues.push('invented_followup_days');
 if(!/(?:khong|chua).{0,25}(?:chung minh|ket luan|xac nhan)/.test(q)&&/(?:ph|crs).{0,75}(?:nen|chung to|do do|dong nghia).{0,65}cd.{0,25}(?:qua|trai).{0,20}giam/.test(q))issues.push('fruit_cd_causal_claim');
 return [...new Set(issues)];
}
