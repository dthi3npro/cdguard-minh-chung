import { VI_SOURCES } from './vietnameseAgronomySources';
export type CropId = 'durian' | 'rice' | 'mango' | 'citrus' | 'banana' | 'coconut';
export type LeafClassId = string;
export const LEAF_CROPS: { id: CropId; name: string; aliases: string[]; datasetUrl: string; authors: string; hasHealthyClass: boolean }[] = [
  { id: 'durian', name: 'Sầu riêng', aliases: ['sau rieng', 'durian'], datasetUrl: 'https://data.mendeley.com/datasets/pxzvksbwnj/2', authors: 'Nguyen Thanh Truong, Nguyen Xuan Linh', hasHealthyClass: true },
  { id: 'rice', name: 'Lúa', aliases: ['lua', 'rice'], datasetUrl: 'https://data.mendeley.com/datasets/g7tcwvshff/1', authors: 'Rafi Labib, Sanjida Mim, Mayen Uddin Mojumdar', hasHealthyClass: true },
  { id: 'mango', name: 'Xoài', aliases: ['xoai', 'mango'], datasetUrl: 'https://data.mendeley.com/datasets/7ghdbftp54/1', authors: 'Md Shajedur Rahman, Rakibul Hasan, Mayen Uddin Mojumdar', hasHealthyClass: true },
  { id: 'citrus', name: 'Cam / quýt / bưởi / chanh', aliases: ['cam', 'quyt', 'buoi', 'chanh', 'co mui', 'citrus'], datasetUrl: 'https://data.mendeley.com/datasets/3f83gxmv57/2', authors: 'Hafiz Tayyab Rauf và cộng sự', hasHealthyClass: true },
  { id: 'banana', name: 'Chuối', aliases: ['chuoi', 'banana'], datasetUrl: 'https://data.mendeley.com/datasets/9tb7k297ff/1', authors: 'Shifat E Arman và cộng sự', hasHealthyClass: true },
  { id: 'coconut', name: 'Dừa', aliases: ['dua', 'coconut'], datasetUrl: 'https://data.mendeley.com/datasets/gh56wbsnj5/1', authors: 'Kailas PATIL, Sandip Thite, Yogesh Suryawanshi, prawit chumchu', hasHealthyClass: false },
];

export function detectCrop(value: string): CropId | undefined {
  if (/dứa|chanh dây/i.test(value)) return undefined;
  const normalized = value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
  if (/\bdua (hau|leo|luoi|gang)|\bchanh day\b/.test(normalized)) return undefined;
  return LEAF_CROPS.find(crop => crop.aliases.some(alias => new RegExp(`(^|\\s)${alias}(\\s|$)`).test(normalized)))?.id;
}

export interface LeafDiseaseInfo {
  id: LeafClassId;
  crop?: CropId;
  name: string;
  signs: string;
  actions: string[];
  checkNext: string;
  sourceName: string;
  sourceUrl: string;
}

export const LEAF_DATASET_URL = 'https://data.mendeley.com/datasets/pxzvksbwnj/2';
const DOA_GUIDE = 'https://www.doa.gov.my/doa/resources/aktiviti_sumber/sumber_awam/penerbitan/pakej_teknologi/buah/pt_durian_2012.pdf';
const RESEARCH = 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12272783/';
export const LEAF_KNOWLEDGE_UPDATED = '04/10/2026';

const DURIAN_DISEASES: LeafDiseaseInfo[] = [
  {
    id: 'Leaf_Healthy', name: 'Lá chưa thấy dấu hiệu bệnh trong nhóm đã học',
    signs: 'Lá xanh, nguyên vẹn, không thấy tổn thương thuộc năm nhóm bệnh của bộ ảnh.',
    actions: ['Theo dõi thêm nhiều lá trên cây.', 'Chụp lại nếu đốm, héo hoặc cháy lá mới xuất hiện.'],
    checkNext: 'Ảnh một lá không loại trừ bệnh ở rễ, thân hoặc các lá khác.',
    sourceName: 'Nghiên cứu bộ ảnh lá sầu riêng Việt Nam (2025)', sourceUrl: RESEARCH,
  },
  {
    id: 'Leaf_Algal', name: 'Đốm rong trên lá',
    signs: 'Đốm màu xám xanh đến nâu cam, bề mặt giống nhung.',
    actions: ['Tăng thông thoáng tán và kiểm tra thoát nước.', 'Đối chiếu thêm mặt lá và cành có đốm.'],
    checkNext: 'Nếu lan rộng, nhờ cán bộ BVTV xác nhận và hướng dẫn xử lý tại địa phương.',
    sourceName: 'Jabatan Pertanian Malaysia – Durian, mục Karat Alga', sourceUrl: `${DOA_GUIDE}#page=45`,
  },
  {
    id: 'Leaf_Colletotrichum', name: 'Dấu hiệu giống thán thư',
    signs: 'Chóp hoặc mép lá nâu sẫm; vết bệnh có thể có vòng đồng tâm.',
    actions: ['Kiểm tra cả chóp lá, mép lá và cành non.', 'Gửi mẫu để xác nhận trước khi chọn thuốc; tuân thủ nhãn thuốc đăng ký tại Việt Nam.'],
    checkNext: 'Cháy do muối hoặc điều kiện môi trường có thể trông tương tự.',
    sourceName: 'Jabatan Pertanian Malaysia – Durian, mục Antraknos Daun', sourceUrl: `${DOA_GUIDE}#page=45`,
  },
  {
    id: 'Leaf_Phomopsis', name: 'Dấu hiệu giống đốm lá Phomopsis',
    signs: 'Đốm nhỏ có quầng vàng, có thể phát triển thành vết xám hoặc nâu.',
    actions: ['Chụp cận đốm và toàn lá ở hai mặt.', 'Nhờ cán bộ BVTV phân biệt các bệnh đốm lá trước khi xử lý.'],
    checkNext: 'Nhãn ảnh nghiên cứu không xác nhận tác nhân trên cây người dùng.',
    sourceName: 'Nghiên cứu bộ ảnh lá sầu riêng Việt Nam (2025)', sourceUrl: RESEARCH,
  },
  {
    id: 'Leaf_Rhizoctonia', name: 'Dấu hiệu giống cháy lá Rhizoctonia',
    signs: 'Vết úng nước chuyển nâu, đôi khi có tơ nấm nối các lá.',
    actions: ['Thu gom lá/cành bệnh rụng; giữ dụng cụ sạch.', 'Giảm ẩm kéo dài và tăng thông thoáng, nhất là vườn ươm.'],
    checkNext: 'Cần kiểm tra sớm nếu lá dính thành cụm hoặc tổn thương lan nhanh.',
    sourceName: 'Jabatan Pertanian Malaysia – Durian, mục Hawar Daun', sourceUrl: `${DOA_GUIDE}#page=44`,
  },
  {
    id: 'Leaf_Blight', name: 'Cháy lá chưa xác định nguyên nhân',
    signs: 'Lá khô/cháy nhưng chưa đủ dấu hiệu xác định một tác nhân.',
    actions: ['Đối chiếu lịch tưới, bón phân và sự lan triệu chứng.', 'Chụp nhiều lá, toàn tán và gửi mẫu nếu cây suy nhanh.'],
    checkNext: 'Đây là nhóm triệu chứng hỗn hợp, không phải tên một bệnh đã xác nhận.',
    sourceName: 'Nghiên cứu bộ ảnh lá sầu riêng Việt Nam (2025)', sourceUrl: RESEARCH,
  },
];

const IRRI = 'https://ricetoday.irri.org/wp-content/uploads/2025/05/Safeguarding-Plant-Health-for-Sustainable-Rice-V2.pdf';
const CITRUS_GUIDE = 'https://chicucttbvtvhcm.gov.vn/hoat-dong-don-vi/quy-trinh-ky-thuat-quan-ly-tong-hop-benh-greening-benh-vang-la-thoi-re-va-benh-tristeza-hai-cay-co-mui-1451.html';
const MANGO_GUIDE = 'https://agritech.tnau.ac.in/horticulture/horti_fruits_mango.html';
const BANANA_GUIDE = 'https://agritech.tnau.ac.in/horticulture/horti_fruits_banana.html';
const COCONUT_GUIDE = 'https://agritech.tnau.ac.in/crop_protection/crop_prot_crop%20diseases_plantation_coconut.html';
const CHECK = 'Đối chiếu nhiều lá và nhờ cán bộ BVTV xác nhận trước khi dùng thuốc; ảnh không xác nhận tác nhân.';

function entry(crop: CropId, id: string, name: string, signs: string, actions: string[], sourceUrl: string, sourceName: string, checkNext = CHECK): LeafDiseaseInfo {
  return { crop, id, name, signs, actions, checkNext, sourceUrl, sourceName };
}
function healthy(crop: CropId): LeafDiseaseInfo {
  const info = LEAF_CROPS.find(item => item.id === crop)!;
  return entry(crop, `${crop}_healthy`, 'Lá chưa thấy tổn thương trong nhóm đã học', 'Không thấy dấu hiệu thuộc danh mục ảnh bệnh của cây này.', ['Theo dõi nhiều lá và chụp lại khi có triệu chứng mới.'], info.datasetUrl, 'Mô tả bộ dữ liệu ảnh', 'Không loại trừ bệnh ngoài danh mục hoặc bệnh ở cơ quan khác.');
}

const TRAINED_LEAF_LABELS: LeafDiseaseInfo[] = [
  ...DURIAN_DISEASES.map(info => ({ ...info, crop: 'durian' as CropId })),
  healthy('rice'),
  entry('rice', 'rice_bacterial_blight', 'Dấu hiệu giống bạc lá lúa', 'Vết vàng/khô từ chóp hoặc mép lá.', ['Kiểm tra sự lan vết trên nhiều khóm.', 'Rà việc bón đạm và nguồn giống, nhờ cán bộ xác nhận.'], IRRI, 'IRRI — Safeguarding Plant Health (2025)'),
  entry('rice', 'rice_blast', 'Dấu hiệu giống đạo ôn lá', 'Vết hình thoi, tâm xám nhạt và viền nâu.', ['Đối chiếu vết trên nhiều khóm và kiểm tra cả cổ lá/cổ bông.', 'Rà giống và lịch bón đạm trước khi chọn biện pháp.'], IRRI, 'IRRI — Safeguarding Plant Health (2025)'),
  entry('rice', 'rice_tungro', 'Vàng lá giống Tungro (cần xác nhận virus)', 'Lá vàng cam, cây có thể thấp và ít đẻ nhánh.', ['Kiểm tra cả chiều cao, đẻ nhánh và côn trùng môi giới.', 'Gửi mẫu xác nhận virus; không suy ra Tungro chỉ từ lá vàng.'], 'https://rice-diseases.irri.org/contents', 'IRRI — Rice Diseases: Biology & Selected Management Practices'),
  healthy('mango'),
  entry('mango', 'mango_anthracnose', 'Dấu hiệu giống thán thư xoài', 'Đốm nâu/đen, có thể lan ở lá non và chồi.', ['Chụp thêm chồi, hoa hoặc quả nếu có tổn thương.', 'Giữ tán thông thoáng và xác nhận bệnh trước khi xử lý.'], 'https://www.agritech.tnau.ac.in/crop_protection/mango_1.html', 'TNAU — Mango anthracnose'),
  entry('mango', 'mango_bacterial_canker', 'Dấu hiệu giống loét vi khuẩn trên xoài', 'Vết nâu đen, có thể có viền hoặc nứt mô.', ['Chụp hai mặt lá, cành và quả có vết.', 'Giữ dụng cụ sạch, nhờ cán bộ phân biệt với tổn thương do nấm.'], LEAF_CROPS[2].datasetUrl, 'Mô tả bộ ảnh xoài có nhãn'),
  entry('mango', 'mango_cutting_weevil', 'Tổn thương giống sâu cắt lá xoài', 'Lá bị cắt, khuyết hoặc đứt phần phiến.', ['Kiểm tra lá non, vết cắt và côn trùng thực tế.', 'Ghi mức độ hại trước khi chọn biện pháp quản lý.'], LEAF_CROPS[2].datasetUrl, 'Mô tả bộ ảnh xoài có nhãn'),
  entry('mango', 'mango_die_back', 'Dấu hiệu giống khô cành/cháy ngọn xoài', 'Lá non khô hoặc cháy, cần kiểm tra cành.', ['Chụp thêm ngọn và cành để tìm phạm vi khô.', 'Đối chiếu lịch chăm sóc; ảnh lá không xác nhận bệnh cành.'], MANGO_GUIDE, 'TNAU — Horticulture: Mango'),
  entry('mango', 'mango_gall_midge', 'Dấu hiệu giống u lá do muỗi gây u', 'U hoặc nốt nổi trên phiến lá.', ['Đối chiếu hai mặt lá và chụp cận các nốt.', 'Nhờ cán bộ xác nhận sâu gây hại và giai đoạn trước khi xử lý.'], LEAF_CROPS[2].datasetUrl, 'Mô tả bộ ảnh xoài có nhãn'),
  entry('mango', 'mango_powdery_mildew', 'Dấu hiệu giống phấn trắng xoài', 'Lớp trắng dạng bột trên mô lá non.', ['Kiểm tra thêm chồi/hoa có lớp trắng.', 'Phân biệt nấm với rệp sáp hoặc bụi trước khi dùng thuốc.'], 'https://agritech.tnau.ac.in/crop_protection/mango_2.html', 'TNAU — Mango powdery mildew'),
  entry('mango', 'mango_sooty_mould', 'Dấu hiệu giống bồ hóng xoài', 'Lớp đen trên bề mặt lá, có thể kèm dịch mật.', ['Kiểm tra rầy, rệp và côn trùng tiết dịch mật.', 'Quản lý côn trùng và lớp bồ hóng sau khi xác nhận.'], 'https://www.agritech.tnau.ac.in/crop_protection/mango_7.html', 'TNAU — Mango sooty mould'),
  healthy('citrus'),
  entry('citrus', 'citrus_black_spot', 'Dấu hiệu giống đốm đen lá cây có múi', 'Các đốm sẫm màu trên phiến lá.', ['Chụp thêm hai mặt lá và quả nếu có đốm.', 'Phân biệt các bệnh đốm lá bằng kiểm tra chuyên môn.'], LEAF_CROPS[3].datasetUrl, 'Mô tả bộ ảnh Citrus có nhãn'),
  entry('citrus', 'citrus_canker', 'Dấu hiệu giống loét lá cây có múi', 'Vết sần nổi, quầng vàng trên lá.', ['Kiểm tra lá non, cành và quả có vết loét.', 'Vệ sinh dụng cụ và gửi mẫu xác nhận trước khi xử lý.'], LEAF_CROPS[3].datasetUrl, 'Mô tả bộ ảnh Citrus có nhãn'),
  entry('citrus', 'citrus_greening', 'Dấu hiệu giống vàng lá gân xanh', 'Vàng loang không đều, gân còn xanh; dễ nhầm thiếu dinh dưỡng.', ['Kiểm tra rầy chổng cánh và nguồn cây giống.', 'Nhờ cán bộ phân biệt thiếu kẽm; không tự nhổ cây chỉ từ dự đoán ảnh.'], CITRUS_GUIDE, 'Cục BVTV — Quy trình bệnh cây có múi (2021)'),
  healthy('banana'),
  entry('banana', 'banana_cordana', 'Dấu hiệu giống đốm lá Cordana', 'Đốm nâu có viền, thường trên lá già.', ['Chụp cận vết và toàn lá ở hai mặt.', 'Nhờ cán bộ phân biệt các tác nhân đốm lá trước khi chọn thuốc.'], LEAF_CROPS[4].datasetUrl, 'BananaLSD — nhãn chuyên gia'),
  entry('banana', 'banana_pestalotiopsis', 'Dấu hiệu giống đốm lá Pestalotiopsis', 'Vết khô/hoại tử cần phân biệt với đốm lá khác.', ['Đối chiếu nhiều lá và mức lan triệu chứng.', 'Gửi mẫu xác nhận; không chốt tác nhân từ ảnh.'], LEAF_CROPS[4].datasetUrl, 'BananaLSD — nhãn chuyên gia'),
  entry('banana', 'banana_sigatoka', 'Dấu hiệu giống đốm lá Sigatoka', 'Vệt/đốm nâu trên lá, có thể hợp thành mảng khô.', ['Kiểm tra lá ở nhiều tầng và diện tích lá bị hại.', 'Vệ sinh lá bệnh theo hướng dẫn địa phương, giữ vườn thông thoáng.'], BANANA_GUIDE, 'TNAU — Banana leaf spot'),
  entry('coconut', 'coconut_gray_leaf_spot', 'Dấu hiệu giống đốm xám lá dừa', 'Các vết xám/nâu trên lá chét.', ['Chụp rõ lá chét và toàn tàu lá.', 'Nhờ cán bộ xác nhận vì bộ ảnh chưa có lớp lá dừa khỏe.'], LEAF_CROPS[5].datasetUrl, 'Coconut Tree Disease Dataset'),
  entry('coconut', 'coconut_leaf_rot', 'Dấu hiệu giống thối lá dừa', 'Lá chét hoặc lá non có phần mô thối/khô.', ['Chụp thêm đọt và phạm vi tàu lá bị hại.', 'Kiểm tra sớm với cán bộ BVTV nếu đọt tổn thương; không leo/cắt đọt để thử.'], COCONUT_GUIDE, 'TNAU — Coconut diseases'),
];

const SPECIFIC_VI_REFERENCES: Record<string, keyof typeof VI_SOURCES> = {
  Leaf_Algal: 'algal', rice_blast: 'blast', citrus_greening: 'citrus',
  banana_sigatoka: 'banana', mango_sooty_mould: 'mangoSooty',
};
export const LEAF_DISEASES: LeafDiseaseInfo[] = TRAINED_LEAF_LABELS.map(info => {
  const specific = SPECIFIC_VI_REFERENCES[info.id];
  const source = VI_SOURCES[specific || (info.crop === 'durian' ? 'durian' : 'iphm')];
  const healthy = info.id === 'Leaf_Healthy' || info.id.endsWith('_healthy');
  return { ...info, sourceUrl: source.url,
    sourceName: source.title + (!specific ? ' (hướng dẫn quản lý chung)' : ''),
    checkNext: info.checkNext + (!specific && !healthy ? ' Chưa có tài liệu tiếng Việt riêng cho nhãn này trong kho đối chiếu; cần xác nhận chuyên môn.' : ''),
  };
});

export function getLeafDisease(id: string): LeafDiseaseInfo | undefined {
  return LEAF_DISEASES.find(disease => disease.id === id);
}
