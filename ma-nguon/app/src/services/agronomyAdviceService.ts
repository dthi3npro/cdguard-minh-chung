import { AGRONOMY_KNOWLEDGE, type AgronomyKnowledgeRecord } from '../data/agronomyKnowledge';
import retrievalModel from '../data/agronomyRetrievalModel.json';
import { detectCrop, LEAF_CROPS, type CropId } from '../data/leafDiseaseCatalog';
import type { Garden } from '../types';
import { buildSoilRuleAnalysis, type SoilRuleAnalysis } from './soilRuleAnalysis';
import { formatSoilInsight, formatSoilSource } from './soilInsightService';
import {chatSafetyGate} from './chatSafetyGate';

const terms = new Map(retrievalModel.terms.map((term, index) => [term, index]));
const records = new Map(AGRONOMY_KNOWLEDGE.map(record => [record.id, record]));
function tokens(text: string): string[] {
  return text.toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[a-z0-9]+/g) || [];
}

export function retrieveAgronomyKnowledge(query: string, crop?: CropId, limit = 3): { record: AgronomyKnowledgeRecord; score: number }[] {
  const words = tokens(query.slice(0, 6000));
  const counts = new Map<number, number>();
  const grams = [...words, ...words.slice(0, -1).map((word, index) => `${word} ${words[index + 1]}`)];
  for (const gram of grams) {
    const index = terms.get(gram);
    if (index !== undefined) counts.set(index, (counts.get(index) || 0) + 1);
  }
  const weights = new Map([...counts].map(([index, count]) => [index, (1 + Math.log(count)) * retrievalModel.idf[index]]));
  const norm = Math.sqrt([...weights.values()].reduce((sum, value) => sum + value * value, 0));
  if (!norm) return [];
  return retrievalModel.recordIds.map((id, index) => {
    const record = records.get(id);
    const score = retrievalModel.vectors[index].reduce((sum, [term, value]) => sum + (weights.get(term) || 0) * value / norm, 0);
    return { record, score };
  }).filter((item): item is { record: AgronomyKnowledgeRecord; score: number } => !!item.record
    && (item.record.crops.length === 0 || !!crop && item.record.crops.includes(crop)) && item.score >= .10)
    .sort((a, b) => b.score - a.score).slice(0, limit);
}

export interface AgronomyAdvice {
  crop?: CropId;
  cropName: string;
  soil: SoilRuleAnalysis;
  matches: { record: AgronomyKnowledgeRecord; score: number }[];
  missingData: string[];
  sources: { title: string; url: string }[];
}

export function buildAgronomyAdvice(garden: Garden, question = 'cải tạo đất EC độ ẩm phân bón', scopedSoil?: SoilRuleAnalysis): AgronomyAdvice {
  const gardenCrop = detectCrop(garden.crop);
  const crop = detectCrop(question) || gardenCrop;
  const sameCrop = !crop || crop === gardenCrop;
  const soil = sameCrop ? scopedSoil || buildSoilRuleAnalysis(garden) : {
    hasData: false, sampleCount: 0, drivers: [], trend: 'chưa đủ dữ liệu' as const,
    summary: 'Câu hỏi thuộc cây khác với vườn đang chọn; chưa dùng số đo vườn này để đề xuất cho cây đó.',
  };
  const cropName = LEAF_CROPS.find(item => item.id === crop)?.name || garden.crop || 'cây chưa xác định';
  // Numeric probes do not establish NPK, salinity tolerance or a disease diagnosis.
  const context = soil.current ? ` ${soil.current.ec > 2 ? 'EC tăng muối kiểm tra nước tưới' : ''} ${soil.current.moisture > 80 && crop !== 'rice' ? 'nước đọng thoát nước' : ''}` : '';
  const normalizedQuestion = tokens(question).join(' ');
  const overviewQuestion = /vuon dang|tinh hinh vuon|vuon the nao|hom nay can|can kiem tra gi/.test(normalizedQuestion);
  const retrievalQuestion = overviewQuestion ? `${question} pH EC độ ẩm đất thoát nước cách kiểm tra` : question;
  const symptomTerms = new Set(['la', 'benh', 'dom', 'chay', 'vang', 'ray', 'nam', 'thoi', 'blast', 'tungro', 'greening', 'sigatoka']);
  const hasSymptoms = tokens(question).some(word => symptomTerms.has(word));
  const matches = (chatSafetyGate(question).state==='allow'?retrieveAgronomyKnowledge(retrievalQuestion + context, crop, 10):[])
    .filter(({ record }) => hasSymptoms || record.kind !== 'disease').slice(0, 3);
  const sources = [...new Map(matches.flatMap(item => item.record.sources).map(source => [source.url, source])).values()];
  const missingData = [...new Set([
    ...(!soil.hasData ? ['Số đo hợp lệ trong đúng phạm vi đang hỏi'] : []),
    ...(!crop ? ['Loại cây và giống cụ thể'] : []),
    ...(soil.stale ? ['Số đo mới: dữ liệu gần nhất đã quá 7 ngày'] : []),
    ...matches.flatMap(item => item.record.neededData),
  ])].slice(0, 6);
  return { crop, cropName, soil, matches, missingData, sources };
}

export function formatAgronomyAdvice(advice: AgronomyAdvice, detailed = false): string {
  const actions = [...new Set(advice.matches.flatMap(item => item.record.actions))].slice(0, 6);
  const sourceText = advice.sources.map(source => `${source.title}: ${source.url}`).join('\n');
  return `**Tình trạng hiện tại · ${advice.cropName}:**\n${detailed ? formatSoilInsight(advice.soil) : advice.soil.summary}\n\n`
    + (!detailed && advice.soil.hasData ? `Dữ liệu: ${formatSoilSource(advice.soil)}.\n\n` : '')
    + (advice.matches.length ? `**Căn cứ đối chiếu:**\n${advice.matches.map(item => `• ${item.record.title}: ${item.record.summary}`).join('\n')}\n\n` : 'Chưa có tài liệu đủ phù hợp với câu hỏi này.\n\n')
    + (actions.length ? `**Việc có thể kiểm tra/làm trước:**\n${actions.map(action => `• ${action}`).join('\n')}\n\n` : '')
    + `**Dữ liệu cần bổ sung:**\n${(advice.missingData.length ? advice.missingData : ['Giai đoạn cây và lịch chăm sóc để cá thể hóa hướng dẫn']).map(item => `• ${item}`).join('\n')}`
    + (sourceText ? `\n\n**Nguồn đối chiếu:**\n${sourceText}` : '')
    + '\n\n**Kiểm tra lại:** Ghi ngày thực hiện, chụp cùng vị trí và đo lại trong điều kiện tương tự. Khi triệu chứng lan nhanh, liên hệ cán bộ bảo vệ thực vật; thời điểm xử lý cụ thể cần theo loại cây và vấn đề thực tế.'
    + '\n\nHướng dẫn này chưa học hiệu quả xử lý từ dữ liệu vườn đối chứng; chưa chốt thuốc/liều phân từ ảnh hoặc EC.';
}
