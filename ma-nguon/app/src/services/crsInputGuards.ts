import type { SolutionIcon, SolutionSource } from './solutionDecision';
import { VI_SOURCES } from '../data/vietnameseAgronomySources';

/**
 * Việc làm kèm để giảm nguy cơ Cd ngoài CRS (CRS chỉ tính từ pH và vôi đã bón).
 * Nguồn: báo cáo "Thêm giải pháp hạ CRS sầu riêng" (02/12/2026). Các việc này
 * không cộng hay trừ điểm CRS; phần tác dụng qua pH sẽ hiện ra ở lần đo sau.
 */
export const CRS_INPUT_GUARDS_VERSION = 'crs-input-guards-v1-20261202';
export type GuardId = 'no-kcl' | 'no-salty-water' | 'low-cd-inputs' | 'mulch' | 'spread';
export interface CrsInputGuard {
  id: GuardId; icon: SolutionIcon; title: string; doThis: string; why: string;
  evidence: 'Trung bình–cao' | 'Trung bình' | 'Cao về logic' | 'Thấp, suy từ cơ chế';
  sources: SolutionSource[];
}

const WEGGLER: SolutionSource = { title: 'Weggler-Beaton và cs. 2000 · Soil Research', url: 'https://publish.csiro.au/sr/SR99028', scope: 'Cl trong nước tưới làm Cd trong dung dịch đất và thân lá tăng tuyến tính (lúa mì, cải cầu vồng)' };
const CSIRO: SolutionSource = { title: 'CSIRO · Cadmium in potatoes: managing the risk', url: 'https://csiropedia.csiro.au/wp-content/uploads/2017/08/Cd-in-Potatoes-Managing-risk-brochure.pdf', scope: 'Nước tưới EC < 2 dS/m rủi ro thấp; > 3 dS/m thì hơn 50% củ vượt ngưỡng Cd; khuyên dùng kali sunfat thay KCl (khoai tây)' };
const VIETGAP: SolutionSource = { title: 'Sổ tay VietGAP sầu riêng (Đắk Lắk)', url: 'https://daklakafiqad.gov.vn/Uploads/Content/2025/T4/huong%20dan%20ky%20thuat%20canh%20tac%20sau%20rieng.pdf', scope: 'Hạn chế phân chứa clo; 0,5 kg K₂SO₄/cây khoảng 1 tháng trước thu hoạch' };
const SALT: SolutionSource = { title: VI_SOURCES.salinity.title, url: VI_SOURCES.salinity.url, scope: 'Ngưỡng nước tưới thận trọng < 0,5‰ cho cây ăn trái (app đang dùng)' };
const LETORT: SolutionSource = { title: 'Letort et al. 2025 · OCL 32:22 (tổng quan Cd ca cao)', url: 'https://www.ocl-journal.org/articles/ocl/full_html/2025/01/ocl250016/ocl250016.html', scope: 'Phân lân mang Cd vào đất; Cd lá giảm chưa chắc Cd hạt giảm (ca cao)' };
const TAN: SolutionSource = { title: 'Tan et al. 2022 · phân tích gộp 42 nghiên cứu (AGRIS)', url: 'https://agris.fao.org/search/en/records/65de4bfe4c5aef494fdb7c98', scope: 'Vật liệu chứa P 90–500 mg P/kg đất làm tăng Cd hữu dụng; chỉ cố định Cd tốt ở đất kiềm' };
const QD1899: SolutionSource = { title: 'QĐ 1899/QĐ-TTTV-TTBVTV (30/6/2025)', url: 'https://www.ppd.gov.vn/tin-moi-nhat-289/quy-trinh-canh-tac-sau-rieng-ben-vung-bao-dam-an-toan-thuc-pham.html', scope: 'Phân hữu cơ dùng cho sầu riêng có Cd ≤ 5 mg/kg' };
const DUNG: SolutionSource = { title: 'Dung et al. 2023 · Open Agriculture (bưởi Da Xanh, Hậu Giang)', url: 'https://www.degruyterbrill.com/document/doi/10.1515/opag-2022-0181/html', scope: 'Tủ rơm 5,5 t/ha/năm dày 2–2,5 cm hoặc phủ Arachis pintoi: pH 0–20 cm 4,97 → 5,52 / 5,74; không đo Cd' };

const GUARDS: Record<GuardId, CrsInputGuard> = {
  'no-kcl': { id: 'no-kcl', icon: 'potassium', title: 'Bón kali bằng K₂SO₄, không dùng KCl',
    doThis: 'Mua phân ghi "kali sunfat (K₂SO₄)". Không dùng kali clorua (KCl, "kali đỏ", "muối kali"), kể cả trong phân NPK pha sẵn có ghi KCl.',
    why: 'Clo kết hợp với Cd thành CdCl⁺, kéo Cd ra nước trong đất nên rễ hút nhiều hơn. Đổi sang K₂SO₄ không làm pH thay đổi nên điểm CRS không đổi; lợi ích là bớt clo quanh rễ.',
    evidence: 'Trung bình–cao', sources: [WEGGLER, CSIRO, VIETGAP] },
  'no-salty-water': { id: 'no-salty-water', icon: 'water', title: 'Không tưới nước lợ',
    doThis: 'Mùa khô (khoảng tháng 1–5) kiểm độ mặn nguồn nước trước khi tưới. Nước từ 0,5‰ (khoảng 780 µS/cm) trở lên thì không dùng, chuyển sang nước ngọt trữ sẵn.',
    why: 'Nước mặn mang clo, làm Cd trong đất dễ tan như KCl. Nước đủ ngọt cho sầu riêng thì rủi ro này thấp. CRS không đo được clo, nên việc này nằm ngoài điểm CRS.',
    evidence: 'Trung bình', sources: [SALT, CSIRO, WEGGLER] },
  'low-cd-inputs': { id: 'low-cd-inputs', icon: 'organic', title: 'Chọn phân lân, phân hữu cơ, rơm, tro ít Cd',
    doThis: 'Phân hữu cơ chọn loại công bố Cd ≤ 5 mg/kg. Phân lân chọn loại có ghi hàm lượng Cd trên bao bì và bón đúng liều, không dư. Không rải tro bếp, tro củi không rõ nguồn quanh gốc. Không bón đá lân, apatit để "khóa Cd".',
    why: 'CRS tính nguy cơ từ pH đất, không biết Cd trong vật tư; việc này chặn Cd mới đi vào vườn. Ở đất chua, vật liệu lân bón nhiều còn làm Cd linh động hơn.',
    evidence: 'Cao về logic', sources: [QD1899, LETORT, TAN] },
  mulch: { id: 'mulch', icon: 'mulch', title: 'Phủ gốc bằng rơm hoặc đậu phộng dại',
    doThis: 'Tủ rơm dày 2–2,5 cm trên vùng tán (khoảng 5,5 tấn/ha/năm), hoặc trồng đậu phộng dại (Arachis pintoi) phủ nền ở vườn non, lối đi còn nắng. Rơm lấy từ ruộng không nhiễm Cd.',
    why: 'Trên vườn bưởi ở Hậu Giang, sau 3 năm pH tầng mặt lên 5,52 (rơm) và 5,74 (đậu phộng dại), so với 4,97 khi không phủ; chất hữu cơ tăng khoảng 37%. pH lên thì CRS giảm.',
    evidence: 'Trung bình', sources: [DUNG] },
  spread: { id: 'spread', icon: 'choose', title: 'Chia nhỏ phân, rải đều vùng tán',
    doThis: 'Chia kali và đạm (urê, SA) thành nhiều lần, rải đều theo vùng tán, không dồn sát gốc.',
    why: 'Tránh tạo vùng đất chua và vùng giàu clo ngay chỗ rễ hút. Đây là nguyên tắc suy từ cơ chế, chưa có thí nghiệm riêng trên cây lâu năm.',
    evidence: 'Thấp, suy từ cơ chế', sources: [LETORT] },
};

const HEAVY_K = new Set(['nuoi_trai', 'truoc_thu_hoach']);
/** Sắp thứ tự theo bối cảnh cây: mùa mặn, giai đoạn bón kali nhiều, đất còn chua. */
export function crsInputGuards(ctx: { stage?: string | null; ph?: number | null; now?: number } = {}): CrsInputGuard[] {
  const month = new Date(ctx.now ?? Date.now()).getMonth() + 1;
  const order: GuardId[] = ['no-kcl', 'low-cd-inputs', 'mulch', 'no-salty-water', 'spread'];
  const front: GuardId[] = [];
  if (month >= 1 && month <= 5) front.push('no-salty-water');
  if (ctx.stage && HEAVY_K.has(ctx.stage)) front.push('no-kcl');
  if (ctx.ph != null && ctx.ph < 5.5) front.push('mulch');
  const ids = [...front, ...order.filter(id => !front.includes(id))];
  return ids.map(id => GUARDS[id]);
}
export function crsInputGuardText(g: CrsInputGuard) { return [g.title, g.doThis, g.why].join('\n'); }
