import type { Garden } from '../types';
import type { CareStage } from '../alerts/types';
import type { DetailedMeasurement, TreeLocation } from './roomStorageService';
import type { FieldNote } from './fieldJournalService';
import { readingPhIndex } from './phIndex';
import { CD_MODEL, crsFromPH, MODEL_PH_DOMAIN } from '../utils/cdResearchModel';
import { limingDaysElapsed, normalizeLimingHistory } from './gardenLiming';
import { formatLimeMass, limeProductForBufferedSoil } from '../utils/limePrescription';
import { SOP_SOURCES } from './crossModalSop';
import { ALERT_CONFIG } from '../alerts/config';
import type { SoilLimeSheet } from './soilSheetStorage';
import { treeHistoryInsight, type TreeHistoryInsight } from './treeHistoryInsight';
import { treeSoilCare } from './treeSoilCare';

/**
 * Màn Giải pháp – chọn MỘT việc ưu tiên cho cây + góc đang chọn từ pH (máy CDGuard, máy khác hoặc nhập tay),
 * CRS, độ ẩm, giai đoạn cây, tình trạng nước đọng, lịch vôi đã ghi và việc đã xử lý.
 * Thứ tự: úng → EC cao → đợt vôi đang theo dõi → giai đoạn nhạy cảm → cải tạo đất chua → duy trì / pH cao.
 * Không chứa việc đo, vệ sinh đầu dò, hiệu chuẩn hay lấy mẫu. Không suy liều từ pH, CRS hay NPK đầu dò.
 */
export const SOLUTION_DECISION_VERSION = 'solution-decision-v2-20261202';
export type SolutionCase = 'drainage' | 'drainage-again' | 'salinity' | 'after-lime' | 'finish-lime' | 'protect-roots' | 'lime-plan' | 'lime-plan-pending' | 'maintain' | 'high-ph' | 'no-ph';
export type CareKind = 'drainage' | 'lime' | 'other';
export type SolutionIcon = 'stop-water' | 'drain' | 'root-air' | 'hold' | 'locate' | 'water' | 'note' | 'no-dig' | 'mulch' | 'clear' | 'lime' | 'material' | 'rake' | 'organic' | 'mark' | 'search' | 'choose' | 'nitrogen' | 'potassium' | 'phosphorus' | 'check' | 'protect' | 'grow' | 'test';
export interface SolutionStep { id?: string; what: string; where: string; how: string; doneWhen: string; icon?: SolutionIcon }
export interface SolutionSource { title: string; url: string; scope: string }
export interface PrioritySolution {
  version: string; case: SolutionCase; title: string; why: string; steps: SolutionStep[];
  summary?: string;
  limeChecklistKey?: string;
  pending: string | null; careKind: CareKind; next: string; sources: SolutionSource[];
  logged: { kind: CareKind; at: number; label: string } | null;
  /** Biểu tượng của việc ưu tiên. */
  icon?: SolutionIcon;
  fertilizerIcons?: SolutionIcon[];
  limePlan: { productKg: number; areaM2: number; product: string; innerM: number; outerM: number; depthCm: number } | null;
  crsText: string; corner: number | null;
  /** Phân bón đi kèm: chọn loại phân theo pH (không phải bước bắt buộc của việc ưu tiên). */
  fertilizer: string[];
  /** Nhận xét rút ra từ lịch sử đo của chính cây này. */
  personal: TreeHistoryInsight['lines'];
  /** Mục tiêu chính của Giải pháp: hạ CRS của cây/góc này. */
  crsGoal: CrsGoal | null;
  /** Mức CRS của góc và kế hoạch chung cho mức đó; deferred nêu lý do việc ưu tiên hôm nay khác kế hoạch. */
  crsBand: CrsBand;
}
export interface CrsGoal {
  current: number; ph: number; target: number; targetPh: number;
  nextStep: { crs: number; ph: number } | null;
  expected: { low: number; high: number; basis: string } | null;
  trend: { from: number; to: number; rising: boolean } | null;
  status: 'reduce' | 'keep' | 'outside';
}
/** Nghịch đảo nhánh chỉ pH của CRS v3: pH cần để CRS bằng mức đích. */
export function phForCrs(crs: number) { return CD_MODEL.p0 + CD_MODEL.scale * (crs / 100) ** (-1 / CD_MODEL.exponent); }
/** pH ứng với các mốc CRS 25/50/75 của mô hình (≈ 5,53 / 4,82 / 4,57). */
export const PH_AT_CRS = { 25: phForCrs(25), 50: phForCrs(50), 75: phForCrs(75) } as const;
export type CrsBandKey = 'thap' | 'vua' | 'cao' | 'rat-cao' | 'ngoai-mien' | 'chua-tinh';
export interface CrsBand { key: CrsBandKey; label: string; range: string; plan: string; deferred: string | null }
const fmt2 = (v: number) => v.toLocaleString('vi-VN', { maximumFractionDigits: 2 });
export function crsBandPlan(crs: number | null, ph: number | null, outside: boolean): CrsBand {
  const b = (key: CrsBandKey, label: string, range: string, plan: string): CrsBand => ({ key, label, range, plan, deferred: null });
  if (ph === null || crs === null && !outside) return b('chua-tinh', 'Chưa tính', '', 'Nhập pH của cây (máy CDGuard, máy khác hoặc nhập tay) để app chọn kế hoạch.');
  if (outside || crs === null) return ph > MODEL_PH_DOMAIN[1]
    ? b('ngoai-mien', 'Ngoài miền mô hình', `pH trên ${fmt2(MODEL_PH_DOMAIN[1])}`, 'pH đã cao hơn miền của mô hình: không bón vôi, ngừng vật tư làm kiềm.')
    : b('ngoai-mien', 'Ngoài miền mô hình', `pH dưới ${fmt2(MODEL_PH_DOMAIN[0])}`, 'Đất chua hơn miền của mô hình. Xem tình trạng thoát nước và phiếu đất trước khi chọn lượng vôi.');
  if (crs < 25) return b('thap', 'Thấp', 'dưới 25', 'Giữ mức thấp: không bón thêm vôi, giữ hữu cơ và phân ít làm chua.');
  if (crs < 50) return b('vua', 'Vừa', '25–50', `Mục tiêu theo mô hình: pH trên ${fmt2(PH_AT_CRS[25])} để về mức Thấp. Lượng vôi căn cứ phiếu đất.`);
  if (crs < 75) return b('cao', 'Cao', '50–75', `Mục tiêu theo mô hình: pH trên ${fmt2(PH_AT_CRS[50])} để về mức Vừa. Ưu tiên rà thoát nước và lịch vôi.`);
  return b('rat-cao', 'Rất cao', 'từ 75', `Mục tiêu theo mô hình: pH trên ${fmt2(PH_AT_CRS[75])} để về mức Cao. Ưu tiên rà thoát nước và nhu cầu vôi của đất.`);
}
const DEFERRED: Partial<Record<SolutionCase, string>> = {
  drainage: 'Gốc đang úng: thoát nước trước, việc nâng pH để sau.', 'drainage-again': 'Gốc vẫn úng: thoát nước trước, việc nâng pH để sau.',
  salinity: 'EC đang cao: xử lý nước và muối trước, tạm hoãn bón phân và vôi.',
  'after-lime': 'Vườn vừa bón vôi: đang chờ vôi phản ứng, chưa bón thêm.', 'protect-roots': 'Cây đang ra hoa hoặc nuôi trái: hoãn vôi tới sau thu hoạch.',
};
/** Mức tăng pH mỗi mùa đã đo ở các thí nghiệm ĐBSCL (vôi/hữu cơ trên vườn và đất phèn): 0,4–0,9. */
export const VERIFIED_PH_GAIN = { low: 0.4, high: 0.9, basis: 'mức pH tăng 0,4–0,9 đã đo ở các thí nghiệm vôi và hữu cơ tại ĐBSCL (bưởi Hậu Giang, đất phèn Vĩnh Long)' } as const;

export interface SolutionInput {
  garden: Garden; tree?: TreeLocation; reading?: DetailedMeasurement; history?: DetailedMeasurement[];
  notes?: FieldNote[]; stage?: CareStage; standingWater?: boolean; now?: number; soilSheet?: SoilLimeSheet | null;
}

const LIME_REVIEW_DAYS = Number(ALERT_CONFIG.rules.find(r => r.id === 'VOI_DANG_PHAN_UNG')!.params.days);
const DAY = 86_400_000;
const src = (id: string, scope: string): SolutionSource => { const s = SOP_SOURCES.find(x => x.id === id)!; return { title: s.title, url: s.url, scope }; };
const VIETGAP: SolutionSource = { title: 'Sổ tay VietGAP sầu riêng · Cục Trồng trọt', url: 'https://wasi.org.vn/wp-content/uploads/2025/11/7.-So-tay-ToF_cay-sau-rieng_VietGAP.pdf', scope: 'Mục 1.1 và 1.5 · pH đất, thoát nước, quản lý vôi' };
const QD1899: SolutionSource = { title: 'Quy trình canh tác sầu riêng kèm Quyết định 1899', url: 'https://www.ppd.gov.vn/tin-moi-nhat-289/quy-trinh-canh-tac-sau-rieng-ben-vung-bao-dam-an-toan-thuc-pham.html', scope: 'Vôi theo pH và giai đoạn canh tác' };
const HANDBOOK: SolutionSource = { ...VIETGAP, scope: 'Mục 1.5, trang 20–23. Mức tham khảo theo giai đoạn cây. Vôi cho cây kiến thiết 0,5–1 kg/cây đầu mùa mưa; cây kinh doanh 2–4 kg CaO/cây/năm. Hai mức này không dùng để tự chọn lượng cho cây đang xem.' };
const FERT_ACID = ['Rà lịch bón đạm và tránh bón dồn khi đất đang chua.',
  'Kali: dùng K₂SO₄, hạn chế KCl (sổ tay khuyên hạn chế phân chứa clo để giảm cháy múi).',
  'Lân: ưu tiên lân nung chảy hoặc lân từ quặng apatit thay cho MAP/DAP.',
  'Hữu cơ: chọn phân đã hoai hoặc sản phẩm có thông tin chất lượng. Rải đều dưới tán, không dồn quanh gốc.'];
const FERT_HIGH = ['Ngừng mọi vật tư kiềm: vôi, dolomite, tro bếp, canxi nitrat, kali nitrat.',
  'Đạm: bón urê theo lượng thường của giai đoạn; dạng amoni giúp đất chua nhẹ dần, không cần thêm chất hạ pH.',
  'Không tự bón lưu huỳnh hay phèn để hạ pH: đất phèn có thể chua quá mức và làm Cd hòa tan tăng.',
  'Kali: K₂SO₄, hạn chế KCl.'];
const FERT_KEEP = ['Đạm: không dùng toàn SA; xen urê và phân nitrat để pH không trôi xuống.',
  'Kali: K₂SO₄, hạn chế KCl. Lân: lân nung chảy hoặc lân apatit.',
  'Nếu dùng humic, theo hướng dẫn trên nhãn sản phẩm.',
  'Dùng hữu cơ hoai, rải đều dưới tán.'];
const KIND_LABEL: Record<CareKind, string> = { drainage: 'Khơi thông thoát nước', lime: 'Bón vôi', other: 'Điều chỉnh cách chăm đất' };
const SENSITIVE: CareStage[] = ['xiet_nuoc', 'ra_hoa', 'nuoi_trai', 'truoc_thu_hoach'];
const num = (x: number, d = 2) => x.toLocaleString('vi-VN', { maximumFractionDigits: d });
const date = (t: number) => new Date(t).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' });

function limeAftercare(where: string): SolutionStep {
  return { what: 'Cào nhẹ và tưới ẩm', where,
    how: 'Nếu loại vôi cần trộn, chỉ cào nhẹ lớp mặt và tránh rễ. Tưới nhẹ nếu đất khô, dừng trước khi nước đọng.',
    doneWhen: 'Vôi rải đều, mặt đất đủ ẩm, không đọng nước.' };
}

function chooseSolutionCore(input: SolutionInput): PrioritySolution {
  const { garden, tree, reading, notes = [], soilSheet } = input;
  const now = input.now ?? Date.now();
  const stage: CareStage = input.stage && input.stage !== 'unknown' ? input.stage : garden.careProfile?.stage ?? 'unknown';
  const corner = reading?.corner ?? null;
  const where = corner ? `Góc ${corner}` : 'Cả cây';
  const ph = reading && Number.isFinite(reading.ph) ? reading.ph : null;
  const analysis = reading ? readingPhIndex(garden, reading, now).analysis : undefined;
  const crs = analysis?.crsRaw ?? null;
  const crsText = crs === null ? 'CRS chưa tính' : analysis?.phExtrapolated || crs < 0 || crs > 100 ? 'CRS ngoài miền hiệu chỉnh, chọn việc theo pH' : `CRS ${Math.round(crs)}/100 · ${analysis!.band.label.toLowerCase()}`;
  const lime = normalizeLimingHistory(garden.limingHistory);
  const limeDays = limingDaysElapsed(lime, now);
  const limeAt = lime.status === 'applied' && lime.appliedOn ? Date.parse(`${lime.appliedOn}T00:00:00+07:00`) : null;
  const ring = lime.ringInnerM != null && lime.ringOuterM != null ? `vành ${num(lime.ringInnerM)}–${num(lime.ringOuterM)} m tính từ gốc` : 'vùng đã rải ghi trong hồ sơ vôi';
  // Việc đã ghi tại đúng cây + góc này.
  const readingsById = new Map((input.history ?? []).concat(reading ? [reading] : []).map(r => [r.id, r]));
  const treeKey = tree?.id ?? reading?.spotId;
  const actionNotes = notes.filter(n => n.gardenId === garden.id && n.treeId === treeKey && n.solutionAction && n.createdAt <= now
    && (corner === null || readingsById.get(n.solutionAction.readingId)?.corner === corner)).sort((a, b) => b.createdAt - a.createdAt);
  const loggedNote = actionNotes[0];
  const logged = loggedNote ? { kind: loggedNote.solutionAction!.kind, at: loggedNote.createdAt, label: `${KIND_LABEL[loggedNote.solutionAction!.kind]} · ${date(loggedNote.createdAt)}` } : null;
  const newResult = !!logged && !!reading && reading.timestamp > logged.at;
  const limeNote = actionNotes.find(n => n.solutionAction?.kind === 'lime');
  const loggedLimeRecent = !!limeNote && now - limeNote.createdAt <= LIME_REVIEW_DAYS * DAY;
  const limeRecent = (lime.status === 'applied' && limeDays !== null && limeDays <= LIME_REVIEW_DAYS) || loggedLimeRecent;
  const limeStart = loggedLimeRecent && (!limeAt || limeNote.createdAt > limeAt) ? limeNote.createdAt : limeAt;
  const sensorRecords = input.history ?? [];
  const records = reading && !sensorRecords.some(row => row.id === reading.id) ? [...sensorRecords, reading] : sensorRecords;
  const conditions = treeKey ? treeSoilCare(garden, treeKey, records, { stage, now }) : [];
  const moisture = conditions.find(item => item.metric === 'moisture');
  const wet = moisture?.status === 'very-high' ? moisture : null;
  const saline = conditions.find(item => item.metric === 'ec' && item.status === 'very-high');
  const waterObserved = input.standingWater === true || reading?.standingWater === true;

  const insight = treeKey ? treeHistoryInsight(garden, treeKey, records, notes, now) : null;
  const personal = insight?.lines ?? [];
  const youngAge = typeof tree?.treeAge === 'number' && tree.treeAge > 0 && tree.treeAge <= 3;
  const youngTree = youngAge && !['sau_thu_hoach', 'xiet_nuoc', 'ra_hoa', 'nuoi_trai', 'truoc_thu_hoach'].includes(stage);
  // Mục tiêu hạ CRS: dưới 25 (≈ pH 5,5), bước kế tiếp là ra khỏi mức hiện tại.
  let crsGoal: CrsGoal | null = null;
  if (ph !== null && crs !== null) {
    const outside = !!analysis?.phExtrapolated || crs > 100 || crs < 0;
    const cur = Math.max(0, Math.min(100, crs));
    const next = cur >= 75 ? 75 : cur >= 50 ? 50 : null;
    const resp = insight?.limeResponse;
    const gain = resp && resp.delta > 0 ? { low: Math.max(0.1, resp.delta * 0.8), high: resp.delta * 1.2, basis: `mức cây này đã lên sau đợt vôi trước (+${num(resp.delta)} pH)` } : VERIFIED_PH_GAIN;
    const exp = (dph: number) => { const v = crsFromPH(ph + dph); return v === null ? null : Math.max(0, Math.min(100, v)); };
    const lo = exp(gain.high), hi = exp(gain.low);
    const ses = insight?.sessions ?? [];
    const trend = ses.length >= 2 ? (() => { const a = crsFromPH(ses[0].ph), b = crsFromPH(ses[ses.length - 1].ph); return a === null || b === null ? null : { from: Math.min(100, a), to: Math.min(100, b), rising: b - a >= 5 }; })() : null;
    crsGoal = { current: cur, ph, target: 25, targetPh: phForCrs(25), nextStep: next ? { crs: next, ph: phForCrs(next) } : null,
      expected: cur >= 25 && lo !== null && hi !== null ? { low: lo, high: hi, basis: gain.basis } : null, trend,
      status: outside ? 'outside' : cur >= 25 ? 'reduce' : 'keep' };
  }
  const crsBand = crsBandPlan(crs, ph, !!analysis?.phExtrapolated || (crs !== null && (crs < 0 || crs > 100)));
  const base = { version: SOLUTION_DECISION_VERSION, logged, limePlan: null, crsText, corner, pending: null, fertilizer: [] as string[], personal, crsGoal, crsBand };
  const phText = ph === null ? '' : `pH ${num(ph)}`;
  const stageText = stage !== 'unknown' ? ALERT_CONFIG.stages[stage] : 'chưa ghi giai đoạn';

  const hold = {
    crsGoal: crsGoal ? { ...crsGoal, expected: null } : null,
  };
  if (waterObserved || wet) {
    const again = logged?.kind === 'drainage';
    const wetCorner = wet?.corner;
    return { ...base, ...hold, case: waterObserved && again ? 'drainage-again' : 'drainage', careKind: 'drainage',
      title: waterObserved && again ? 'Nước vẫn đọng sau khi đã khơi rãnh' : 'Ưu tiên thoát nước',
      why: `${waterObserved ? 'Gốc đang đọng nước.' : `Độ ẩm ${num(wet!.value!)}%, có nguy cơ úng rễ.`}${saline ? ` EC ${num(saline.value!)} dS/m cũng đang cao.` : ''} Hoãn bón phân và vôi.`,
      steps: [
        { what: 'Tạm ngưng tưới', where: wetCorner ? `Vùng rễ dưới tán, nhất là góc ${wetCorner}` : 'Vùng rễ dưới tán',
          how: wetCorner ? `Khóa van hoặc dời béc khỏi vùng ướt, bắt đầu phía góc ${wetCorner}.` : 'Khoá van hoặc dời béc tưới khỏi khu đang đọng.',
          doneWhen: 'Không còn nước tưới mới đổ vào khu này.' },
        { what: waterObserved && again ? 'Mở thêm lối thoát' : 'Dọn chỗ tắc ở rãnh hiện có', where: 'Rãnh và mương sát mô', how: waterObserved && again ? 'Tìm đoạn rãnh còn ứ, khơi sâu hoặc nối thêm lối dẫn nước ra mương; nếu không tự làm được, nhờ cán bộ kỹ thuật xem đường thoát.' : 'Vét lá, rác, bùn chặn dòng để nước chảy khỏi mô ra mương.', doneWhen: 'Nước chảy ra được, mặt mô không còn vũng.' },
        { what: 'Giữ thoáng cổ rễ', where: 'Sát thân cây', how: 'Cào bùn, lá mục và lớp phủ ra khỏi cổ rễ khoảng một gang tay.', doneWhen: 'Cổ rễ khô, nhìn thấy rõ.' },
        { what: 'Hoãn bón phân và vôi', where: 'Toàn vùng còn ướt dưới tán', how: 'Dời mọi đợt bón đã định ở khu này.', doneWhen: 'Nước đã rút và không đọng lại sau trận mưa hoặc lần tưới kế tiếp.' },
      ],
      next: 'Ghi việc đã làm khi nước rút. Tiếp tục hoãn bón nếu độ ẩm hoặc EC vẫn ở mức cảnh báo.',
      sources: [src('S7', 'Khơi thoát nước, xử lý vườn sầu riêng sau ngập'), VIETGAP] };
  }
  if (saline) {
    return { ...base, ...hold, case: 'salinity', careKind: 'other', title: 'Xử lý EC cao trước khi bón',
      why: `EC đất ${num(saline.value!)} dS/m${saline.corner ? ` · chú ý góc ${saline.corner}` : ''}. Kiểm tra nguồn nước tưới và lần bón gần nhất.`,
      steps: [
        { what: 'Hoãn bón NPK, KCl và vôi', where: 'Lịch bón cho cây', how: 'Tạm dời đợt bón đang định làm ở vùng rễ.', doneWhen: 'Đợt bón đã được hoãn.' },
        { what: 'Rà nguồn nước tưới', where: 'Nguồn nước cấp cho cây', how: saline.action, doneWhen: 'Đã biết nguồn nước nào có thể dùng.' },
        { what: 'Xem lại lần bón gần nhất', where: 'Nhật ký chăm sóc', how: 'Đối chiếu vật tư đã bón với thời điểm EC tăng; tránh thêm phân khi EC còn cao.', doneWhen: 'Đã ghi nguồn muối hoặc phân nghi ngờ.' },
      ],
      next: 'Xử lý nguồn làm EC tăng trước. Chỉ xem lại kế hoạch bón khi EC về dải phù hợp.',
      sources: [src('S8', 'Quản lý nước tưới và phục hồi sau khi xác nhận hạn mặn tại ĐBSCL'), VIETGAP] };
  }
  if (ph === null) return { ...base, case: 'no-ph', careKind: 'other', title: 'Chưa có pH cho cây này', steps: [], sources: [],
    why: 'Giải pháp cần pH của cây và góc đang chọn (từ máy CDGuard, máy đo khác hoặc nhập tay).', next: 'Nhập pH ở màn Đo, rồi quay lại đây.' };

  const acid = ph < PH_AT_CRS[25]; // CRS ≥ 25 (hoặc chua hơn miền mô hình) thì cần nâng pH
  const afterNote = logged && newResult ? ` Đã làm: ${logged.label}; lần số liệu mới sau đó cho ${phText}.` : logged ? ` Đã làm: ${logged.label}.` : '';
  const appliedStep = limeNote?.careAction;
  if (loggedLimeRecent && limeStart === limeNote.createdAt && appliedStep?.source === 'solution-step'
      && appliedStep.id.startsWith(`lime-plan:${corner ?? 0}:`) && appliedStep.id.endsWith(':1')) {
    const limeChecklistKey = appliedStep.id.slice(0, -2);
    const finished = notes.some(n => n.gardenId === garden.id && n.treeId === treeKey && n.createdAt >= limeNote.createdAt
      && n.createdAt <= now && n.careAction?.source === 'solution-step' && n.careAction.id === `${limeChecklistKey}:2`);
    if (!finished) return { ...base, ...hold, case: 'finish-lime', careKind: 'other', limeChecklistKey,
      title: `Hoàn tất đợt vôi · ${where}`, summary: 'Đã ghi rải vôi. Làm nốt bước chăm đất bên dưới.',
      why: 'Đợt vôi đã được ghi vào nhật ký. Hoàn tất khâu chăm đất ngay sau khi rải.',
      steps: [
        { what: 'Dọn vùng sẽ rải vôi', where: 'Vùng đã rải dưới tán', how: 'Giữ cổ rễ và rãnh thoát nước thông thoáng.', doneWhen: 'Cổ rễ thoáng, rãnh không tắc.' },
        { what: limeNote.text.replace(/^Đã làm:\s*/, ''), where: 'Vùng đã rải dưới tán', how: 'Đã ghi đợt rải. Hoàn tất bước chăm đất bên dưới.', doneWhen: 'Đã ghi vào nhật ký.' },
        limeAftercare('Vùng đã rải dưới tán'),
      ],
      next: 'Việc hữu cơ và lịch kiểm tra nằm trong Hôm nay → Việc cần làm.', sources: [HANDBOOK] };
  }
  // 2. Đất chua + vừa bón vôi: xử lý theo đợt đã làm, không lặp khuyến nghị bón.
  if (acid && limeRecent && limeStart !== null) {
    const holdUntil = limeStart + LIME_REVIEW_DAYS * DAY;
    return { ...base, case: 'after-lime', careKind: 'other',
      title: `Theo dõi đợt vôi đã bón · ${where}`,
      summary: `Đợt vôi ${date(limeStart)} còn trong kỳ theo dõi. Chưa bổ sung vôi.`,
      why: `${phText} · ${crsText}. Vườn đã bón vôi ${date(limeStart)}; vôi cần thời gian phản ứng nên không bón chồng.${afterNote}`,
      steps: [
        corner ? { what: `Đối chiếu ${where.toLowerCase()} với vùng đã rải`, where: ring, how: `Đứng tại cọc ${where.toLowerCase()}, xem vị trí này nằm trong hay ngoài vùng đã rải vôi.`, doneWhen: 'Biết rõ góc này đã được rải hay bị sót.' }
          : { what: 'Xem vôi đã phủ đủ quanh tán chưa', where: ring, how: `Đi một vòng quanh tán, tìm phía nào chưa có vôi${insight?.weakCorner ? `, nhất là phía góc ${insight.weakCorner.corner} (góc chua nhất)` : ''}.`, doneWhen: 'Biết rõ phía nào đã rải, phía nào bị sót.' },
        { what: 'Theo dõi độ ẩm những ngày tới', where: 'Vùng đã rải dưới tán', how: 'Nếu mặt mô khô trở lại, tưới nhẹ chia đợt và tránh đọng nước.', doneWhen: 'Mô giữ ẩm đều sau tưới và thoát nước tốt.' },
        { what: 'Hoãn bón thêm vôi', where: 'Cả cây', how: 'Không rải thêm vôi hay dolomite; tách phân hoá học ra khỏi vùng vôi trong đợt này.', doneWhen: `Qua ngày ${date(holdUntil)} (${LIME_REVIEW_DAYS} ngày từ đợt bón).` },
        { what: 'Ghi phía bị sót (nếu có)', where: corner ? where : 'Nhật ký cây', how: 'Nếu có phía nằm ngoài vùng rải, ghi vào nhật ký để đợt sau mở rộng vành rải tới đó.', doneWhen: 'Đã có ghi chú trong nhật ký cây.' },
      ],
      next: `Sau ${date(holdUntil)}, nếu CRS ${corner ? 'góc này' : 'cả cây'} vẫn từ 25 trở lên (pH dưới ${num(PH_AT_CRS[25])}), app mở phương án cải tạo đợt mới theo giai đoạn cây.`,
      fertilizer: ['Bón hữu cơ hoai 15–20 ngày sau ngày bón vôi, không trộn chung với vôi.', ...FERT_ACID.slice(0, 3)],
      sources: [HANDBOOK, src('S2', 'Mục sau thu hoạch. Mốc hữu cơ 15–20 ngày thuộc quy trình xử lý ra hoa trái vụ Nam Bộ.'), QD1899] };
  }
  // 3. Giai đoạn nhạy cảm: bảo vệ rễ, ổn định nước.
  if (acid && SENSITIVE.includes(stage)) {
    const wetHint = 'Tưới đều theo lịch của giai đoạn, chia đợt nhỏ; không để khô nứt hay đọng nước. Mức ẩm của cây xem ở Chăm sóc cây.';
    return { ...base, case: 'protect-roots', careKind: 'other',
      title: `Bảo vệ rễ khi cây đang ${stageText.toLowerCase()}`,
      why: `${phText} · ${crsText}. Cây đang ${stageText.toLowerCase()}, xới sâu hay cải tạo mạnh lúc này dễ làm đứt rễ, rụng bông, rụng trái.${afterNote}`,
      steps: [
        { what: 'Giữ ẩm ổn định', where: 'Vùng rễ dưới tán', how: wetHint, doneWhen: 'Đất dưới tán ẩm đều, không khô nứt và không đọng nước.' },
        { what: 'Không xới, không cuốc vùng rễ', where: `Dưới tán, nhất là ${where.toLowerCase()}`, how: 'Chỉ làm cỏ bằng tay hoặc phát cỏ sát mặt đất.', doneWhen: 'Qua hết giai đoạn hiện tại mà không xới đất.' },
        { what: 'Hoãn bón vôi và cải tạo mạnh', where: 'Cả cây', how: 'Dời việc rải vôi hay dolomite tới sau thu hoạch.', doneWhen: 'Đã thu hoạch xong.' },
        { what: 'Tủ gốc mỏng bằng rơm hoặc cỏ khô', where: 'Mặt đất dưới tán', how: 'Phủ lớp mỏng, chừa trống khoảng một gang tay quanh cổ rễ.', doneWhen: 'Mặt đất dưới tán được che, cổ rễ vẫn thoáng.' },
      ],
      next: 'Sau thu hoạch, đổi giai đoạn cây thành "Sau thu hoạch" trong hồ sơ để app mở phương án cải tạo cho cây.',
      fertilizer: ['Giữ đúng lượng phân của giai đoạn; khi mua đợt phân kế tiếp thì chọn loại ít làm chua như dưới đây.', ...FERT_ACID.slice(0, 2)],
      sources: [src('S2', 'Điều kiện chọn cây và cách bón theo giai đoạn'), HANDBOOK] };
  }
  // 4. Đất chua, thoát nước tốt, chưa bón (hoặc hết thời gian theo dõi đợt trước).
  if (acid) {
    const prior = lime.status === 'applied' && limeAt ? ` Đợt vôi trước: ${date(limeAt)}, đã qua thời gian theo dõi.` : '';
    let limePlan: PrioritySolution['limePlan'] = null;
    if (treeKey && soilSheet?.treeId === treeKey && soilSheet.product?.trim()) {
      const dose = limeProductForBufferedSoil({ bufferMgKgPh: soilSheet.bufferMgKgPh, initialPh: soilSheet.initialPh, targetPh: soilSheet.targetPh,
        innerM: soilSheet.innerM, outerM: soilSheet.outerM, depthCm: soilSheet.depthCm, densityTPerM3: soilSheet.densityTPerM3, envPercent: soilSheet.envPercent });
      if (dose) limePlan = { productKg: dose.productKg, areaM2: dose.areaM2, product: soilSheet.product || 'vôi nông nghiệp theo phiếu', innerM: soilSheet.innerM, outerM: soilSheet.outerM, depthCm: soilSheet.depthCm };
    }
    const canopyWidth = tree?.estimatedProfileFields?.includes('canopyWidth') ? undefined : tree?.canopyWidth;
    const ringWhere = limePlan ? `Vành ${num(limePlan.innerM)}–${num(limePlan.outerM)} m tính từ gốc (${num(limePlan.areaM2, 1)} m²)` : canopyWidth && canopyWidth > 1 ? `Vành dưới tán, từ khoảng 0,5 m tới mép tán (${num(canopyWidth / 2)} m)` : 'Vành dưới tán, chừa trống quanh cổ rễ';
    const rate = limePlan ? { what: `Rải theo phiếu · khoảng ${formatLimeMass(limePlan.productKg)} ${limePlan.product}`,
      how: `Rải đều trên ${num(limePlan.areaM2)} m² (${num(limePlan.productKg * 1000 / limePlan.areaM2, 1)} g/m²), tránh sát cổ rễ. Lượng quy đổi từ phiếu đã lưu của cây.` } : null;
    const stageNote = youngTree ? `Cây ${tree?.treeAge} năm tuổi; áp dụng cách chăm cây kiến thiết.` : stage === 'sau_thu_hoach' ? 'Cây đang sau thu hoạch.' : stage === 'ra_dot' ? 'Cây đang ra đọt, làm nhẹ tay vùng rễ.' : 'Chưa ghi giai đoạn cây.';
    const trend = insight?.trend;
    const falling = !rate && trend && trend.deltaPh <= -0.3;
    const weak = insight?.weakCorner;
    const currentWeak = insight?.lowestCorner;
    const localized = !corner && weak && currentWeak?.corner === weak.corner && currentWeak.ph < PH_AT_CRS[25] ? weak : null;
    const focus = localized ? `Bắt đầu phía góc ${localized.corner}. ` : '';
    const steps: SolutionStep[] = [
      falling ? { id: 'review-before-lime', what: 'Rà lại lần bón trước khi cải tạo', where: 'Nhật ký phân và vôi của cây',
        how: 'Đối chiếu lúc pH giảm với lần bón đạm hoặc vôi gần nhất. Ghi vật tư đã dùng; tránh bón chồng.', doneWhen: 'Đã ghi được vật tư gần nhất hoặc xác nhận chưa có nhật ký.' }
        : { id: localized && !rate ? `prepare-corner:${localized.corner}` : undefined,
          what: localized ? `Dọn vùng rải, bắt đầu ở góc ${localized.corner}` : 'Dọn vùng sẽ rải vôi', where: ringWhere,
          how: `${focus}Dọn cỏ, lá rác; chừa thoáng cổ rễ và giữ rãnh thông.`, doneWhen: 'Mặt đất trong vành sạch cỏ, không vũng nước.' },
      rate ? { what: rate.what, where: ringWhere, how: rate.how, doneWhen: 'Hết lượng đã cân, vôi phủ đều cả vành.' }
        : { what: 'Chọn lượng vôi trước khi rải', where: 'Phiếu đất của cây', how: 'Nhập phiếu đất và vùng rải thực tế của cây ở bên dưới. Chờ xác định lượng trước khi rải vôi.', doneWhen: 'Đã có lượng và tên sản phẩm vôi theo phiếu của cây.' },
      limeAftercare(ringWhere),
    ];
    return { ...base, case: rate ? 'lime-plan' : 'lime-plan-pending', careKind: 'lime', limePlan,
      summary: falling ? `pH ${num(trend.from)} → ${num(trend.to)} trong ${trend.days} ngày ở các góc đo chung.`
        : localized ? `Góc ${localized.corner} có pH ${num(currentWeak!.ph)} và chua nhất ở ${localized.times}/${localized.of} phiên.`
        : limePlan ? `Vành rải ${num(limePlan.innerM)}–${num(limePlan.outerM)} m theo phiếu đất.` : `Đất chua · ${stageText}.`,
      title: rate ? `Bón vôi cải tạo đất chua · ${where}` : 'Cải tạo đất chua',
      why: `${phText} · ${crsText}. Đất chua, không úng. ${stageNote}${prior}${afterNote}`,
      steps,
      pending: rate ? null : 'Cần phiếu đất của cây, tên sản phẩm, hiệu lực trung hòa và kích thước vùng rải để quy đổi khối lượng.',
      next: 'Tick rải vôi rồi làm nốt bước chăm đất. Lịch hữu cơ riêng đợt sẽ hiện ở Hôm nay → Việc cần làm.',
      fertilizer: FERT_ACID,
      sources: [HANDBOOK, src('S2', 'Phần sau thu hoạch của quy trình trái vụ Nam Bộ. Mốc 15–20 ngày áp dụng trong điều kiện của quy trình.'), QD1899] };
  }
  // 5. pH cao: ngừng nâng pH, xử lý nguyên nhân cụ thể.
  if (ph > 6.5) {
    const limeCause = lime.status === 'applied' ? { what: 'Tìm vệt vôi cũ', where: `${where} và ${ring}`, how: 'Xem còn hạt vôi hay mảng trắng trên mặt đất không; cào gom phần vôi còn đóng cục.', doneWhen: 'Không còn mảng vôi đọng trên mặt đất.' } as SolutionStep
      : { what: 'Rà vật tư đã bón gần đây', where: 'Sổ ghi phân bón', how: 'Tìm lần bón vôi, dolomite hay tro bếp chưa ghi vào hồ sơ.', doneWhen: 'Đã ghi rõ vật tư có tính kiềm (nếu có).' } as SolutionStep;
    return { ...base, case: 'high-ph', careKind: 'other',
      summary: lime.status === 'applied' ? 'Rà phần vôi còn đọng quanh gốc.' : 'Rà vật tư làm kiềm trong nhật ký cây.',
      title: `pH cao · ngừng bón vôi cho ${where.toLowerCase()}`,
      why: `${phText} · ${crsText}. pH trên 6,5 thì không bón thêm vôi.${afterNote}`,
      steps: [
        { what: 'Ngừng bón vôi và dolomite', where: 'Cả cây', how: 'Bỏ các đợt vôi trong lịch. Không tự dùng axit hay lưu huỳnh để hạ pH.', doneWhen: 'Lịch bón không còn vôi cho cây này.' },
        limeCause,
        { what: 'Dùng hữu cơ hoai', where: 'Dưới tán, chừa cổ rễ', how: 'Bón phân chuồng hoai hoặc phân hữu cơ đã ủ thay cho vật tư kiềm.', doneWhen: 'Đã bón xong đợt hữu cơ.' },
      ],
      next: 'Khi đã rõ nguyên nhân, ghi vào nhật ký. Không tự dùng axit hay lưu huỳnh để hạ pH.',
      fertilizer: FERT_HIGH,
      sources: [HANDBOOK, QD1899] };
  }
  // Cùng mức CRS thấp vẫn có thể khác việc ưu tiên vì nước, xu hướng pH hoặc vị trí.
  const noLime: SolutionStep = { id: '1', what: 'Không bón thêm vôi', where: 'Cả cây',
    how: 'Giữ lịch phân hiện tại, không thêm vôi hay dolomite.', doneWhen: 'Lịch bón không có vôi cho cây này.' };
  const keep: SolutionStep = { id: 'keep', what: 'Giữ cách chăm hiện tại', where: 'Vùng rễ dưới tán',
    how: 'Giữ lịch chăm của cây và lớp phủ hiện có nếu đất ẩm đều, cổ rễ thoáng.', doneWhen: 'Cách chăm hiện tại được duy trì.' };
  const steps: SolutionStep[] = [];
  const sources = [HANDBOOK, QD1899];
  const reasons: string[] = [];
  if (moisture?.value != null && ['low', 'very-low', 'high'].includes(moisture.status)) {
    const dry = moisture.status !== 'high';
    const lastMoisture = moisture.sessions.at(-1)!;
    const positions = Object.keys(lastMoisture.corners);
    const waterCorner = moisture.corner ?? (positions.length===1 ? Number(positions[0]) || null : null);
    const location = waterCorner ? `góc ${waterCorner}` : 'dưới tán';
    const what = dry ? 'Tưới nhẹ' : stage === 'xiet_nuoc' ? 'Tạm ngưng tưới' : 'Giãn tưới';
    steps.push({ id: `water:${moisture.status}:${waterCorner ?? 0}`, what: `${what} · ${location}`, where: `Vùng rễ ${location}`,
      how: `Nếu đất vẫn ${dry ? 'khô' : 'ẩm cao'} như lần đo gần nhất: ${moisture.action}`,
      doneWhen: dry ? 'Đất ẩm đều, mặt mô không đọng nước.' : 'Nước thoát khỏi mô, mặt đất không đọng nước.' });
    const cornerValue = waterCorner ? lastMoisture.corners[waterCorner] : null;
    reasons.push(`Độ ẩm ${num(moisture.value)}% trong phiên ngày ${date(lastMoisture.at).slice(0, 5)}${waterCorner && cornerValue != null ? ` · ưu tiên ${location} (${num(cornerValue)}%)` : ''}.`);
  }
  const trend = insight?.trend;
  if (trend && trend.deltaPh <= -0.3) {
    steps.push({ id: 'review-fertilizer', what: 'Rà lại đợt phân gần nhất', where: 'Nhật ký của cây',
      how: `pH ${num(trend.from)} → ${num(trend.to)}. Đối chiếu thời điểm giảm với lần dùng SA, MAP hoặc bón dồn; ghi lại vật tư và cách chia đợt.`,
      doneWhen: 'Đã ghi lại đợt phân có thể liên quan để điều chỉnh lần kế tiếp.' });
    reasons.push(`pH ${num(trend.from)} → ${num(trend.to)} trong ${trend.days} ngày ở các góc đo chung.`);
  }
  const local = insight?.lowestCorner;
  if (steps.length < 2 && local && (!corner || corner === local.corner) && local.ph < PH_AT_CRS[25]) {
    steps.push({ id: `cover-corner:${local.corner}`, what: `Kiểm tra và tủ gốc ở góc ${local.corner}`, where: `Mặt đất dưới tán phía góc ${local.corner}`,
      how: 'Nếu mặt đất trống, phủ rơm hoặc cỏ khô và chừa thoáng cổ rễ. Giữ lượng vôi toàn cây như hiện tại.',
      doneWhen: 'Vùng đất trống đã được che, cổ rễ vẫn thoáng.' });
    reasons.push(`Góc ${local.corner} có pH ${num(local.ph)}, thấp hơn mục tiêu của app (pH ${num(PH_AT_CRS[25])}).`);
  }
  if (!steps.length) {
    steps.push(keep);
    reasons.push(moisture?.status === 'ok' ? `Độ ẩm ${num(moisture.value!)}% trong dải tham chiếu.`
      : 'pH hiện phù hợp; dữ liệu ẩm chưa đủ để đổi lịch tưới.');
  }
  return { ...base, case: 'maintain', careKind: 'other',
    title: `pH phù hợp · duy trì cho ${where.toLowerCase()}`,
    summary: reasons[0],
    why: [`${phText} · ${crsText}. CRS dưới 25, chưa cần bón vôi.`, ...reasons, afterNote.trim()].filter(Boolean).join(' '),
    steps: [...steps, noLime],
    next: 'Làm việc đầu tiên theo số đo của cây này. Ưu tiên thoát nước nếu gốc đọng nước; xem lại kế hoạch khi pH, ẩm hoặc EC thay đổi.',
    fertilizer: FERT_KEEP,
    sources: [...new Map(sources.map(source => [source.url, source])).values()] };

}

/** Từ bị cấm trên màn Giải pháp: việc đo/lấy mẫu/vệ sinh đầu dò thuộc màn Đo hoặc Lịch sử. */
export const SOLUTION_FORBIDDEN = /đo lại|đo pH|lau|đầu dò|hiệu chuẩn|cảm biến|lấy mẫu|gửi mẫu|xét nghiệm/i;
export function solutionText(s: PrioritySolution) {
  return [s.title, ...s.steps.flatMap(x => [x.what, x.where, x.how, x.doneWhen]), s.pending ?? '', s.next, ...s.fertilizer].join('\n');
}

/** Biểu tượng cho từng bước, chọn theo động từ của bước (để nhà vườn nhìn là biết việc). */
const STEP_ICON_RULES: [RegExp, SolutionIcon][] = [
  [/ngưng tưới|giãn tưới/i, 'stop-water'], [/rãnh|lối thoát/i, 'drain'], [/cổ rễ/i, 'root-air'],
  [/^(hoãn|không bón|ngừng)/i, 'hold'], [/đối chiếu/i, 'locate'], [/ẩm|tưới/i, 'water'],
  [/^ghi|^rà vật tư/i, 'note'], [/không xới/i, 'no-dig'], [/tủ gốc/i, 'mulch'], [/^dọn/i, 'clear'],
  [/^rải/i, 'lime'], [/vật liệu|chọn lượng/i, 'material'], [/cào/i, 'rake'], [/hữu cơ/i, 'organic'],
  [/đánh dấu/i, 'mark'], [/^tìm/i, 'search'],
];
export function stepIcon(what: string): SolutionIcon {
  return STEP_ICON_RULES.find(([re]) => re.test(what))?.[1] ?? 'check';
}
export function fertilizerIcon(line: string): SolutionIcon {
  return /^đạm/i.test(line) ? 'nitrogen' : /^kali/i.test(line) ? 'potassium' : /^lân/i.test(line) ? 'phosphorus'
    : /hữu cơ/i.test(line) ? 'organic' : /^(ngừng|không)/i.test(line) ? 'hold' : /humic/i.test(line) ? 'water' : 'check';
}
const CASE_ICON: Record<SolutionCase, SolutionIcon> = {
  'drainage': 'drain', 'drainage-again': 'drain', salinity: 'material', 'after-lime': 'lime', 'finish-lime': 'rake', 'protect-roots': 'protect', 'lime-plan': 'lime',
  'lime-plan-pending': 'lime', 'maintain': 'grow', 'high-ph': 'hold', 'no-ph': 'test',
};
export function choosePrioritySolution(input: SolutionInput): PrioritySolution {
  const s = chooseSolutionCore(input);
  return { ...s, crsBand: { ...s.crsBand, deferred: DEFERRED[s.case] ?? null }, icon: CASE_ICON[s.case], steps: s.steps.map(step => ({ ...step, icon: stepIcon(step.what) })), fertilizerIcons: s.fertilizer.map(fertilizerIcon) };
}
