import { ALERT_CONFIG, ALERT_SOURCES, ruleReady } from '../alerts/config';
import { SENSOR_PH_RANGE, CHART_PH_DOMAIN } from './phRanges';

export type VisualMetric = 'ph' | 'ec' | 'moisture' | 'temp' | 'n' | 'p' | 'k';
export const METRIC_VISUALS = {
  ph: { label: 'pH đất', unit: 'pH', color: '#0f766e' },
  ec: { label: 'Độ dẫn điện EC', unit: 'dS/m', color: '#7c3aed' },
  moisture: { label: 'Độ ẩm đất', unit: '%', color: '#0369a1' },
  temp: { label: 'Nhiệt độ đất', unit: '°C', color: '#c2410c' },
  n: { label: 'N · Đạm', unit: '', color: '#2563eb' },
  p: { label: 'P · Lân', unit: '', color: '#a21caf' },
  k: { label: 'K · Kali', unit: '', color: '#a16207' },
} as const;

export interface MetricReference {
  min: number;
  max: number;
  sources: { id: string; name: string; url: string | null }[];
}

const DURIAN_METRIC_REFERENCES: Record<'moisture' | 'temp' | 'ec' | 'n' | 'p' | 'k', MetricReference> = {
  moisture: {
    min: 45,
    max: 85,
    sources: [
      { id: 'SRC-01', name: 'Cục Trồng trọt & BVTV · QĐ 1899/QĐ-TTTV-TTBVTV (2025) — Quy trình canh tác sầu riêng bền vững, mục 4.2.8', url: 'https://ppd.gov.vn/FileUpload/Documents/BVTV/30.6.2025%20Quy%20tri%CC%80nh%20Canh%20ta%CC%81c%20sa%CC%82%CC%80u%20rie%CC%82ng%20an%20toa%CC%80n_FINAL.pdf' },
      { id: 'SRC-05', name: 'Le Ly Vu Vi và cs. (ĐH Cần Thơ, 2025) · Research on Crops 26(2):298–305 — Tưới nhỏ giọt và giữ ẩm vùng rễ sầu riêng ĐBSCL', url: 'https://doi.org/10.31830/2348-7542.2025.ROC-1211' },
      { id: 'SRC-11', name: 'Trung tâm Khuyến nông Quốc gia & KN Lâm Đồng (2025) — Khắc phục ngập úng và phòng thối rễ sầu riêng', url: 'https://khuyennongvn.gov.vn/khoa-hoc-cong-nghe/khcn-trong-nuoc/huong-dan-khac-phuc-nhanh-sau-ngap-ung-cho-vuon-sau-rieng-31681.html' },
    ],
  },
  temp: {
    min: 22,
    max: 32,
    sources: [
      { id: 'S1', name: 'Cục Trồng trọt, GIZ & SOFRI (2023) · Sổ tay hướng dẫn canh tác sầu riêng VietGAP — Yêu cầu sinh thái và quản lý nhiệt – ẩm vùng rễ', url: 'https://wasi.org.vn/wp-content/uploads/2025/11/7.-So-tay-ToF_cay-sau-rieng_VietGAP.pdf' },
      { id: 'SRC-05', name: 'Le Ly Vu Vi và cs. (ĐH Cần Thơ, 2025) · Research on Crops 26(2):298–305 — Che phủ hữu cơ điều hòa nhiệt và ẩm đất sầu riêng', url: 'https://doi.org/10.31830/2348-7542.2025.ROC-1211' },
    ],
  },
  ec: {
    min: 0.2,
    max: 1.5,
    sources: [
      { id: 'SRC-10', name: 'Viện Cây ăn quả miền Nam (SOFRI, QĐ 410/QĐ-VCĂQ) — Quản lý hạn mặn và phục hồi sầu riêng tại ĐBSCL', url: 'https://sofri.org.vn/vi/quy-trinh-5-buoc-phuc-hoi-cay-sau-rieng-sau-han-man-tai-dong-bang-song-cuu-long.html' },
      { id: 'SRC-22', name: 'FAO — Saline soils and their management (quy đổi EC và phân biệt EC đất với EC nước tưới)', url: 'https://www.fao.org/4/x5871e/x5871e04.htm' },
      { id: 'SRC-15', name: 'Acosta và cs. (2011) & Hussain và cs. (2022) — Độ mặn (EC cao) và Cl⁻ làm tăng tính linh động Cd trong đất', url: 'https://doi.org/10.1016/j.chemosphere.2011.07.046' },
    ],
  },
  n: {
    min: 30,
    max: 120,
    sources: [
      { id: 'SRC-04', name: 'Le Van Dang và cs. (ĐH Cần Thơ, 2025) · Plants 14, 1185 — Kết hợp phân hữu cơ và phân bón lá cải thiện độ phì đất sầu riêng Ri6 ĐBSCL', url: 'https://doi.org/10.3390/plants14081185' },
      { id: 'SRC-07', name: 'Horticulturae 10(6):561 (2024) — Chuẩn cân đối dinh dưỡng DRIS cho sầu riêng tại ĐBSCL', url: 'https://doi.org/10.3390/horticulturae10060561' },
      { id: 'SRC-16', name: 'Baldi và cs. (2026) · Horticulturae 12(7):898 — Kiểm định đầu dò NPK 7-trong-1 tại chỗ so với phân tích phòng thí nghiệm', url: 'https://www.mdpi.com/2311-7524/12/7/898' },
    ],
  },
  p: {
    min: 10,
    max: 60,
    sources: [
      { id: 'SRC-03', name: 'Ngô Phương Ngọc, Lê Văn Dang và cs. (ĐH Cần Thơ, 2026) · Tạp chí KHNN Việt Nam 24(8):1031–1039 — Hữu cơ và vôi cải thiện pH và lân dễ tiêu trên đất phèn trồng sầu riêng Ri6', url: 'https://doi.org/10.31817/tckhnnvn.2026.24.8.01' },
      { id: 'SRC-06', name: 'Thai N. D. Huong và cs. (2025) · JAD 24(3):12–24 — Thực hành bón phân và tích lũy lân trong đất vườn sầu riêng ĐBSCL', url: 'https://doi.org/10.52997/jad.2.03.2025' },
      { id: 'SRC-18', name: 'NSW DPI & NC State Extension (2023) — Kiểm soát nguồn Cadimi (Cd) đầu vào từ phân lân', url: 'https://archive.dpi.nsw.gov.au/content/agriculture/horticulture/cadmium' },
      { id: 'SRC-16', name: 'Baldi và cs. (2026) · Horticulturae 12(7):898 — Lưu ý giới hạn đầu dò NPK 7-trong-1 tại chỗ', url: 'https://www.mdpi.com/2311-7524/12/7/898' },
    ],
  },
  k: {
    min: 60,
    max: 200,
    sources: [
      { id: 'SRC-04', name: 'Le Van Dang và cs. (ĐH Cần Thơ, 2025) · Plants 14, 1185 — Quản lý K/Ca và giảm rối loạn sinh lý trái sầu riêng Ri6', url: 'https://doi.org/10.3390/plants14081185' },
      { id: 'SRC-07', name: 'Horticulturae 10(6):561 (2024) — Chuẩn cân đối dinh dưỡng DRIS lá sầu riêng ĐBSCL', url: 'https://doi.org/10.3390/horticulturae10060561' },
      { id: 'SRC-15', name: 'Acosta và cs. (2011) & Hussain và cs. (2022) — Hạn chế KCl trên đất chua vì Cl⁻ làm tăng Cd linh động; ưu tiên K₂SO₄ (SOP) khi phù hợp', url: 'https://doi.org/10.1016/j.chemosphere.2011.07.046' },
      { id: 'SRC-16', name: 'Baldi và cs. (2026) · Horticulturae 12(7):898 — Lưu ý giới hạn đầu dò NPK 7-trong-1 tại chỗ', url: 'https://www.mdpi.com/2311-7524/12/7/898' },
    ],
  },
};

/** Reuse reviewed F2 thresholds; an absent source never creates a green band. */
export function phReference(crop: string): MetricReference | null {
  if (!/sầu\s*riêng|sau\s*rieng|durian/i.test(crop)) return null;
  const low = ALERT_CONFIG.rules.find(rule => rule.id === 'PH_CHUA');
  const high = ALERT_CONFIG.rules.find(rule => rule.id === 'PH_DU_VOI');
  if (!low || !high || !ruleReady(low) || !ruleReady(high)) return null;
  const min = low.params.below, max = high.params.above;
  if (min == null || max == null || min >= max) return null;
  return { min, max, sources: ALERT_SOURCES.filter(source => source.reviewed && source.url && [...low.sourceIds, ...high.sourceIds].includes(source.id)) };
}

export function metricReference(metric: VisualMetric, crop = 'sầu riêng'): MetricReference | null {
  if (!/sầu\s*riêng|sau\s*rieng|durian/i.test(crop)) return null;
  if (metric === 'ph') return phReference(crop);
  return DURIAN_METRIC_REFERENCES[metric] ?? null;
}

export interface MetricScale { min: number; max: number; kind: 'ph' | 'percent' | 'observed' }
export function validMetricValue(metric: VisualMetric, value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && (metric === 'ph' ? value >= SENSOR_PH_RANGE[0] && value <= SENSOR_PH_RANGE[1]
    : metric === 'moisture' ? value >= 0 && value <= 100 : metric === 'temp' ? value >= -50 && value <= 100 : value >= 0);
}
/** Observed ranges are display extents, never agronomic sufficient/deficient thresholds. */
export function metricScale(metric: VisualMetric, values: unknown[]): MetricScale | null {
  if (metric === 'ph') return { min: CHART_PH_DOMAIN[0], max: CHART_PH_DOMAIN[1], kind: 'ph' };
  if (metric === 'moisture') return { min: 0, max: 100, kind: 'percent' };
  const valid = values.filter(value => validMetricValue(metric, value)) as number[];
  if (!valid.length) return null;
  let min = valid[0], max = valid[0];
  valid.forEach(value => { min = Math.min(min, value); max = Math.max(max, value); });
  return { min, max, kind: 'observed' };
}

export function metricPosition(value: number, scale: MetricScale | null): number | null {
  return scale && scale.max > scale.min ? Math.max(0, Math.min(1, (value - scale.min) / (scale.max - scale.min))) : null;
}

export type MetricAssessmentKind = 'within' | 'above' | 'below' | 'quality' | 'missing' | 'unrated';
export function metricAssessment(metric: VisualMetric, value: number | null, reference: { min: number; max: number } | null = null, qualityWarning = false) {
  let kind: MetricAssessmentKind = 'unrated';
  if (qualityWarning) kind = 'quality';
  else if (value == null || !Number.isFinite(value)) kind = 'missing';
  else if (!validMetricValue(metric, value)) kind = 'quality';
  else if (reference && Number.isFinite(reference.min) && Number.isFinite(reference.max) && reference.min < reference.max) {
    kind = value < reference.min ? 'below' : value > reference.max ? 'above' : 'within';
  }
  const states = {
    within: { label: 'TRONG MỨC', color: '#047857', tint: '#ecfdf5', symbol: '✓' },
    above: { label: 'VƯỢT MỨC', color: '#b91c1c', tint: '#fef2f2', symbol: '↑' },
    below: { label: 'DƯỚI MỨC', color: '#b45309', tint: '#fffbeb', symbol: '↓' },
    quality: { label: 'KIỂM TRA MẪU', color: '#7e22ce', tint: '#faf5ff', symbol: '!' },
    missing: { label: 'CHƯA CÓ SỐ LIỆU', color: '#475569', tint: '#f8fafc', symbol: '—' },
    unrated: { label: 'CHƯA ĐỦ CĂN CỨ', color: '#475569', tint: '#f8fafc', symbol: 'i' },
  } as const;
  return { kind, ...states[kind] };
}
