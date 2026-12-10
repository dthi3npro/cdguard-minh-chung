import type { Garden } from '../types';
import type { SoilRuleAnalysis } from './soilRuleAnalysis';
import { buildAgronomyAdvice, formatAgronomyAdvice } from './agronomyAdviceService';
import { askHostedAI } from './geminiService';
import { enforceLimeAdvice } from './limeAdviceGuard';

export interface AnalysisReport {
  text: string;
  mode: 'online' | 'local';
}

export const ANALYSIS_STAGES = [
  'Đang chọn mẫu hợp lệ…',
  'Đang tổng hợp pH, EC, độ ẩm và nhiệt độ…',
  'Đang đối chiếu tài liệu tiếng Việt…',
  'Đang hoàn thiện báo cáo…',
];

/** A grounded local report is always available; the hosted model may expand it. */
export async function createAnalysisReport(
  garden: Garden,
  soil: SoilRuleAnalysis,
  question = 'Phân tích pH, EC, độ ẩm, nhiệt độ và CRS của phạm vi đã chọn. Nêu căn cứ, giới hạn dữ liệu và việc nên kiểm tra tiếp.',
): Promise<AnalysisReport> {
  const advice = buildAgronomyAdvice(garden, question, soil);
  const local: AnalysisReport = { text: enforceLimeAdvice(formatAgronomyAdvice(advice, true)), mode: 'local' };
  if (!soil.hasData) return local;

  try {
    const response = await askHostedAI(question, [], garden, advice.soil, 'analysis');
    if (!response) return local;
    const allowedUrls = new Set(advice.sources.map(source => source.url));
    const mentionedUrls = response.match(/https?:\/\/[^\s)\]>]+/g) || [];
    if (mentionedUrls.some(url => !allowedUrls.has(url.replace(/[.,;!?]+$/, '')))) return local;
    const sources = advice.sources.slice(0, 3).map(source => `• ${source.title}: ${source.url}`);
    return {
      text: `${response}${sources.length ? `\n\nNguồn đối chiếu tiếng Việt:\n${sources.join('\n')}` : ''}`,
      mode: 'online',
    };
  } catch {
    return local;
  }
}
