/** Generated advice cannot supply a lime dose. Only the deterministic calculator may do so. */
export const LIME_DATA_NOTICE = 'Chưa có khuyến cáo lượng vôi được duyệt cho vườn này nên mình chưa thể đề xuất số kg. Bạn có thể ghi lượng đã bón trong Hồ sơ vườn → Sa cấu & vôi; phần quy đổi không phải liều khuyên bón. Thông tin tham khảo, nên hỏi cán bộ khuyến nông.';
const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase();
const mentionsLime = (text: string) => /\b(voi|caco3|dolomite|lime)\b/.test(plain(text)) || /\bCaO\b/.test(text);
export function asksForLimeDose(text: string): boolean {
  const s = plain(text);
  return mentionsLime(text) && /bao nhieu|lieu|luong|may kg|may ky|\btinh (?:giup|ho|minh|toi|voi)\b|kilogram/.test(s);
}
export function hasGeneratedLimeDose(text: string): boolean {
  // A trace Cd concentration is checked separately against the model result.
  const s = plain(text).replace(/(?:µg|μg|ug)\s*\/\s*kg\b/g, '');
  // Check the whole answer, including a dose split across paragraphs or written in words.
  return mentionsLime(text) && (
    /\b(?:kg|gam|gram|kilogam|kilogram|g|muong|thia)\b/.test(s)
    || /(?<!\p{L})(?:tấn|tạ|yến)(?!\p{L})/iu.test(text.normalize('NFC'))
    // Unaccented units can be ordinary words, such as “vôi chưa tan”.
    || /\d\s*(?:–|-|den)?\s*\d*\s*(?:(?:ky|tan|ta|yen|nam)\b|\/\s*(?:goc|cay|cong|ha|m2))/.test(s)
    || /\b(?:mot|hai|ba|bon|nam|sau|bay|tam|chin|muoi|nua|vai)\s+(?:ky|tan|ta|yen|nam)\b/.test(s)
  );
}
export function enforceLimeAdvice(text: string): string { return hasGeneratedLimeDose(text) ? LIME_DATA_NOTICE : text; }
