export const FERTILIZER_TYPES = [
  { value: 'urea', label: 'Urê' }, { value: 'dap', label: 'DAP' },
  { value: 'superphosphate', label: 'Super lân' }, { value: 'fused_phosphate', label: 'Lân nung chảy' },
  { value: 'kcl', label: 'KCl' }, { value: 'k2so4', label: 'K2SO4' },
  { value: 'mixed_npk', label: 'NPK hỗn hợp' }, { value: 'organic', label: 'Phân hữu cơ' },
  { value: 'other', label: 'Khác' },
] as const;
export type FertilizerType = typeof FERTILIZER_TYPES[number]['value'];
export const FERTILIZER_UNITS = ['kg', 'g', 'l', 'ml'] as const;
export type FertilizerUnit = typeof FERTILIZER_UNITS[number];
// Reserved for reviewed advice. Empty text/source means the rule stays disabled.
export interface FertilizerReminder {
  id: string; enabled: boolean; fertilizerType: FertilizerType;
  phBelow: { value: number | null; source: string | null }; text: string; source: string | null;
}
export const FERTILIZER_REMINDERS: FertilizerReminder[] = [{
  id: 'acidic-soil-kcl', enabled: false, fertilizerType: 'kcl',
  phBelow: { value: null, source: null }, text: '', source: null,
}];
