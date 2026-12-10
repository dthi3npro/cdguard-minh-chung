import {sensorUsageReply} from './sensorUsageReply';
import {crsResearchBand} from '../utils/cdResearchModel';
import {localUsageAnswer} from './usageKnowledge';
import {learningIntentReply} from './learningIntent';
import {limeProductReply} from './limeProductAssistant';
import {sourceHistoryReply} from './assistantSourceHistory';
import {assistantSmallTalk} from './assistantConversation';
import {carePhReply} from './durianPhCare';
import {durianCareKnowledge,localCareAnswer,careAnswerAllowed,careStoredReadings,CARE_DISCLAIMER} from './durianCareAssistant';
import {localCRSAnswer,CRS_ASSISTANT_DISCLAIMER} from './crsAssistantReply';
import {readGardenAssistantContext,buildGardenAssistantPrompt} from './gardenAssistantContext';
import type {AssistantModule} from '../config/assistantModules';
import {buildTreeCareAssistantContext,readTreeCareAssistantContext} from './treeCareAssistantContext';
import {buildTreeCRSContext,readTreeCRSContext} from './treeCRSContext';
import type { Garden, ChatMessage } from '../types';
import { buildAgronomyAdvice, formatAgronomyAdvice } from './agronomyAdviceService';
import { comparisonReply } from './gardenComparisonService';
import { buildSoilRuleAnalysis } from './soilRuleAnalysis';
import type { SoilAnalysisScope } from './soilRuleAnalysis';
import { getAnalysisMeasurements } from './analysisMeasurements';
import { roomStorageService } from './roomStorageService';
import { classifyDialogueIntent } from './localDialogueService';
import { askHostedAI } from './geminiService';
import { formatSoilInsight, formatSoilSource } from './soilInsightService';
import { asksForLimeDose, enforceLimeAdvice, LIME_DATA_NOTICE } from './limeAdviceGuard';
import { PENDING_CRS_NOTICE } from './pendingCrsGuard';
import {buildChatContext,contextualFollowupReply,type ChatContext,type ChatRuntimeState} from './chatContextBuilder';
import {chatRefusal,groundedChatReply,scopedChatHistory,groundedAnswerAllowed,isCrsImprovementQuestion} from './chatGrounding';
import {chatPlain,OUT_OF_SCOPE_REPLY} from './chatSafetyGate';
import {readingPhIndex} from './phIndex';

export const MANDATORY_DISCLAIMER = '\n\n⚠️ CDGuard đánh giá điều kiện đất; CRS không thay thế kết quả xét nghiệm Cadmium tại phòng thí nghiệm.';

function appHelpReply(question: string): string {
  const text = question.toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (/lich su|bieu do|xu huong/.test(text)) return 'Bạn mở Vườn rồi chọn Lịch sử đo để xem các lần đo đã lưu theo ngày và cây. Nếu chưa lưu số đo, mục này sẽ chưa có lịch sử.';
  if (/chup|anh la|benh la/.test(text)) return 'Bạn mở Tiện ích rồi chọn công cụ chụp lá. Chụp rõ cả mặt trên, mặt dưới lá và một ảnh toàn cây; kết quả nhận dạng chỉ là gợi ý để kiểm tra thêm.';
  if (/so sanh/.test(text)) return 'Bạn mở Trợ lý, bấm So sánh, chọn ít nhất hai vườn rồi gửi yêu cầu. CDGuard sẽ đối chiếu số đo của từng vườn riêng.';
  if (/doi vuon|them vuon|chon cay|them cay|ban do/.test(text)) return 'Bạn đổi vườn ở thanh chọn trên đầu app. Vào Vườn để thêm hoặc chọn cây; sơ đồ vườn nằm trong cùng mục để tìm đúng vị trí cây.';
  if (/bao cao|xuat/.test(text)) return 'Bạn mở Tiện ích rồi chọn Báo cáo. Báo cáo dùng các lần đo đã lưu và ghi rõ thời điểm đo; hãy xem khoảng thời gian trước khi chia sẻ.';
  if (/\bdo\b|thiet bi|ket noi|cam bien|firebase|luu/.test(text)) return 'Trước khi đo, hãy chọn đúng vườn và cây. Mở mục Đo và lưu dữ liệu, thao tác đo trên phần cứng, kiểm tra kết quả rồi bấm Lưu dữ liệu lên Firebase. Trạng thái kết nối thiết bị được hiển thị riêng.';
  return 'Bạn mở biểu tượng sách ở góc Trợ lý rồi chọn Cách dùng app để xem hướng dẫn từng chức năng. Nếu nói rõ bạn đang muốn đo đất, chụp lá, xem lịch sử hay lập báo cáo, mình sẽ chỉ đúng bước.';
}

async function buildChatMessage(message: string, history: ChatMessage[], garden: Garden, gardens: Garden[] = [garden], comparisonIds: string[] = [], scope: SoilAnalysisScope = {}): Promise<string> {
  if (!message.trim()) return 'Bạn nhập câu hỏi nhé.';
  if (message.length > 2000) return 'Bạn rút gọn câu hỏi dưới 2.000 ký tự nhé.';
  const comparisonRequested = comparisonReply(message, garden, gardens, comparisonIds) !== null;
  if (comparisonRequested) {
    const snapshots = await Promise.all(gardens.map(async item => ({ garden: item, data: await getAnalysisMeasurements(item) })));
    const analyses = new Map(snapshots.map(({ garden: item, data }) => [item.id, buildSoilRuleAnalysis(item, {}, data.observations)]));
    const comparison = comparisonReply(message, garden, gardens, comparisonIds, item => analyses.get(item.id)!);
    const unavailable = snapshots.filter(item => item.data.cloudStatus === 'unavailable').map(item => item.garden.name);
    const partial = snapshots.filter(item => item.data.cloudStatus === 'partial').map(item => item.garden.name);
    return `${comparison}${unavailable.length ? `\n\nChưa đọc được Firebase tại: ${unavailable.join(', ')}; đối chiếu dữ liệu trên thiết bị này.` : ''}${partial.length ? `\n\nChỉ đọc được một nhánh Firebase tại: ${partial.join(', ')}.` : ''}${MANDATORY_DISCLAIMER}`;
  }
  const previousQuestion = [...history].reverse().find(item => item.sender === 'user' && item.text !== message
    && !['greeting', 'thanks', 'identity', 'out_of_scope', 'unclear'].includes(classifyDialogueIntent(item.text)))?.text;
  const asksForMeasurementAnalysis = /phân tích (kỹ |chi tiết )?(chỉ số|số đo|đất|vườn)|đọc (chỉ số|số đo)|đánh giá (chỉ số|số đo|đất|vườn)|chỉ số (gần nhất|hiện tại|này)/i.test(message);
  let intent = asksForMeasurementAnalysis ? 'agronomy' : classifyDialogueIntent(message);
  if (intent === 'unclear' && previousQuestion && /^(nó|vậy|thế|còn|rồi|sao|tại sao|nói thêm|cho biết thêm)/i.test(message.trim())) intent = 'explain';
  if (intent === 'greeting') return `Chào bạn! Mình đang cùng bạn theo dõi ${garden.name}. Bạn muốn xem tình trạng vườn, hỏi về một số đo hay lên việc cần kiểm tra hôm nay?`;
  if (intent === 'thanks') return 'Mình rất vui vì đã giúp được bạn. Khi có số đo hoặc ảnh mới, cứ gửi câu hỏi tiếp nhé.';
  if (intent === 'identity') return `Mình là trợ lý CDGuard cho ${garden.name}. Mình có thể giải thích số đo đã lưu, đối chiếu tài liệu tiếng Việt, gợi ý điều cần kiểm tra và so sánh các vườn bạn chọn. Bạn có thể hỏi như đang trao đổi với người phân tích: “Vườn đang thế nào?”, “Vì sao bạn nhận định vậy?” hoặc “Tiếp theo nên kiểm tra gì?”.`;
  if (intent === 'app_help') return appHelpReply(message);
  if (intent === 'out_of_scope' || intent === 'unclear') return `Mình chưa rõ câu này liên quan đến ${garden.name} hay chức năng nào của CDGuard. Bạn muốn hỏi về cây, số đo đất, ảnh lá, thiết bị hay cách dùng app? Bạn nói thêm một chút để mình hỗ trợ đúng ý nhé.`;
  const snapshot = await getAnalysisMeasurements(garden);
  const soil = buildSoilRuleAnalysis(garden, scope, snapshot.observations);
  const dialogueQuestion = ['evidence', 'explain', 'next_steps'].includes(intent) && previousQuestion
    ? `${previousQuestion} ${message}` : message;
  const advice = buildAgronomyAdvice(garden, dialogueQuestion, soil);
  const questionSoil = advice.soil;
  const detailedInsight = formatSoilInsight(questionSoil);
  const includeMetricDetail = asksForMeasurementAnalysis || /\b(pH|EC|CRS)\b|độ ẩm|nhiệt độ|số đo|chỉ số|tình trạng vườn|vườn đang/i.test(dialogueQuestion);
  const treeName = scope.treeId ? roomStorageService.getTreeLocations(garden.id).find(tree => tree.id === scope.treeId)?.name || scope.treeId : '';
  const provenance = `**Phạm vi:** ${garden.name}${scope.treeId ? ` · ${treeName}` : ' · toàn vườn'}. `
    + (soil.latestMeasuredAt ? `Bản ghi gần nhất ngày ${new Date(soil.latestMeasuredAt).toLocaleString('vi-VN')}${soil.latestRecordId ? `, mã ${soil.latestRecordId}` : ''}; ${formatSoilSource(soil)}.` : 'Chưa có số đo hợp lệ trong phạm vi này.')
    + (snapshot.cloudStatus === 'unavailable' ? ' Chưa đọc được Firebase; đang dùng dữ liệu trên thiết bị này.'
      : snapshot.cloudStatus === 'partial' ? ' Chỉ đọc được một nhánh Firebase; dữ liệu có thể chưa đầy đủ.'
        : ' Đã đối chiếu số đo Firebase.')
    + (questionSoil !== soil ? ' Câu hỏi nhắc cây khác với vườn đang chọn; không dùng số đo vườn này để kết luận cho cây đó.' : '');
  if (advice.matches.length || questionSoil.hasData) {
    try {
      const hostedReply = await askHostedAI(dialogueQuestion, history, garden, questionSoil,
        includeMetricDetail && questionSoil.hasData ? 'analysis' : 'chat');
      const allowedUrls = new Set(advice.sources.map(source => source.url));
      const mentionedUrls = hostedReply?.match(/https?:\/\/[^\s)\]>]+/g) || [];
      if (hostedReply && mentionedUrls.every(url => allowedUrls.has(url.replace(/[.,;!?]+$/, '')))) {
        const sourceLines = advice.sources.slice(0, 3).map(source => `• ${source.title}: ${source.url}`);
        return `${provenance}\n\n${hostedReply}`
          + (includeMetricDetail ? `\n\n**Chi tiết số đo đã lưu:**\n${detailedInsight}` : '')
          + (sourceLines.length ? `\n\n**Nguồn đối chiếu tiếng Việt:**\n${sourceLines.join('\n')}` : '')
          + `${MANDATORY_DISCLAIMER}`;
      }
    } catch {
      // The local answer below remains available when the hosted model cannot respond.
    }
  }
  if (intent === 'evidence') {
    const sourceLines = advice.sources.slice(0, 3).map(source => `• ${source.title}: ${source.url}`);
    return `${provenance}\n\nMình dựa vào ${questionSoil.hasData ? `số đo đã lưu trong phạm vi này:\n${detailedInsight}` : 'tài liệu tham khảo; hiện chưa có số đo hợp lệ để kết luận về cây đang hỏi.'}`
      + (sourceLines.length ? `\n\nNguồn đối chiếu tiếng Việt:\n${sourceLines.join('\n')}` : '\n\nChưa có nguồn đủ sát với câu hỏi này; mình chưa thể khẳng định thêm.')
      + `\n\nNếu bạn muốn, mình có thể giải thích từng chỉ số hoặc chỉ ra dữ liệu còn thiếu.${MANDATORY_DISCLAIMER}`;
  }
  if (intent === 'explain') {
    return `${provenance}\n\n${detailedInsight}`
      + (advice.matches[0] ? `\n\nĐối chiếu tài liệu: ${advice.matches[0].record.summary}` : '')
      + `\n\nĐiều mình còn cần biết: ${advice.missingData.slice(0, 2).join('; ') || 'giai đoạn cây và tình trạng ngoài vườn'}.${MANDATORY_DISCLAIMER}`;
  }
  if (intent === 'next_steps') {
    const actions = [...new Set(advice.matches.flatMap(item => item.record.actions))].slice(0, 3);
    return `${provenance}\n\n${includeMetricDetail ? `${detailedInsight}\n\n` : ''}Mình đề xuất kiểm tra theo thứ tự:\n${(actions.length ? actions : [
      'Đo lại cùng cây và cùng độ sâu để có số liệu mới.',
      'Ghi tình trạng lá, rễ, nước tưới và việc đã làm gần đây.',
    ]).map((action, index) => `${index + 1}. ${action}`).join('\n')}`
      + `\n\nSau đó gửi số đo hoặc ảnh mới, mình sẽ đối chiếu tiếp. Chưa chốt thuốc hay liều phân chỉ từ các chỉ số này.${MANDATORY_DISCLAIMER}`;
  }
  if (!advice.matches.length) return `${provenance}\n\n${detailedInsight}\n\nMình hiểu bạn đang hỏi về ${advice.cropName}, nhưng bộ tài liệu tại chỗ chưa có hướng dẫn đủ sát để khẳng định cách xử lý. Bạn cho mình biết cây nào, biểu hiện nhìn thấy từ khi nào và số đo hoặc ảnh mới nhất nhé. Mình sẽ dựa vào đó để đối chiếu tiếp.${MANDATORY_DISCLAIMER}`;
  return `${provenance}\n\n${formatAgronomyAdvice(advice, true)}${MANDATORY_DISCLAIMER}`;
}

export function offlineChatMessage(message: string, garden: Garden): string {
  const small=assistantSmallTalk(message,'crs');if(small)return small;
  const refusal=chatRefusal(message);
  if(refusal===OUT_OF_SCOPE_REPLY)return refusal;
  const context=buildChatContext(garden);
  const text=refusal??contextualFollowupReply(message,context)??enforceLimeAdvice(formatAgronomyAdvice(buildAgronomyAdvice(garden,message),true));
  return groundedChatReply(text,context)+MANDATORY_DISCLAIMER;
}

export async function sendChatMessage(message: string, history: ChatMessage[], garden: Garden, gardens: Garden[] = [garden], comparisonIds: string[] = [], scope: SoilAnalysisScope = {}): Promise<string> {
  const small=assistantSmallTalk(message,'crs');if(small)return small;
  const refusal=chatRefusal(message);if(refusal===OUT_OF_SCOPE_REPLY)return refusal;
  const context=buildChatContext(garden,{treeId:scope.treeId});
  if(refusal)return finishAssistant(groundedChatReply(refusal,context));
  const followup=contextualFollowupReply(message,context);if(followup)return finishAssistant(groundedChatReply(followup,context));
  const text = await buildChatMessage(message, scopedChatHistory(history,context), garden, gardens, comparisonIds, scope);
  const guarded = enforceLimeAdvice(text);
  return finishAssistant(groundedChatReply(guarded===text?text:guarded,context));
}

const SHORT_REMINDER='Tham khảo thêm cán bộ khuyến nông. CRS không thay xét nghiệm.';
function finishAssistant(text:string){
 const clean=text.replace(/\*\*Từ số đo đã lưu\*\*\s*/gi,'')
  .replace(/(?:Thông tin |Chỉ mang tính )?[Tt]ham khảo(?: thêm)?(?:,? nên hỏi| và hỏi| hỏi)? cán bộ khuyến nông[^.\n]*\./g,'').replace(/Thông tin trên chỉ mang tính tham khảo[^.\n]*\./gi,'')
  .replace(/(?:nên |hãy )?hỏi cán bộ khuyến nông[^.\n]*\./gi,'')
  .replace(/CRS không (?:phải kết quả|thay thế kết quả|thay) xét nghiệm(?: cadimi| cadmium)?[^.\n]*\./gi,'').trim();
 return `${clean}\n\n${SHORT_REMINDER}`;
}
function numbersAllowed(answer:string,context:unknown){
 if(/\d\s*(?:kg|g|tấn|tạ|mg\s*\/\s*kg|µg\s*\/\s*kg|ug\s*\/\s*kg|%)/i.test(answer))return false;
 const scoped=context as {readings?:Array<{ph?:number|null}>,sourceHistory?:{metrics?:{ph?:number|null}}};
 const phValues=[...(scoped.readings??[]).map(row=>row.ph),scoped.sourceHistory?.metrics?.ph].filter((v):v is number=>typeof v==='number'&&Number.isFinite(v));
 for(const match of answer.matchAll(/\bpH\b[^\d\n.!?]{0,35}(\d+(?:[.,]\d+)?)/gi)){
  const token=match[1].replace(',','.');const decimals=token.split('.')[1]?.length??0;
  if(!phValues.some(v=>Number(v.toFixed(Math.min(decimals,3)))===Number(token)))return false;
 }
 const permitted=new Set<string>();
 const add=(v:unknown)=>{if(typeof v==='number'&&Number.isFinite(v)){for(let n=0;n<=3;n++)permitted.add(String(Number(v.toFixed(n))));}else if(Array.isArray(v))v.forEach(add);else if(v&&typeof v==='object')Object.values(v).forEach(add);};
 add(context);
 const body=answer.replace(/^\s*[1-9][.)]\s+/gm,'').replace(/\/\s*100\b/g,'');
 return [...body.matchAll(/(?<![\w])\d+(?:[.,]\d+)?/g)].every(m=>permitted.has(String(Number(m[0].replace(',','.')))));
}
export type AssistantProgress = (phase:'local'|'ai'|'fallback'|'done')=>void;

/** No garden comparison, ambient chat history, or invented scores in the tree-only assistant. */
async function sendTreeCRSCore(message:string, history:ChatMessage[], garden:Garden, treeId:string,onProgress?:AssistantProgress,chatContext?:ChatContext):Promise<string> {
  onProgress?.('local');
  const learningReply=learningIntentReply(message); if(learningReply)return learningReply;
  const sensorHelp=sensorUsageReply(message); if(sensorHelp)return sensorHelp;
  const context=readTreeCRSContext(garden,treeId);
  if(chatContext?.tree){const t=chatContext.tree;context.readings=context.readings.filter(r=>r.id===t.latestMeasurementId||r.id===t.previousMeasurementId);
   context.newCRS=readingPhIndex(garden,roomStorageService.getMeasurements(garden.id).find(r=>r.id===t.latestMeasurementId&&r.spotId===treeId),chatContext.capturedAt).analysis??null;
   context.crsBand={label:context.newCRS?.band.label??'Chưa tính',count:context.newCRS?.crsRaw!=null?1:0};}
  const disclaimer='CRS không phải kết quả xét nghiệm cadimi. Thông tin tham khảo, nên hỏi cán bộ khuyến nông.';
  if(!message.trim())return `Bạn nhập câu hỏi về cây đang chọn. ${disclaimer}`;
  if(/vườn khác|cây khác|đổi cây/i.test(message))return `Trợ lý này chỉ đọc hồ sơ ${context.tree.name}. Chọn đúng cây trong trang CRS trước khi hỏi. ${disclaimer}`;
  const small=assistantSmallTalk(message,'crs');
  const usage=localUsageAnswer(message);if(small)return small;if(usage)return usage;
  const localAnswer=(small?`${small} ${disclaimer}`:limeProductReply(message,garden,history)??localCRSAnswer(message,history,context.tree.name,context.soilTexture,context.liming,true,context.readings,context.newCRS));
  const fallback=()=>{
    onProgress?.('fallback');
    return chatContext&&isCrsImprovementQuestion(message)
      ?contextualFollowupReply('Giải pháp',chatContext)??localAnswer
      :localAnswer;
  };
  if(/\bec\b|độ ẩm|nhiệt độ|\bnpk\b|n\s*[/,]\s*p\s*[/,]\s*k|tưới|bón phân|chăm sóc/i.test(message))return `Bạn mở Trợ lý chăm sóc vườn để hỏi số đo và việc chăm sóc. Trợ lý CRS chỉ đọc pH, CRS, sa cấu và lịch sử bón vôi của cây đang chọn. ${disclaimer}`;
  if(asksForLimeDose(message))return `${LIME_DATA_NOTICE} ${disclaimer}`;
  if(/crs\s+(?:là gì|nghĩa là gì)/i.test(message))return localAnswer;
  if(/công thức|cơ chế hóa học/i.test(message))return localAnswer;
  try {
    const {askHostedAIDirect}=await import('./geminiService');
    // Only history from this module/account/garden/tree is supplied by ModuleAssistant.
    onProgress?.('ai');
    const answer=await askHostedAIDirect(buildTreeCRSContext(message,context,history),'chat',context.newCRS,undefined,chatContext);
    if(answer===LIME_DATA_NOTICE||answer===PENDING_CRS_NOTICE)return fallback();
    if(/\b\d+(?:[.,]\d+)?\s*(?:kg|g|tấn|tạ)\b/i.test(answer))return fallback();
    // Render numeric CRS explanations locally from the scoped result. Hosted
    // prose cannot introduce another numerical claim through a paraphrase.
    if(!answer.trim()||answer.length>5500||!(chatContext?groundedAnswerAllowed(answer,chatContext,message):numbersAllowed(answer,context)))return fallback();
    onProgress?.('done');
    return enforceLimeAdvice(answer);
  } catch {return fallback();}
}

/** Care keeps its own retrieval, history and garden/tree context. */
async function sendTreeCareCore(message:string,history:ChatMessage[],garden:Garden,treeId:string,onProgress?:AssistantProgress,chatContext?:ChatContext):Promise<string>{
 onProgress?.('local');
  const learningReply=learningIntentReply(message); if(learningReply)return learningReply;
  const sensorHelp=sensorUsageReply(message); if(sensorHelp)return sensorHelp;
 const context=readTreeCareAssistantContext(garden,treeId);
 if(chatContext?.tree){const t=chatContext.tree;context.readings=context.readings.filter(r=>r.id===t.latestMeasurementId||r.id===t.previousMeasurementId);}
 const disclaimer=CARE_DISCLAIMER;
 if(!message.trim())return `Bạn nhập câu hỏi chăm sóc cây đang chọn. ${disclaimer}`;
 if(/vườn khác|cây khác|đổi cây/i.test(message))return `Chọn cây cần hỏi trong trang chăm sóc. Trợ lý chỉ đọc cây đang chọn. ${disclaimer}`;
 const phReply=carePhReply(message,context.tree.name,context.readings[0]?.ph,garden.crop);if(phReply)return phReply;
 if(/\bcrs\b|cadimi|cadmium|sa cấu|bón vôi|liều vôi|lượng vôi/i.test(message))return `Bạn mở Trợ lý CRS để hỏi về CRS, sa cấu và vôi. Hội thoại hai phần được tách riêng. ${disclaimer}`;
 const small=assistantSmallTalk(message,'care');if(small)return small;const usage=localUsageAnswer(message);if(usage)return usage;
 if(asksForLimeDose(message)||/liều|bao nhiêu.*(?:phân|thuốc)|(?:phân|thuốc).*bao nhiêu/i.test(message))return `Chưa có lượng phân hoặc thuốc đã được duyệt cho cây này. Bạn cho biết giai đoạn và loại vật tư đã dùng; mình có thể giúp chuẩn bị thông tin để hỏi cán bộ. Không tự suy liều từ số đo. ${disclaimer}`;
 const knowledge=durianCareKnowledge(message,history,garden.crop,[context.stage]);
 if(knowledge.scopeMismatch)return localCareAnswer(knowledge,context.tree.name,context.alerts);
 const fallback=()=>{onProgress?.('fallback');return localUsageAnswer(message)??(small?`${small} ${disclaimer}`:localCareAnswer(knowledge,context.tree.name,context.alerts,true,careStoredReadings(message,context.readings)));};
 try{
  const {askHostedAIDirect}=await import('./geminiService');
  onProgress?.('ai');
  const answer=await askHostedAIDirect(buildTreeCareAssistantContext(message,context,history),'chat',undefined,undefined,chatContext);
  if(chatContext?!groundedAnswerAllowed(answer,chatContext,message):!careAnswerAllowed(answer)||!numbersAllowed(answer,context))return fallback();
  onProgress?.('done');
  return enforceLimeAdvice(answer);
 }catch{return fallback();}
}

/** Garden chats never read tree-chat or other module histories. */
async function sendGardenModuleMessage(module:AssistantModule,message:string,history:ChatMessage[],garden:Garden,onProgress?:AssistantProgress,chatContext?:ChatContext):Promise<string>{
 onProgress?.('local');
  const learningReply=learningIntentReply(message); if(learningReply)return learningReply;
  const sensorHelp=sensorUsageReply(message); if(sensorHelp)return sensorHelp;
 const greeting=assistantSmallTalk(message,module);if(greeting)return greeting;
 const usage=localUsageAnswer(message);if(usage)return usage;
 const context=readGardenAssistantContext(garden,module);
 if(chatContext){context.readings=context.readings.filter(r=>r.measuredAt<=chatContext.capturedAt);if('currentCrs' in context)context.currentCrs={mean:chatContext.garden.currentCrsMean,count:chatContext.garden.currentCrsCount,total:chatContext.garden.totalTrees};}
 const sourceReply=!context.readings.length?sourceHistoryReply(message,context.sourceHistory):'';
 const disclaimer=`Thông tin tham khảo, nên hỏi cán bộ khuyến nông.${module==='crs'?' CRS không thay xét nghiệm cadimi.':''}`;
 if(!message.trim())return `Bạn nhập câu hỏi về toàn vườn. ${disclaimer}`;
 if(/vườn khác|đổi vườn|tất cả các vườn|so sánh (?:các|hai|nhiều|2) vườn/i.test(message))return `Trợ lý chỉ đọc ${garden.name}. Hãy đổi vườn trước khi hỏi về vườn khác. ${disclaimer}`;
 if(module==='care'){const latest=context.readings[0];const phReply=carePhReply(message,`${garden.name} · mẫu gần nhất`,latest?.ph,garden.crop);if(phReply)return phReply;}
 if(module==='crs'&&/\bec\b|độ ẩm|nhiệt độ|\bnpk\b|n\s*[/,]\s*p\s*[/,]\s*k|tưới|bón phân|chăm sóc/i.test(message))return `Mở Trợ lý chăm sóc vườn để hỏi số đo và việc chăm sóc. ${disclaimer}`;
 if(module==='care'&&/\bcrs\b|cadimi|cadmium|sa cấu|bón vôi|liều vôi|lượng vôi/i.test(message))return `Mở Trợ lý CRS để hỏi về CRS, sa cấu và vôi. ${disclaimer}`;
 if(asksForLimeDose(message)||/liều|bao nhiêu.*(?:phân|thuốc)|(?:phân|thuốc).*bao nhiêu/i.test(message))return `Chưa có liều đã được duyệt cho phạm vi này. Không tự suy liều từ số đo. ${disclaimer}`;
 const small=assistantSmallTalk(message,module);
 const knowledge=module==='care'?durianCareKnowledge(message,history,garden.crop,context.trees.flatMap(t=>'stage' in t?[t.stage]:[])):null;
 if(knowledge?.scopeMismatch)return localCareAnswer(knowledge,garden.name,context.alerts);
 if(module==='crs'&&/crs\s+(?:là gì|nghĩa là gì)/i.test(message))return localCRSAnswer(message,history,`${garden.name} · Toàn vườn`,garden.soilTexture,garden.limingHistory,true,context.readings,'newCRS' in context?context.newCRS:null);
 if(module==='crs'&&/công thức|cơ chế hóa học/i.test(message))return localCRSAnswer(message,history,`${garden.name} · Toàn vườn`,garden.soilTexture,garden.limingHistory,true,context.readings,'newCRS' in context?context.newCRS:null);
 const localCrs=()=>{
  if(small)return `${small} ${disclaimer}`;
  const limeReply=limeProductReply(message,garden,history);if(limeReply)return limeReply;
  if('currentCrs' in context&&context.currentCrs&&/crs/i.test(message)&&!/công thức|cơ chế|mô hình/i.test(message)){
   const stats=context.currentCrs;
   if(stats.mean===null&&'fieldHistoricalCrs' in context&&context.fieldHistoricalCrs?.mean!=null){const h=context.fieldHistoricalCrs;return `**${garden.name}**\nCRS trung bình lịch sử: **${h.mean.toLocaleString('vi-VN',{maximumFractionDigits:2})}/100** (mức ${crsResearchBand(h.mean).label.replace(/^Chỉ số /i,'')}) · ${h.count}/${h.total} cây đủ số đo. Tính từ pH từng điểm, rồi lấy trung bình theo cây. Số đo cần kiểm tra không được tính. Đây là dự đoán từ số đo gốc, không phải kết quả xét nghiệm cho mọi cây và không dùng tám mẫu phòng thí nghiệm làm số đo của vườn.\n\n${CRS_ASSISTANT_DISCLAIMER}`;}
   return `**${garden.name} · Toàn vườn**\n${stats.mean===null?'Chưa có đủ số đo để tính CRS trung bình. Bạn chọn cây, đo rồi lưu số đo nhé.':`CRS trung bình: **${stats.mean.toLocaleString('vi-VN',{maximumFractionDigits:2})}/100** (mức ${crsResearchBand(stats.mean).label.replace(/^Chỉ số /i,'')}) · ${stats.count}/${stats.total} cây có số liệu.\nMỗi cây lấy một lần đo hợp lệ gần nhất. Cây chưa đủ số liệu không được tính; không phải kết quả của mọi cây.`}\n\n${CRS_ASSISTANT_DISCLAIMER}`;
  }
  if(sourceReply)return `${sourceReply}\n\n${disclaimer}`;
  return localCRSAnswer(message,history,`${garden.name} · Toàn vườn`,garden.soilTexture,garden.limingHistory,true,context.readings,'newCRS' in context?context.newCRS:null);
 };
 const fallback=()=>{onProgress?.('fallback');return localUsageAnswer(message)??(small?`${small} ${disclaimer}`:module==='crs'?localCrs():sourceReply?`${sourceReply}\n\n${disclaimer}`:knowledge?localCareAnswer(knowledge,`${garden.name} · Toàn vườn`,context.alerts,true,careStoredReadings(message,context.readings)):localCrs());};
 try{
  const {askHostedAIDirect}=await import('./geminiService');
  const crsResult=null; // Whole-garden claims must use the separately verified aggregate.
  onProgress?.('ai');
  const mean='currentCrs' in context?(context.currentCrs?.mean??context.fieldHistoricalCrs?.mean??null):null;
  const answer=await askHostedAIDirect(buildGardenAssistantPrompt(message,context,history),'chat',crsResult,mean,chatContext);
  const usageAnswer=localUsageAnswer(message);
  if(usageAnswer){onProgress?.('done');return usageAnswer;}
  if(answer===LIME_DATA_NOTICE||answer===PENDING_CRS_NOTICE)return fallback();
  if(!answer.trim()||answer.length>5500||(chatContext?!groundedAnswerAllowed(answer,chatContext,message):!numbersAllowed(answer,context)||(knowledge&&!careAnswerAllowed(answer))))return fallback();
  onProgress?.('done');
  return enforceLimeAdvice(answer);
 }catch{return fallback();}
}
async function sendGroundedModule(module:AssistantModule,message:string,history:ChatMessage[],garden:Garden,treeId?:string,onProgress?:AssistantProgress,runtime?:ChatRuntimeState,corner?:import('../types').CornerIndex){
 const small=assistantSmallTalk(message,module);
 if(small){onProgress?.('local');return small;}
 const refusal=chatRefusal(message);
 if(refusal===OUT_OF_SCOPE_REPLY){onProgress?.('local');return refusal;}
 const context=buildChatContext(garden,{treeId,module,runtime,corner});
 if(refusal){onProgress?.('local');return finishAssistant(groundedChatReply(refusal,context));}
 // Learning explanations stay local even for a stale selected-tree link; no foreign data is read.
 const learning=learningIntentReply(message);
 if(context.app.scopeError){onProgress?.('local');return finishAssistant(groundedChatReply(learning??'Chọn lại cây có trong vườn trước khi hỏi về số đo.',context,true));}
 const scoped=scopedChatHistory(history,context);
 const normalized=chatPlain(message);
 const treeSummary=module==='crs'&&context.tree&&/tom tat|loi nhan/.test(normalized);
 const localReply=contextualFollowupReply(treeSummary?'Rủi ro':message,context);
 const asksRisk=/rui ro|nguy co|co dang lo|co nguy hiem/.test(normalized);
 const asksAction=!/vi sao|tai sao|ly do/.test(normalized)&&(/\blam gi\b|tiep theo|buoc xu ly|giai phap/.test(normalized)||isCrsImprovementQuestion(message));
 const checklist=module==='crs'&&asksAction&&!treeSummary&&!/cay khac|vuon khac|dong nuoc|nuoc dong|ngap ung/.test(normalized)
  &&context.protocolPlan?.protocolId!=='PROT-DRAIN-01'?context.app.priorityChecklist:null;
 const firstStep=checklist?.steps[0];
 const checklistReply=firstStep&&checklist?[
  `**${checklist.title} · ${firstStep.what}**\n${firstStep.how}`,
  context.app.careTimeline?.summary,
  ...checklist.sources.slice(0,1).map(({title,url})=>`Tài liệu làm cơ sở: [${title}](${url}).`),
 ].filter(Boolean).join('\n\n'):null;
 const riskSummary=treeSummary&&localReply?localReply.split('\n\n').filter(section=>!section.includes('•')&&!section.startsWith('Nguồn:')).slice(0,2).join(' '):null;
 const deterministic=checklistReply??riskSummary??localReply;
 const wantsExplanation=module==='crs'&&context.tree?.result?.status==='research'&&!/cay khac|vuon khac|doi cay|doi vuon|tat ca cac vuon/.test(normalized)&&
  (treeSummary||asksRisk||asksAction)&&!/dong nuoc|nuoc dong|ngap ung/.test(normalized);
 if(!learning&&deterministic&&wantsExplanation&&context.app.online===true){
  const {askHostedAIDirect}=await import('./geminiService');
  try{
   onProgress?.('ai');
   const analysis=readingPhIndex(garden,roomStorageService.getMeasurements(garden.id).find(r=>r.id===context.tree?.latestMeasurementId&&r.spotId===treeId),context.capturedAt).analysis;
   const riskOnly=asksRisk&&!asksAction&&!treeSummary;
   const verifiedTreeAnswer=riskOnly?deterministic.split('\n\n').filter(section=>!section.includes('•')&&!section.startsWith('Nguồn:')).join('\n\n'):deterministic;
   const prompt=JSON.stringify({question:message,verifiedTreeAnswer,riskOnly,explainChecklist:!!firstStep,conversation:scoped.map(m=>({role:m.sender,text:m.text,contextKey:m.contextKey}))});
   const answer=await askHostedAIDirect(prompt,'chat',analysis,undefined,context);
   if(answer===LIME_DATA_NOTICE||answer===PENDING_CRS_NOTICE)throw new Error('CHAT_RESPONSE_REPLACED');
   onProgress?.('done');
   const text=checklistReply?`${checklistReply}\n\n${answer}`:answer;
   return finishAssistant(groundedChatReply(text,context));
  }catch{onProgress?.('fallback');return finishAssistant(groundedChatReply(deterministic,context));}
 }
 if(deterministic){onProgress?.('local');return finishAssistant(groundedChatReply(deterministic,context));}
 if(learning){onProgress?.('local');return finishAssistant(groundedChatReply(learning,context,true));}
 const text=treeId?await(module==='crs'?sendTreeCRSCore:sendTreeCareCore)(message,scoped,garden,treeId,onProgress,context)
  :await sendGardenModuleMessage(module,message,scoped,garden,onProgress,context);
 return finishAssistant(groundedChatReply(text,context));
}
export async function sendGardenCRSMessage(message:string,history:ChatMessage[],garden:Garden,onProgress?:AssistantProgress,runtime?:ChatRuntimeState){return sendGroundedModule('crs',message,history,garden,undefined,onProgress,runtime);}
export async function sendGardenCareMessage(message:string,history:ChatMessage[],garden:Garden,onProgress?:AssistantProgress,runtime?:ChatRuntimeState){return sendGroundedModule('care',message,history,garden,undefined,onProgress,runtime);}
export async function sendTreeCRSMessage(message:string,history:ChatMessage[],garden:Garden,treeId:string,onProgress?:AssistantProgress,runtime?:ChatRuntimeState,corner?:import('../types').CornerIndex){return sendGroundedModule('crs',message,history,garden,treeId,onProgress,runtime,corner);}
export async function sendTreeCareMessage(message:string,history:ChatMessage[],garden:Garden,treeId:string,onProgress?:AssistantProgress,runtime?:ChatRuntimeState,corner?:import('../types').CornerIndex){return sendGroundedModule('care',message,history,garden,treeId,onProgress,runtime,corner);}
