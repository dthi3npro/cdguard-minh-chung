/** Descriptive unit conversions only. Not a dose recommendation or CRS input. */
export interface LimingRingInput {
  amountPerTreeKg?: number | null;
  ringInnerM?: number | null;
  ringOuterM?: number | null;
  mixDepthM?: number | null;
  bulkDensityTPerM3?: number | null;
}
export const LIMING_RING_PRESETS = [
  { label: '0,5–1 m', innerM: 0.5, outerM: 1 },
  { label: '0,7–1 m', innerM: 0.7, outerM: 1 },
  { label: '0,5–1,5 m', innerM: 0.5, outerM: 1.5 },
  { label: '0,5–2 m', innerM: 0.5, outerM: 2 },
] as const;

type Quantity = 'areaM2' | 'kgPerM2' | 'kgPerM3' | 'gramsPerCm2' | 'gramsPerCm3' | 'gramsPerKgSoil' | 'gramsPer20gSoil';
export function calculateLimingRing(input: LimingRingInput): Record<Quantity, number | null> & {reasons: Partial<Record<Quantity, string>>} {
  const {amountPerTreeKg:m, ringInnerM:r1, ringOuterM:r2, mixDepthM:h, bulkDensityTPerM3:rho} = input;
  const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
  const reasons: Partial<Record<Quantity, string>> = {};
  const ringValid = finite(r1) && r1 >= 0 && finite(r2) && r2 > r1;
  const area = ringValid ? Math.PI * (r2 * r2 - r1 * r1) : NaN;
  const areaM2 = Number.isFinite(area) && area > 0 ? area : null;
  if (areaM2 === null) reasons.areaM2 = 'Cần r1 ≥ 0 và r2 > r1, tính từ gốc (m).';
  const density = areaM2 !== null && finite(m) && m > 0 ? m / areaM2 : NaN;
  const kgPerM2 = Number.isFinite(density) && density > 0 ? density : null;
  if (kgPerM2 === null) reasons.kgPerM2 = reasons.areaM2 || 'Cần lượng vôi mỗi gốc > 0 kg.';
  const volumeDensity = kgPerM2 !== null && finite(h) && h > 0 ? kgPerM2 / h : NaN;
  const kgPerM3 = Number.isFinite(volumeDensity) && volumeDensity > 0 ? volumeDensity : null;
  if (kgPerM3 === null) reasons.kgPerM3 = reasons.kgPerM2 || 'Cần độ sâu trộn h > 0 m.';
  const gramsPerCm2 = kgPerM2 === null ? null : kgPerM2 * 0.1;
  if (gramsPerCm2 === null) reasons.gramsPerCm2 = reasons.kgPerM2;
  const gramsPerCm3 = kgPerM3 === null ? null : kgPerM3 * 0.001;
  if (gramsPerCm3 === null) reasons.gramsPerCm3 = reasons.kgPerM3;
  // rho t/m³ × 1000 kg/t; lime kg × 1000 g/kg: the factors cancel.
  const massDensity = kgPerM3 !== null && finite(rho) && rho > 0 ? kgPerM3 / rho : NaN;
  const gramsPerKgSoil = Number.isFinite(massDensity) && massDensity > 0 ? massDensity : null;
  if (gramsPerKgSoil === null) reasons.gramsPerKgSoil = reasons.kgPerM3 || 'Cần khối lượng riêng đất ρ > 0 t/m³.';
  const gramsPer20gSoil = gramsPerKgSoil === null ? null : gramsPerKgSoil * 0.02;
  if (gramsPer20gSoil === null) reasons.gramsPer20gSoil = reasons.gramsPerKgSoil;
  return {areaM2, kgPerM2, kgPerM3, gramsPerCm2, gramsPerCm3, gramsPerKgSoil, gramsPer20gSoil, reasons};
}
