export const SOIL_TEXTURES = [
  { value: 'unknown', label: 'Chưa biết' },
  { value: 'sand', label: 'Cát' },
  { value: 'loamy_sand', label: 'Cát pha thịt' },
  { value: 'sandy_loam', label: 'Thịt pha cát' },
  { value: 'loam', label: 'Thịt trung bình' },
  { value: 'silt_loam', label: 'Thịt mịn' },
  { value: 'silt', label: 'Thịt thuần' },
  { value: 'sandy_clay_loam', label: 'Thịt pha sét và cát' },
  { value: 'clay_loam', label: 'Thịt pha sét' },
  { value: 'silty_clay_loam', label: 'Thịt mịn pha sét' },
  { value: 'sandy_clay', label: 'Sét pha cát' },
  { value: 'silty_clay', label: 'Sét pha thịt' },
  { value: 'clay', label: 'Sét' },
] as const;

/** Preserve old broad groups without claiming a one-to-one USDA class. */
export const LEGACY_SOIL_TEXTURES = [
  { value: 'light_loam', label: 'Thịt nhẹ' },
  { value: 'medium_loam', label: 'Thịt trung bình' },
  { value: 'heavy_loam', label: 'Thịt nặng' },
] as const;

const ALL_SOIL_TEXTURES = [...SOIL_TEXTURES, ...LEGACY_SOIL_TEXTURES];
export type SoilTexture = typeof ALL_SOIL_TEXTURES[number]['value'];
export const isSoilTexture = (value:unknown):value is SoilTexture => ALL_SOIL_TEXTURES.some(option=>option.value===value);
export const gardenSoilTextureAfterUpdate=(existing:unknown,next:unknown):SoilTexture=>normalizeSoilTexture(existing)==='unknown'?normalizeSoilTexture(next):normalizeSoilTexture(existing);

/** Missing/old garden data stays unknown; never infer texture from soilType. */
export function normalizeSoilTexture(value: unknown): SoilTexture {
  return isSoilTexture(value) ? value : 'unknown';
}

export const soilTextureLabel = (value: unknown) =>
  ALL_SOIL_TEXTURES.find(option => option.value === normalizeSoilTexture(value))!.label;

export const USDA_TEXTURE_NAMES = {
  sand:'Sand',loamy_sand:'Loamy Sand',sandy_loam:'Sandy Loam',loam:'Loam',
  silt_loam:'Silt Loam',silt:'Silt',sandy_clay_loam:'Sandy Clay Loam',clay_loam:'Clay Loam',
  silty_clay_loam:'Silty Clay Loam',sandy_clay:'Sandy Clay',silty_clay:'Silty Clay',clay:'Clay',
} as const;
export type UsdaTexture = keyof typeof USDA_TEXTURE_NAMES;
export const isUsdaTexture=(value:unknown):value is UsdaTexture=>typeof value==='string'&&Object.hasOwn(USDA_TEXTURE_NAMES,value);
export const gardenSoilLabel=(garden:{soilType?:string;soilTexture?:unknown})=>[garden.soilType?.trim(),soilTextureLabel(garden.soilTexture)].filter(Boolean).join(' · ');

export const SOIL_TEXTURE_GUIDE_SOURCE = {
  title: 'USDA NRCS – Guide to Texture by Feel',
  url: 'https://www.nrcs.usda.gov/sites/default/files/2023-12/Guide_to_Texture_by_Feel.pdf',
};

export const SOIL_TEXTURE_CLASSES_SOURCE = {
  title:'USDA NRCS · 12 lớp sa cấu, Soil Survey Manual, chương 3',
  url:'https://www.nrcs.usda.gov/sites/default/files/2022-09/SSM-ch3.pdf',
};

// Verified on the creator's YouTube page, including Vietnamese captions, 20/10/2026.
export const SOIL_TEXTURE_VIDEOS = [
  { title: 'Nhận biết đất bằng tay · hướng dẫn tiếng Việt', originalTitle: 'Xác định thành phần cơ giới của đất bằng phương pháp đơn giản (VÊ TAY)', publisher: 'Hà Phùng Master · video thực hành tiếng Việt',
    url: 'https://www.youtube.com/watch?v=_c19_ZZ4ndY', videoId: '_c19_ZZ4ndY', duration: '10:42',
    sourceUrl: 'https://www.youtube.com/@haphungmaster342',
    summary: 'Xem cách chuẩn bị mẫu và làm ẩm đất, vê thành thỏi rồi uốn vòng để đối chiếu thành phần cơ giới. Đây là cách ước lượng tại chỗ; chưa chắc kết quả thì chọn Chưa biết hoặc hỏi cán bộ kỹ thuật.' },
] as const;

export const SOIL_TEXTURE_RESOURCES = {
  basics: { title: 'Vì sao sa cấu ảnh hưởng nước và dinh dưỡng · University of Maryland Extension', url: 'https://www.extension.umd.edu/resource/soil-basics' },
  jar: { title: 'Quy trình thử lắng trong lọ · UC Agriculture & Natural Resources', url: 'https://ucanr.edu/sites/UrbanAg/files/263165.pdf' },
  laboratory: { title: 'Đối chiếu phần trăm cát–limon–sét · USDA NRCS', url: 'https://www.nrcs.usda.gov/resources/education-and-teaching-materials/soil-texture-calculator' },
  mapping: { title: 'Bản đồ đất toàn cầu SoilGrids · ISRIC', url: 'https://isric.org/explore/soilgrids/' },
} as const;

export const SOIL_TEXTURE_OBSERVATIONS: Record<SoilTexture, string> = {
  unknown: 'Chưa có kết quả kiểm tra hoặc chưa chắc: giữ “Chưa biết”. Bạn vẫn tạo vườn và đo đất bình thường.',
  sand: 'Đối chiếu nhóm cát khi mẫu đủ ẩm vẫn cảm thấy nhiều hạt sạn, khó giữ viên và khó ép dải. Cần tránh nhầm với mẫu còn quá khô.',
  loamy_sand: 'Cát pha thịt (Loamy Sand): mẫu đủ ẩm có thể giữ viên nhưng khó tạo dải. Cần phân biệt với cát còn quá khô.',
  sandy_loam: 'Thịt pha cát (Sandy Loam): có cảm giác sạn, giữ viên và tạo dải ngắn khi thử đúng cách.',
  loam: 'Thịt trung bình (Loam): cảm giác sạn và mịn tương đối cân bằng; cần đối chiếu thêm dải đất hoặc phiếu phân tích.',
  silt_loam: 'Thịt mịn (Silt Loam): mịn hơn nhóm thịt pha cát, thường tạo dải ngắn. Khó tách chắc với limon chỉ bằng cảm nhận.',
  silt: 'Thịt thuần (Silt): thiên về hạt bụi mịn. Nên chọn theo kết quả phân tích hạt; bảng vê tay đơn giản chưa tách chắc lớp này với thịt pha limon.',
  sandy_clay_loam: 'Thịt pha sét và cát (Sandy Clay Loam): vừa có cảm giác sạn vừa tạo dải dài hơn nhóm thịt pha cát.',
  clay_loam: 'Thịt pha sét (Clay Loam): dẻo hơn nhóm thịt; đối chiếu dải đất và cảm giác sạn/mịn để phân biệt các lớp thịt giàu sét.',
  silty_clay_loam: 'Thịt mịn pha sét (Silty Clay Loam): mịn, dẻo; đối chiếu với dải đất và kết quả phân tích khi chưa chắc.',
  sandy_clay: 'Sét pha cát (Sandy Clay): mẫu dẻo, tạo dải dài và vẫn cảm thấy sạn rõ.',
  silty_clay: 'Sét pha thịt (Silty Clay): mẫu dẻo, tạo dải dài và có cảm giác mịn rõ.',
  light_loam: 'Nhóm thịt nhẹ thường còn cảm giác sạn nhưng đã kết viên được. Đối chiếu thêm hướng dẫn hoặc phiếu phân tích trước khi chốt.',
  medium_loam: 'Nhóm thịt trung bình mô tả đất có cảm giác pha trộn, không chỉ sạn hoặc chỉ dính. Không kết luận từ một lần bóp mẫu hay màu đất.',
  heavy_loam: 'Nhóm thịt nặng thường dẻo và dính hơn khi ẩm, dễ giữ viên hoặc ép dải. Khả năng thoát nước còn phụ thuộc kết cấu và mức nén đất.',
  clay: 'Đối chiếu nhóm sét khi mẫu ẩm rất mịn, dính và dễ tạo hình. Cần kết hợp ép dải và đối chiếu chuyên môn để phân biệt với đất thịt nặng.',
};

// New main index: pH only. The project owner will provide the formula and sources.
// EC, moisture, temperature and N/P/K are not inputs to this index.
export const PH_INDEX_CONFIG = {
  version: 'ph-pending-1', formula: null, source: null,
  phThresholds: null, textureAdjustment: null, limingAdjustment: null,
} as const;

export interface SourcedParameter<U extends string = string> { value: number | null; unit: U; source: string | null }
export const SOIL_BULK_DENSITY = Object.fromEntries(ALL_SOIL_TEXTURES.map(option=>[
  option.value,{value:null,unit:'kg/m3',source:null},
])) as Record<SoilTexture, SourcedParameter<'kg/m3'>>;
export const LIME_TYPES = [
  { value: 'caco3', label: 'Vôi nông nghiệp CaCO3' }, { value: 'cao', label: 'Vôi nung CaO' }, { value: 'dolomite', label: 'Dolomite' },
] as const;
export type LimeType = typeof LIME_TYPES[number]['value'];
// For the requested m = V × ρ × NCV to output kg, NCV must represent kg lime/kg soil.
// A product's % neutralizing value is NOT this ratio; it cannot be substituted here.
export const LIME_NCV: Record<LimeType, SourcedParameter<'kg_lime/kg_soil'>> = {
  caco3: { value: null, unit: 'kg_lime/kg_soil', source: null },
  cao: { value: null, unit: 'kg_lime/kg_soil', source: null },
  dolomite: { value: null, unit: 'kg_lime/kg_soil', source: null },
};
