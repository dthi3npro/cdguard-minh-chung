import { CRSResult, CRSLevel, MeasurementMetadata, QualityFlag, SiteContext } from '../types';
import alertRules from '../alerts/alertRules.json';

export const CRS_RULE_VERSION = 'rule-2';

export const SITE_CONTEXT_LABELS: Record<SiteContext, string> = {
  A_NEAR_DITCH: 'Sát mương', B_MID_BED: 'Giữa liếp',
  C_LOW_SPOT: 'Vùng trũng', D_HIGH_MOUND: 'Đỉnh liếp',
};

const QUALITY_FLAGS: QualityFlag[] = ['BOUNDARY_PH_HIGH', 'BOUNDARY_PH_LOW', 'SUSPECT_DRY_OR_ZERO_EC', 'QUANTIZED_EC_59_118'];

/** Validate optional metadata at the database boundary; never invent old corners. */
export function normalizeMeasurementMetadata(value: MeasurementMetadata): MeasurementMetadata {
  return {
    ...(typeof value.isTestData==='boolean'?{isTestData:value.isTestData}:{}),
    ...(['volumetric','relative_probe'].includes(value.moistureMethod||'')?{moistureMethod:value.moistureMethod}:{}),
    ...(['probe_direct','water_1_5','cacl2_0_01M'].includes(value.phMethod||'')?{phMethod:value.phMethod}:{}),
    ...(['bulk_probe','saturated_paste_ECe','irrigation_water'].includes(value.ecMethod||'')?{ecMethod:value.ecMethod}:{}),
    ...(typeof value.standingWater==='boolean'?{standingWater:value.standingWater}:{}),
    ...(Number.isInteger(value.corner) && value.corner! >= 1 && value.corner! <= 4 ? { corner: value.corner } : {}),
    ...(Object.hasOwn(SITE_CONTEXT_LABELS, value.siteContext || '') ? { siteContext: value.siteContext } : {}),
    ...(Array.isArray(value.qualityFlags) ? { qualityFlags: [...new Set(value.qualityFlags.filter(flag => QUALITY_FLAGS.includes(flag)))] } : {}),
  };
}

/** App readings default to dS/m; raw sensor callers must explicitly pass µS/cm. */
export function evaluateReadingQuality(reading: {
  ph: number; ec: number; moisture: number; ecUnit?: 'dS/m' | 'µS/cm'; qualityFlags?: QualityFlag[];
}): { qualityFlags: QualityFlag[]; isSuspectReading: boolean } {
  const flags = new Set<QualityFlag>(normalizeMeasurementMetadata(reading).qualityFlags || []);
  if (reading.ph >= alertRules.quality.phHigh) flags.add('BOUNDARY_PH_HIGH');
  if (reading.ph <= alertRules.quality.phLow) flags.add('BOUNDARY_PH_LOW');
  if (reading.moisture < alertRules.quality.moistureLow || reading.ec <= alertRules.quality.ecZero) flags.add('SUSPECT_DRY_OR_ZERO_EC');
  const ecMicroSiemens = reading.ecUnit === 'µS/cm' ? reading.ec : reading.ec * 1000;
  if ([59, 118].includes(Math.round(ecMicroSiemens))) flags.add('QUANTIZED_EC_59_118');
  const qualityFlags = [...flags];
  return { qualityFlags, isSuspectReading: qualityFlags.some(flag => flag !== 'QUANTIZED_EC_59_118') };
}

export function readingQualityWarning(reading: { ph: number; ec: number; moisture: number; qualityFlags?: QualityFlag[] }): string {
  const flags = evaluateReadingQuality(reading).qualityFlags;
  const reason = flags.includes('BOUNDARY_PH_HIGH') || flags.includes('BOUNDARY_PH_LOW')
    ? `Số đo chạm biên bất thường (pH ${reading.ph.toFixed(1)}).`
    : 'Đất rất khô hoặc EC bằng 0: cần kiểm tra lại số đo.';
  return `${reason} Nghi ngờ kim đo dính bùn khô hoặc tiếp xúc kém. Hãy lau sạch 4 kim, làm ẩm nhẹ đất và bấm đo lại! Ghi chú nếu đã làm ẩm đất trước khi đo.`;
}

export function summarizeCurrentCRS(readings: Array<{ crs: number; crsVersion?: string }>) {
  const currentScores = readings.filter(reading => reading.crsVersion === CRS_RULE_VERSION);
  return {
    sampleCount: currentScores.length,
    average: currentScores.length
      ? Math.round(currentScores.reduce((sum, reading) => sum + reading.crs, 0) / currentScores.length)
      : null,
  };
}

/**
 * Calculates the prototype CRS screening index from soil condition parameters.
 * Scale: 0 to 100. This is an unvalidated heuristic, not a trained prediction,
 * probability, Cd concentration, proof of Cd presence, or crop uptake estimate.
 * 
 * Prototype rule formula (not calibrated against laboratory Cd results):
 * pH < 5.5: (5.5 - pH) * 25
 * EC > 2.5: (EC - 2.5) * 12, plus 10 when pH < 5.5
 * Moisture > 80: (moisture - 80) * 1.2
 * pH < 5.0 and EC > 3.0: plus 15
 * Temperature > 32 and moisture > 80: plus 5
 * Clamp to 0-100. EC is in dS/m (numerically equal to mS/cm).
 * 
 * Note: N, P, K DO NOT participate in CRS calculation to avoid collinearity with EC.
 * 
 * @param ph Soil pH (0 - 14)
 * @param ec Soil Electrical Conductivity in dS/m
 * @param moisture Soil moisture percentage (0 - 100%)
 * @param temperature Soil temperature in °C
 * @returns CRS score integer from 0 to 100
 */
export function calculateCRS(
  ph: number,
  ec: number,
  moisture: number,
  temperature: number
): number {
  return calculateCRSBreakdown(ph, ec, moisture, temperature).score;
}

export function calculateCRSBreakdown(ph: number, ec: number, moisture: number, temperature: number) {
  const phPoints = ph < 5.5 ? (5.5 - ph) * 25 : 0;
  const ecPoints = ec > 2.5 ? (ec - 2.5) * 12 + (ph < 5.5 ? 10 : 0) : 0;
  const moisturePoints = moisture > 80 ? (moisture - 80) * 1.2 : 0;
  const interactionPoints = (ph < 5.0 && ec > 3.0 ? 15 : 0)
    + (temperature > 32 && moisture > 80 ? 5 : 0);
  const rawScore = phPoints + ecPoints + moisturePoints + interactionPoints;
  return { phPoints, ecPoints, moisturePoints, interactionPoints,
    score: Math.min(100, Math.max(0, Math.round(rawScore))) };
}

/**
 * Helper to get detailed classification, colors, and root causes for a CRS score and reading.
 * Levels:
 * - Green: < 20; Yellow: 20-49; Orange: 50-79; Red: >= 80
 */
export function getCRSInfo(
  score: number,
  ph: number,
  ec: number,
  moisture: number,
  temperature: number
): CRSResult {
  let level: CRSLevel = 'safe';
  let levelText = 'Điều kiện trong dải CRS thấp';
  let color = '#176a4d';
  let bgLightColor = '#E8F5E9';
  let borderColor = '#A5D6A7';

  if (score >= 80) {
    level = 'high_risk';
    levelText = 'Điều kiện cần kiểm tra sớm';
    color = '#DC2626';
    bgLightColor = '#FEF2F2';
    borderColor = '#FCA5A5';
  } else if (score >= 50) {
    level = 'warning';
    levelText = 'Điều kiện cần rà soát';
    color = '#EA580C';
    bgLightColor = '#FFF7ED';
    borderColor = '#FDBA74';
  } else if (score >= 20) {
    level = 'caution';
    levelText = 'Điều kiện cần theo dõi';
    color = '#D97706';
    bgLightColor = '#FFFBEB';
    borderColor = '#FCD34D';
  } else {
    level = 'safe';
    levelText = 'Điều kiện trong dải CRS thấp';
    color = '#16A34A';
    bgLightColor = '#F0FDF4';
    borderColor = '#86EFAC';
  }

  const rootCauses: string[] = [];
  const drivers: string[] = [];

  if (ph < 5.5) {
    drivers.push(`pH ${ph.toFixed(1)}`);
    rootCauses.push(`pH ${ph.toFixed(1)} thấp theo ngưỡng sàng lọc nội bộ. Chỉ số này chưa cho biết đất có Cd hay mức Cd cây hấp thu.`);
  } else if (ph < 6.0) {
    drivers.push(`pH ${ph.toFixed(1)}`);
    rootCauses.push(`pH ${ph.toFixed(1)} nằm trong dải cần theo dõi của quy tắc nội bộ; ngưỡng phù hợp còn tùy cây và loại đất.`);
  }

  if (ec > 2.0) {
    drivers.push(`EC ${ec.toFixed(2)} dS/m`);
    rootCauses.push(`EC ${ec.toFixed(2)} dS/m cần được kiểm tra lại theo đúng phương pháp đo. EC không đặc hiệu cho Cd và không xác nhận đất nhiễm Cd.`);
  } else if (ec > 1.5) {
    drivers.push(`EC ${ec.toFixed(2)} dS/m`);
    rootCauses.push(`EC ${ec.toFixed(2)} dS/m nằm trong dải cần theo dõi của quy tắc nội bộ; cần phân biệt EC đất với EC nước tưới.`);
  }

  if (moisture > 75) {
    drivers.push(`Độ ẩm ${moisture.toFixed(0)}%`);
    rootCauses.push(`Độ ẩm đầu dò ${moisture.toFixed(0)}% cao theo ngưỡng nội bộ; cần đối chiếu loại đầu dò, vị trí và tình trạng nước thực tế.`);
  }

  if (temperature > 32) {
    drivers.push(`Nhiệt độ ${temperature.toFixed(1)}°C`);
    rootCauses.push(`Nhiệt độ đất ${temperature.toFixed(1)}°C là thông tin bối cảnh, không xác nhận Cd có mặt hay được cây hấp thu.`);
  }

  let mainCause = 'Các số đo nằm trong dải thấp của quy tắc CRS nội bộ; điều này không chứng minh đất hoặc nông sản an toàn về Cd.';
  if (drivers.length > 0) {
    mainCause = `Điểm cao chủ yếu do ${drivers.join(' và ')}.`;
  }

  return {
    score,
    level,
    levelText,
    color,
    bgLightColor,
    borderColor,
    mainCause,
    rootCauses,
    // Quality is separate from the scientific score; a low CRS cannot clear a suspect reading.
    ...(evaluateReadingQuality({ ph, ec, moisture }).isSuspectReading ? {
      level: level === 'safe' ? 'caution' as const : level, levelText: 'Cần kiểm tra lại số đo',
      color: '#7e22ce', bgLightColor: '#faf5ff', borderColor: '#d8b4fe',
      mainCause: readingQualityWarning({ ph, ec, moisture }),
      rootCauses: [readingQualityWarning({ ph, ec, moisture }), ...rootCauses],
    } : {}),
  };
}

