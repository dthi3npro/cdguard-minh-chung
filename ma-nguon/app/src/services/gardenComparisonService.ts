import type { Garden } from '../types';
import { buildSoilRuleAnalysis, type SoilRuleAnalysis } from './soilRuleAnalysis';
import { buildAgronomyAdvice } from './agronomyAdviceService';
import { formatSoilSource } from './soilInsightService';

const normalize = (text: string) => text.toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const bounded = (text: string, phrase: string) => (` ${text} `).includes(` ${phrase} `);

/** Resolve only gardens owned by the current app session. Never guess among 3+ gardens. */
export function comparisonReply(question: string, current: Garden, gardens: Garden[], selectedIds: string[] = [], analysisForGarden?: (garden: Garden) => SoilRuleAnalysis): string | null {
  const query = normalize(question);
  const mentions = gardens.filter(garden => {
    const name = normalize(garden.name);
    const tail = name.split(' ').slice(-2).join(' ');
    const uniqueTail = gardens.filter(item => normalize(item.name).endsWith(tail)).length === 1;
    return bounded(query, name) || uniqueTail && tail.length >= 5 && bounded(query, tail);
  });
  for (const match of query.matchAll(/\bvuon\s*(?:so\s*)?(\d+)\b/g)) {
    const garden = gardens[Number(match[1]) - 1];
    if (garden && !mentions.some(item => item.id === garden.id)) mentions.push(garden);
  }
  const allIntent = /tong ket|tong hop|bao cao|so sanh/.test(query) && /tat ca|toan bo|cac vuon/.test(query) && !/da chon/.test(query);
  const multipleIntent = /so sanh|doi chieu|giua.*vuon/.test(query)
    || /tong ket|tong hop|bao cao/.test(query) && (/\b(?:2|hai|nhieu)\s*vuon\b/.test(query) || mentions.length >= 2);
  if (!multipleIntent && !allIntent) return null;
  const selected = gardens.filter(garden => selectedIds.includes(garden.id));
  const targets = allIntent ? gardens : mentions.length >= 2 ? mentions : selected.length >= 2 ? selected
    : mentions.length === 1 && mentions[0].id !== current.id ? [current, ...mentions]
    : gardens.length === 2 ? gardens : [];
  if (!targets.length || !allIntent && targets.length < 2) return 'Bạn chọn ít nhất hai vườn ở mục **So sánh vườn**, hoặc ghi tên vườn trong câu hỏi.\nCác vườn hiện có:\n' + gardens.map((garden, index) => `${index + 1}. ${garden.name}`).join('\n');
  const analyses = targets.map(garden => ({ garden, soil: analysisForGarden?.(garden) || buildSoilRuleAnalysis(garden) }));
  const paragraphs = analyses.map(({ garden, soil }) => `**${garden.name} — ${garden.crop}:**\n`
    + (soil.current ? `pH ${soil.current.ph.toFixed(1)}; EC ${soil.current.ec.toFixed(2)} dS/m; ẩm ${soil.current.moisture.toFixed(0)}%; nhiệt ${soil.current.temperature.toFixed(1)}°C.\n${formatSoilSource(soil)}; gần nhất ${new Date(soil.latestMeasuredAt!).toLocaleString('vi-VN')}${soil.latestRecordId ? ` (${soil.latestRecordId})` : ''}.${soil.stale ? ' Dữ liệu quá 7 ngày.' : ''}` : soil.summary));
  let difference = '';
  if (analyses.length === 2) {
    const [first, second] = analyses;
    if (first.soil.current && second.soil.current) {
      difference = `\n\n**Chênh lệch số đo mới nhất (${first.garden.name} trừ ${second.garden.name}):**\npH ${(first.soil.current.ph - second.soil.current.ph).toFixed(2)}; EC ${(first.soil.current.ec - second.soil.current.ec).toFixed(2)} dS/m; ẩm ${(first.soil.current.moisture - second.soil.current.moisture).toFixed(1)} điểm %.`;
    }
  }
  const valid = analyses.filter(item => item.soil.hasData);
  const sameSource = new Set(valid.map(item => item.soil.dataKind)).size <= 1;
  const missing = analyses.filter(item => !item.soil.hasData || item.soil.stale).map(item => item.garden.name);
  const sources = [...new Map(targets.flatMap(garden => buildAgronomyAdvice(garden, 'EC nước tưới phương pháp đo').sources).map(source => [source.url, source])).values()];
  return `**Tổng kết ${targets.length} vườn:**\n\n${paragraphs.join('\n\n')}${difference}\n\n`
    + '**Cách đối chiếu:**\nSo cùng phương pháp đo, độ sâu, thời điểm và loại dữ liệu. Chênh lệch trên chỉ mô tả số đo, chưa xác định vườn nào tốt hơn hoặc an toàn về Cadmium.'
    + (!sameSource ? '\nCác vườn có loại nguồn dữ liệu khác nhau; chưa dùng để xếp hạng.' : '')
    + (missing.length ? `\nCần đo bổ sung/cập nhật tại: ${missing.join(', ')}.` : '')
    + `\n\n**Nguồn tiếng Việt:**\n${sources.map(source => `${source.title}: ${source.url}`).join('\n')}`;
}
