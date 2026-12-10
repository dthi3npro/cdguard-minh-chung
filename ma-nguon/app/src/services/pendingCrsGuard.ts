import { calculateCdResearch, CD_MODEL, type CdResearchResult } from '../utils/cdResearchModel';

export const PENDING_CRS_NOTICE = 'CRS: chưa có kết quả mô hình hiện tại đủ dữ liệu để xác nhận nội dung này. Chọn lần đo có pH, nguồn và thời điểm trong Quản lý CRS; không tự sinh điểm, nồng độ Cd hoặc hiệu quả bón vôi. Thông tin tham khảo, nên hỏi cán bộ khuyến nông.';

function verifiedResult(result?: CdResearchResult | null): result is CdResearchResult {
  if (!result || result.version !== CD_MODEL.version || result.status !== 'research' || result.input.mode !== 'measured') return false;
  const expected = calculateCdResearch(result.input, result.calculatedAt);
  return expected.status === 'research' && result.phUsed === expected.phUsed
    && result.crsRaw === expected.crsRaw && result.cPred === expected.cPred
    && result.crsDisplay === expected.crsDisplay && result.cRef === expected.cRef && result.cdUnit === expected.cdUnit;
}

function matchesValue(token: string, expected: number): boolean {
  const decimal = token.replace(',', '.');
  const digits = decimal.split('.')[1]?.length ?? 0;
  return Number(decimal) === Number(expected.toFixed(Math.min(digits, 15)));
}

function matchesComputedClaims(text: string, result: CdResearchResult): boolean {
  const content = text.replaceAll(CD_MODEL.version, 'model-v').replaceAll(CD_MODEL.version.replace(/-\d{8}$/, ''), 'model-v').replace(/\bFAQ-\d+\b/gi, 'nguon');
  if (!/\b(?:crs|cd)\b/.test(content)) return true;
  // Check each quantity against its own value, including wrapped/reversed
  // claims. EC, moisture and temperature are not CRS claims.
  const values = { ph: result.phUsed!, crs: result.crsRaw!, cd: result.cPred! };
  for (const [label, value] of Object.entries(values)) {
    const claims = content.matchAll(new RegExp(`\\b${label}(?:_used|_raw)?\\b[^\\d;.!?]{0,60}?([-+]?\\d+(?:[.,]\\d+)?)`, 'g'));
    if ([...claims].some(match => !matchesValue(match[1], value))) return false;
  }
  const reversed = content.matchAll(/([-+]?\d+(?:[.,]\d+)?)\s*(?:la|=|:)\s*(?:diem\s+)?(crs|cd|ph)\b/g);
  if ([...reversed].some(match => !matchesValue(match[1], values[match[2] as keyof typeof values]))) return false;
  const positiveClaims = content.replace(/(?:khong|chua)[^.\n!]{0,60}an toan/g, '');
  return !/\ban toan\b|xac suat|nguy co (?:thap|cao)/.test(positiveClaims)
    // Cd is predicted in µg/kg (lab AAS scale). mg/kg, % or any unit on CRS is a wrong claim.
    && !/\bcd\b[^;]{0,120}mg\s*\/\s*kg/.test(content)
    && !/\bcrs\b[^\d;\n]{0,60}[-+]?\d+(?:[.,]\d+)?\s*(?:%|(?:mg|µg|μg|ug)\s*\/\s*kg)/.test(content)
    && !/\bcd\b[^\d;\n]{0,60}[-+]?\d+(?:[.,]\d+)?\s*%/.test(content);
}

/** Generative text may repeat a verified result, never supply its own scores. */
export function enforcePendingCrs(text: string, result?: CdResearchResult | null, gardenMean?: number | null, scope?:{name:string;corner:number|null}): string {
  if (!result && gardenMean != null && Number.isFinite(gardenMean)) {
    const aggregate = /\bCRS\b([^\d\n.!?]{0,60})(\d+(?:[.,]\d+)?)(\s*(?:\/\s*100)?)/i.exec(text);
    if (aggregate && /trung bình|của vườn|toàn vườn/i.test(aggregate[1]) && !/cây/i.test(aggregate[1]) && matchesValue(aggregate[2], gardenMean) && !/\bcd\b|cadimi|cadmium|(?:mg|µg|ug)\s*\/\s*kg|%|chỉ số\s+(?:thấp|vừa|cao|rất cao)|mức\s+(?:thấp|vừa|cao|rất cao)/i.test(text)) {
      const masked = text.replace(aggregate[0], 'chỉ số của vườn');
      if (enforcePendingCrs(masked, null) === masked) return text;
    }
  }
  const normalize = (value:string) => value.normalize('NFKC').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase().replace(/[\u2010-\u2015\u2212]/g, '-');
  let normalized = normalize(text);
  if(scope){
    // A verified name and corner identify the reading, not its numeric value.
    const name=normalize(scope.name).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    if(name)normalized=normalized.replace(new RegExp(`(?<![\\p{L}\\p{N}])${name}(?![\\p{L}\\p{N}])`,'gu'),'cay');
    if(scope.corner!==null)normalized=normalized.replace(new RegExp(`\\bgoc\\s+${scope.corner}(?![\\d.,])`,'g'),'goc');
  }
  const score = /\bcrs\b[^\n.!?]{0,100}(?:\d|an toan|nguy co (?:thap|cao)|muc xanh|mau xanh)/;
  const reverseScore = /(?:\d\s*\/\s*100|tinh diem|tinh duoc|diem so)[^\n.!?]{0,60}\bcrs\b/;
  if (verifiedResult(result)) return matchesComputedClaims(normalized, result) ? text : PENDING_CRS_NOTICE;
  const cdClaim = /\bcd\b[^\n.!?]{0,100}\d/;
  return score.test(normalized) || reverseScore.test(normalized) || cdClaim.test(normalized) ? PENDING_CRS_NOTICE : text;
}
