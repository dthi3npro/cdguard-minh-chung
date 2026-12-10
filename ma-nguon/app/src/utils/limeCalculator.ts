import type { SourcedParameter } from '../config/soilParams';
export interface LimeGeometry { innerRadiusM: number | null; outerRadiusM: number | null; depthCm: number | null }
export type LimeResult =
  | { status: 'missing_parameters'; massKg: null; missing: string[] }
  | { status: 'invalid'; massKg: null; message: string }
  | { status: 'ready'; volumeM3: number; soilMassKg: number; massKg: number; sources: string[] };
export function calculateLime(geometry: LimeGeometry, density: SourcedParameter<'kg/m3'>, ncv: SourcedParameter<'kg_lime/kg_soil'>): LimeResult {
  const missing: string[] = [];
  for (const [label, value] of [['bán kính trong', geometry.innerRadiusM], ['bán kính ngoài', geometry.outerRadiusM], ['độ sâu', geometry.depthCm]] as const) if (value === null) missing.push(label);
  if (missing.length) return { status: 'missing_parameters', massKg: null, missing };
  const { innerRadiusM: r1, outerRadiusM: r2, depthCm } = geometry as { innerRadiusM: number; outerRadiusM: number; depthCm: number };
  if (![r1, r2, depthCm].every(Number.isFinite) || r1 < 0 || r2 <= r1 || depthCm <= 0) return { status: 'invalid', massKg: null, message: 'Cần 0 ≤ r₁ < r₂ và độ sâu lớn hơn 0.' };
  if (density.unit !== 'kg/m3' || ncv.unit !== 'kg_lime/kg_soil') return { status: 'invalid', massKg: null, message: 'Đơn vị của ρ hoặc NCV chưa đúng với công thức.' };
  if (density.value === null || !density.source?.trim()) missing.push('ρ có nguồn');
  if (ncv.value === null || !ncv.source?.trim()) missing.push('NCV có nguồn');
  if (missing.length) return { status: 'missing_parameters', massKg: null, missing };
  if (![density.value, ncv.value].every(value => Number.isFinite(value) && value! > 0)) return { status: 'invalid', massKg: null, message: 'ρ và NCV cần là số dương hữu hạn có nguồn.' };
  const volumeM3 = Math.PI * (r2 ** 2 - r1 ** 2) * (depthCm / 100);
  const soilMassKg = volumeM3 * density.value!;
  const massKg = soilMassKg * ncv.value!;
  if (![volumeM3, soilMassKg, massKg].every(value => Number.isFinite(value) && value > 0)) return { status: 'invalid', massKg: null, message: 'Kết quả vượt phạm vi tính toán hợp lệ.' };
  return { status: 'ready', volumeM3, soilMassKg, massKg, sources: [density.source!, ncv.source!] };
}
