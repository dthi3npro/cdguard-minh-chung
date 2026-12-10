import type { DetailedMeasurement } from './roomStorageService';
import { FERTILIZER_REMINDERS } from '../config/fertilizerParams';

export interface CareWarning { rule: 'R01' | 'R02' | 'R03' | 'R04' | 'R05'; severity: 'warning' | 'note'; title: string; message: string; source: string }
export const CARE_RULE_SOURCES = {
  R01: 'https://kau.in/sites/default/files/documents/pop2016.pdf',
  R02: 'https://pubmed.ncbi.nlm.nih.gov/14535337/',
  R03: 'https://www.fao.org/4/y5053e/y5053e0d.htm',
  R04: 'https://www.frontiersin.org/journals/environmental-science/articles/10.3389/fenvs.2022.954521/full',
  R05: 'https://aiche.onlinelibrary.wiley.com/doi/10.1002/ep.12631',
} as const;
export const normalizeCareText = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/\s+/g, ' ').trim();
/** Screening prompts from text, not a verified account of dose, timing or soil Cd. */
export function checkCareRules(text: string, soil?: Pick<DetailedMeasurement, 'ph' | 'ec' | 'moisture' | 'qualityFlags'>): CareWarning[] {
  const s = normalizeCareText(text);
  const result: CareWarning[] = [];
  const add = (rule: CareWarning['rule'], severity: CareWarning['severity'], title: string, message: string) => result.push({ rule, severity, title, message, source: CARE_RULE_SOURCES[rule] });
  const lime = /\b(voi|caco3|dolomite)\b/.test(s) || /\bCaO\b/.test(text);
  const nitrogen = /\b(dam|ure|urea|sa|npk|dap)\b/.test(s);
  const separated = /khong\s+(?:tron|bon|dung).{0,45}(?:cung|dong thoi)|(?:cach nhau|tach rieng|cach\s+\d+\s+ngay)/.test(s);
  if (lime && nitrogen) add('R01', separated ? 'note' : 'warning', 'Vôi và phân đạm', separated
    ? 'Nội dung có nhắc tách vôi khỏi phân đạm. Đối chiếu lại lịch và cách bón thực tế; không trộn hoặc bón đồng thời.'
    : 'Không bón vôi đồng thời với phân đạm vì gây thất thoát đạm và giảm hiệu quả nâng pH. Nếu đây là hai lần bón khác nhau, hãy ghi rõ ngày và cách bón để đối chiếu.');
  const acid = soil && Number.isFinite(soil.ph) && soil.ph < 5.5;
  const kclRule = FERTILIZER_REMINDERS.find(rule => rule.id === 'acidic-soil-kcl');
  if (kclRule?.enabled && kclRule.text.trim() && kclRule.source?.trim() && kclRule.phBelow.source?.trim()
    && kclRule.phBelow.value !== null && Number.isFinite(kclRule.phBelow.value)
    && soil && Number.isFinite(soil.ph) && soil.ph < kclRule.phBelow.value
    && /\b(kcl|kali do|clorua|chloride)\b/.test(s)) result.push({ rule: 'R02', severity: 'note', title: 'Nhật ký phân bón', message: kclRule.text, source: kclRule.source });
  if (/\b(dap|super lan|supe lan|lan|phosphate|photphat)\b/.test(s)) add('R03', acid && /lieu cao|nhieu|tang lieu|bon dam/.test(s) ? 'warning' : 'note', 'Nguồn lân và liều bón',
    'Kiểm tra công bố hoặc phiếu thử Cd của nguồn lân/DAP; tính lượng bón theo nhu cầu cây và đất. Không tăng liều để xử lý Cd. Lân/DAP không đồng nghĩa với phân chứa clo; không áp dụng cơ chế CdCl+ chỉ vì có lân. Khi đất chua và định bón liều cao, nên trao đổi với cán bộ kỹ thuật trước.');
  if (/huu co|phan chuong|compost/.test(s)) add('R04', /chua hoai|phan tuoi/.test(s) ? 'warning' : 'note', 'Chất lượng hữu cơ',
    'Ưu tiên hữu cơ đã hoai mục, rõ nguồn và phù hợp đất/cây. Hữu cơ có thể hỗ trợ cấu trúc đất; không mặc định mọi sản phẩm đều giữ Cd hoặc làm nông sản an toàn. Đối chiếu thêm chất lượng nguồn phân và tình trạng thoát nước.');
  if (/\b(humic|fulvic|fulvat|fulvate)\b/.test(s)) add('R05', 'note', 'Humic/Fulvic cần theo dõi hai chiều',
    'Hiệu quả phụ thuộc nguồn sản phẩm, liều, pH và thời gian. Có nghiên cứu ghi nhận giữ Cd, nhưng phức hòa tan hoặc hiệu ứng thay đổi theo thời gian cũng có thể làm tăng tính linh động. Không coi Humic/Fulvic thương phẩm là biện pháp khóa Cd đã được xác nhận cho vườn này.');
  return result;
}
export interface CareEntryParts { problem: string; treatment: string; outcome: string }
export function parseCareEntry(text: string): CareEntryParts {
  const labels = /(?:^|[\n.;]|\s)(vấn đề|triệu chứng|biểu hiện|vấn đề là|biện pháp|đã làm|xử lý|kết quả|quan sát sau)(?:\s+là)?\s*[:：-]?\s*/giu;
  const matches = [...text.matchAll(labels)];
  const parts: CareEntryParts = { problem: '', treatment: '', outcome: '' };
  matches.forEach((match, index) => {
    const label = normalizeCareText(match[1]);
    const key = /ket qua|quan sat sau/.test(label) ? 'outcome' : /bien phap|da lam|xu ly/.test(label) ? 'treatment' : 'problem';
    const start = match.index! + match[0].length;
    parts[key] = [parts[key], text.slice(start, matches[index + 1]?.index ?? text.length).trim()].filter(Boolean).join('\n');
  });
  if (!matches.length) parts.problem = text.trim();
  return parts;
}
