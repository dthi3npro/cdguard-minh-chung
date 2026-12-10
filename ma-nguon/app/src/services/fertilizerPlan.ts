import type { CareStage } from '../alerts/types';

/**
 * Liều NPK theo giai đoạn – Sổ tay hướng dẫn kỹ thuật canh tác sầu riêng theo VietGAP (Cục Trồng trọt, bản Đắk Lắk AFIQAD).
 * Cây kinh doanh 5–6 năm tuổi: ~900 g N, 700 g P₂O₅, 950 g K₂O/cây/năm, chia 5 đợt.
 * Kiến thiết cơ bản năm 1: 200–300 g N, 100–200 g P₂O₅, 100–200 g K₂O/cây/năm, chia 6–9 lần.
 * Quy đổi ra phân thương phẩm theo hàm lượng phổ biến (urê 46% N, SA 21% N, lân nung chảy ~15% P₂O₅, super lân 16% P₂O₅, K₂SO₄ 50% K₂O);
 * chọn loại phân theo pH là quy tắc của app dựa trên độ chua/kiềm của phân (UMass, NSW DPI). Nhà vườn đối chiếu hàm lượng trên bao.
 */
export interface NutrientDose { label: string; timing: string; n: number; p: number; k: number; k2so4Kg?: number }
const BEARING: Partial<Record<CareStage, NutrientDose>> = {
  sau_thu_hoach: { label: 'Đợt 1 · sau thu hoạch', timing: 'Bón cùng phân hữu cơ', n: 400, p: 200, k: 200 },
  ra_dot: { label: 'Đợt 2 · trước ra hoa', timing: '30–40 ngày trước khi ra hoa (đợt sau thu hoạch đã qua)', n: 100, p: 300, k: 200 },
  xiet_nuoc: { label: 'Đợt 2 · trước ra hoa', timing: '30–40 ngày trước khi ra hoa', n: 100, p: 300, k: 200 },
  ra_hoa: { label: 'Đợt 3 · sau ra hoa', timing: '2 tuần sau khi ra hoa', n: 200, p: 100, k: 100 },
  nuoi_trai: { label: 'Đợt 4 · nuôi trái', timing: '4 tuần sau đậu trái', n: 200, p: 100, k: 200 },
  truoc_thu_hoach: { label: 'Đợt 5 · trước thu hoạch', timing: 'Khoảng 1 tháng trước thu hoạch', n: 0, p: 0, k: 0, k2so4Kg: 0.5 },
};
export const FERTILIZER_SOURCE = 'Sổ tay VietGAP sầu riêng (Cục Trồng trọt) – lịch 5 đợt cho cây 5–6 năm tuổi';
const round10 = (g: number) => Math.round(g / 10) * 10;
const fmt = (g: number) => g >= 1000 ? `${(g / 1000).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} kg` : `${round10(g)} g`;

export type PhClass = 'acid' | 'ok' | 'high';
export const phClass = (ph: number): PhClass => ph < 5.5 ? 'acid' : ph > 6.5 ? 'high' : 'ok';
export interface ProductLine { nutrient: 'N' | 'P' | 'K' | 'ALL'; text: string }
export interface StageFertilizer { title: string; timing: string; lines: ProductLine[]; note: string }

export function stageFertilizer(stage: CareStage, ph: number, opts: { young?: boolean; halfNitrate?: boolean } = {}): StageFertilizer | null {
  const cls = phClass(ph);
  if (opts.young) {
    // 200–300 g N, 100–200 g P₂O₅, 100–200 g K₂O/năm, chia 6–9 lần → mỗi lần.
    const per = (lo: number, hi: number) => [lo / 9, hi / 6] as const;
    const [n1, n2] = per(200, 300), [p1, p2] = per(100, 200), [k1, k2] = per(100, 200);
    const nProd = cls === 'high' ? ['SA', 0.21] as const : ['urê', 0.46] as const;
    const pProd = cls === 'acid' ? ['lân nung chảy', 0.15] as const : ['super lân', 0.16] as const;
    return { title: 'Phân cho cây chưa cho trái (mỗi lần bón)', timing: 'Bón 6–9 lần/năm, mỗi lần cách nhau đều',
      lines: [
        { nutrient: 'N', text: `Đạm: ${fmt(n1 / nProd[1])}–${fmt(n2 / nProd[1])} ${nProd[0]}/cây (${round10(n1)}–${round10(n2)} g N).` },
        { nutrient: 'P', text: `Lân: ${fmt(p1 / pProd[1])}–${fmt(p2 / pProd[1])} ${pProd[0]}/cây.` },
        { nutrient: 'K', text: `Kali: ${fmt(k1 / 0.5)}–${fmt(k2 / 0.5)} K₂SO₄/cây.` },
      ], note: 'Năm 1: 200–300 g N, 100–200 g P₂O₅, 100–200 g K₂O/cây/năm; tăng dần mỗi năm tới năm 6.' };
  }
  const d = BEARING[stage];
  if (!d) return null;
  if (d.k2so4Kg) return { title: d.label, timing: d.timing, lines: [{ nutrient: 'K', text: `Kali: ${d.k2so4Kg.toLocaleString('vi-VN')} kg K₂SO₄/cây để tăng chất lượng trái.` }], note: 'Không bón thêm đạm đợt này.' };
  const lines: ProductLine[] = [];
  if (d.n) {
    if (cls === 'high') lines.push({ nutrient: 'N', text: `Đạm: ${fmt(d.n / 0.21)} SA/cây (${d.n} g N). Dạng amoni giúp đất chua nhẹ dần.` });
    else if (opts.halfNitrate) lines.push({ nutrient: 'N', text: `Đạm: ${fmt(d.n / 2 / 0.46)} urê + ${fmt(d.n / 2 / 0.155)} canxi nitrat/cây (${d.n} g N, một nửa từ nitrat vì pH cây này đang tụt).` });
    else lines.push({ nutrient: 'N', text: `Đạm: ${fmt(d.n / 0.46)} urê/cây (${d.n} g N), chia 2 lần trong đợt.${cls === 'acid' ? ' Không dùng SA.' : ''}` });
  }
  if (d.p) lines.push({ nutrient: 'P', text: cls === 'acid' ? `Lân: ${fmt(d.p / 0.15)} lân nung chảy/cây (${d.p} g P₂O₅).` : `Lân: ${fmt(d.p / 0.16)} super lân/cây (${d.p} g P₂O₅).` });
  if (d.k) lines.push({ nutrient: 'K', text: `Kali: ${fmt(d.k / 0.5)} K₂SO₄/cây (${d.k} g K₂O). Hạn chế KCl.` });
  return { title: d.label, timing: d.timing, lines, note: 'Liều cho cây 5–6 năm tuổi; rải đều dưới tán, không dồn quanh gốc. Kiểm tra hàm lượng in trên bao trước khi cân.' };
}
