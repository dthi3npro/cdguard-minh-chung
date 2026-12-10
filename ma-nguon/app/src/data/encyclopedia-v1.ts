export interface EncyclopediaEntry {
  id: string;
  name: string;
  group: 'Bệnh' | 'Côn trùng' | 'Sinh lý đất';
  symptoms: string;
  favorableConditions: string;
  generalActions: string[];
  keywords: string[];
  sourceName: string;
  sourceUrl: string;
}

const PPD_GUIDE = 'https://www.ppd.gov.vn/tin-moi-nhat-289/quy-trinh-canh-tac-sau-rieng-ben-vung-bao-dam-an-toan-thuc-pham.html';
const DOA_GUIDE = 'https://www.ppd.gov.vn/quan-ly-suc-khoe-cay-trong-iphm.html';

export const ENCYCLOPEDIA_V1: EncyclopediaEntry[] = [
  {
    id: 'xi-mu', name: 'Xì mủ thân do Phytophthora', group: 'Bệnh',
    symptoms: 'Vỏ thân hoặc cành có vết nứt, thâm nâu và chảy nhựa màu nâu đỏ; nặng có thể làm khô cành.',
    favorableConditions: 'Mưa nhiều, ẩm kéo dài, vườn thoát nước kém và đất bệnh bám vào dụng cụ.',
    generalActions: ['Đánh dấu cây và chụp lại vị trí tổn thương.', 'Giữ gốc thông thoáng, cải thiện thoát nước.', 'Nhờ cán bộ BVTV xác nhận trước khi chọn biện pháp xử lý.'],
    keywords: ['chảy nhựa', 'xì mủ', 'nứt thân', 'thâm thân', 'mưa'], sourceName: 'Cục Bảo vệ thực vật – Quy trình canh tác sầu riêng an toàn', sourceUrl: PPD_GUIDE,
  },
  {
    id: 'thoi-re', name: 'Thối rễ', group: 'Bệnh',
    symptoms: 'Cây sinh trưởng yếu, lá vàng hoặc héo; rễ non nâu đen, mềm và giảm rễ tơ.',
    favorableConditions: 'Đất úng, tầng canh tác bí, mưa liên tục hoặc tưới quá nhiều.',
    generalActions: ['Kiểm tra rãnh thoát nước và vùng rễ.', 'Không làm tổn thương thêm vùng rễ.', 'Lấy mẫu rễ/đất gửi cán bộ BVTV khi triệu chứng lan nhanh.'],
    keywords: ['vàng lá', 'héo', 'rễ đen', 'úng', 'thối rễ'], sourceName: 'Cục Bảo vệ thực vật – Quy trình canh tác sầu riêng an toàn', sourceUrl: PPD_GUIDE,
  },
  {
    id: 'than-thu', name: 'Thán thư', group: 'Bệnh',
    symptoms: 'Lá có đốm nâu sẫm, vùng bệnh có thể lan rộng làm cháy lá, khô cành non hoặc ảnh hưởng hoa quả.',
    favorableConditions: 'Ẩm độ cao, tán rậm và mô cây non trong thời kỳ mưa.',
    generalActions: ['Tỉa thông thoáng và thu gom bộ phận rụng.', 'Theo dõi hướng lan của đốm qua nhiều ngày.', 'Hỏi cán bộ BVTV địa phương nếu cần sử dụng thuốc.'],
    keywords: ['đốm nâu', 'cháy lá', 'khô lá', 'thán thư'], sourceName: 'Cục Bảo vệ thực vật – Quy trình canh tác sầu riêng an toàn', sourceUrl: PPD_GUIDE,
  },
  {
    id: 'thoi-qua', name: 'Thối quả', group: 'Bệnh',
    symptoms: 'Vỏ quả xuất hiện mảng nâu, mềm hoặc thối từ một phía; bệnh có thể lan nhanh khi ẩm.',
    favorableConditions: 'Mùa mưa, quả tiếp xúc nguồn bệnh và vườn có Phytophthora.',
    generalActions: ['Tách và thu gom quả có triệu chứng.', 'Vệ sinh dụng cụ, tránh làm lây đất bệnh.', 'Nhờ cán bộ BVTV xác định tác nhân trước khi xử lý.'],
    keywords: ['quả thối', 'nâu quả', 'mốc quả'], sourceName: 'Cục Bảo vệ thực vật – Quy trình canh tác sầu riêng an toàn', sourceUrl: PPD_GUIDE,
  },
  {
    id: 'heo-ngon', name: 'Héo ngọn, khô cành', group: 'Bệnh',
    symptoms: 'Đọt và cành héo từ ngọn xuống, lá rũ; phần mạch dẫn bên trong có thể chuyển nâu đen.',
    favorableConditions: 'Cây suy yếu, vết thương cành và nguồn bệnh phát tán trong vườn.',
    generalActions: ['Đánh dấu ranh giới phần cành bị héo.', 'Khử sạch dụng cụ sau khi kiểm tra.', 'Gửi mẫu cành để xác định tác nhân nếu bệnh tiếp tục lan.'],
    keywords: ['héo ngọn', 'khô cành', 'mạch đen', 'rụng lá'], sourceName: 'Cục Bảo vệ thực vật – Quy trình quản lý sinh vật hại sầu riêng', sourceUrl: PPD_GUIDE,
  },
  {
    id: 'nam-hong', name: 'Nấm hồng trên cành', group: 'Bệnh',
    symptoms: 'Cành có lớp tơ hoặc mảng màu hồng nhạt, vỏ khô dần và phần phía trên có thể suy yếu.',
    favorableConditions: 'Tán rậm, thiếu thông thoáng và ẩm kéo dài.',
    generalActions: ['Ghi lại vị trí và mức lan trên cành.', 'Tăng thông thoáng tán cây.', 'Hỏi cán bộ BVTV để phân biệt với địa y hoặc tổn thương vỏ.'],
    keywords: ['màu hồng', 'tơ nấm', 'khô cành'], sourceName: 'Cục Trồng trọt và BVTV — IPHM (hướng dẫn quản lý chung)', sourceUrl: DOA_GUIDE,
  },
  {
    id: 'dom-rong', name: 'Đốm rong trên lá', group: 'Bệnh',
    symptoms: 'Mặt lá hoặc cành có đốm tròn màu xanh xám đến cam nâu, bề mặt hơi nhung.',
    favorableConditions: 'Ẩm cao, tán thiếu sáng và cây sinh trưởng yếu.',
    generalActions: ['Theo dõi mặt trên và dưới lá.', 'Cải thiện ánh sáng và thông thoáng.', 'Không tự kết luận nếu ảnh không thấy rõ bề mặt đốm.'],
    keywords: ['đốm cam', 'đốm xanh', 'rong', 'lá'], sourceName: 'Cục Trồng trọt và BVTV — IPHM (hướng dẫn quản lý chung)', sourceUrl: DOA_GUIDE,
  },
  {
    id: 'rep-sap', name: 'Rệp sáp', group: 'Côn trùng',
    symptoms: 'Cụm côn trùng trắng như bột ở cuống, cành hoặc quả; có thể kèm kiến và dịch mật.',
    favorableConditions: 'Tán rậm, kiến hoạt động nhiều và ít thiên địch.',
    generalActions: ['Kiểm tra kiến và mặt khuất của chùm quả.', 'Giữ vệ sinh vườn và bảo vệ thiên địch.', 'Hỏi cán bộ BVTV nếu mật số tăng nhanh.'],
    keywords: ['trắng', 'bột', 'rệp', 'kiến', 'dịch mật'], sourceName: 'Cục Bảo vệ thực vật – Quy trình canh tác sầu riêng an toàn', sourceUrl: PPD_GUIDE,
  },
  {
    id: 'bo-tri', name: 'Bọ trĩ', group: 'Côn trùng',
    symptoms: 'Lá non hoặc hoa bị sần, bạc màu, biến dạng; côn trùng rất nhỏ thường ẩn trong chồi.',
    favorableConditions: 'Thời tiết khô, nóng và giai đoạn ra đọt hoặc ra hoa.',
    generalActions: ['Quan sát đọt non bằng kính phóng đại.', 'Theo dõi nhiều điểm trên cùng cây.', 'Nhờ cán bộ BVTV xác nhận trước khi can thiệp.'],
    keywords: ['bạc lá', 'lá non', 'biến dạng', 'bọ trĩ'], sourceName: 'Cục Trồng trọt và BVTV — IPHM (hướng dẫn quản lý chung)', sourceUrl: DOA_GUIDE,
  },
  {
    id: 'nhen-do', name: 'Nhện đỏ', group: 'Côn trùng',
    symptoms: 'Lá có chấm vàng li ti, mặt dưới có nhện rất nhỏ; nặng làm lá xỉn màu và rụng.',
    favorableConditions: 'Khô nóng, bụi nhiều và ít mưa.',
    generalActions: ['Kiểm tra mặt dưới lá ở nhiều tầng tán.', 'Ghi nhận thời tiết và tốc độ lan.', 'Hỏi cán bộ BVTV về biện pháp phù hợp tại địa phương.'],
    keywords: ['chấm vàng', 'mặt dưới lá', 'nhện', 'khô nóng'], sourceName: 'Cục Trồng trọt và BVTV — IPHM (hướng dẫn quản lý chung)', sourceUrl: DOA_GUIDE,
  },
  {
    id: 'sau-duc-qua', name: 'Sâu đục quả hoặc hạt', group: 'Côn trùng',
    symptoms: 'Quả có lỗ đục, phân sâu hoặc dịch chảy; phần bên trong có thể bị hư.',
    favorableConditions: 'Giai đoạn mang quả và nguồn sâu tồn tại trong quả rụng.',
    generalActions: ['Thu gom quả rụng và kiểm tra lỗ đục.', 'Ghi nhận tỷ lệ quả bị hại theo cây.', 'Liên hệ cán bộ BVTV khi phát hiện ổ dịch.'],
    keywords: ['lỗ quả', 'sâu', 'phân sâu', 'đục hạt'], sourceName: 'Cục Trồng trọt và BVTV — IPHM (hướng dẫn quản lý chung)', sourceUrl: DOA_GUIDE,
  },
  {
    id: 'sau-duc-vo', name: 'Sâu đục vỏ, đục thân', group: 'Côn trùng',
    symptoms: 'Thân hoặc cành có lỗ nhỏ, mùn gỗ hay phân sâu đùn ra; cành có thể suy yếu.',
    favorableConditions: 'Cây có vỏ tổn thương hoặc vườn ít được kiểm tra.',
    generalActions: ['Đánh dấu lỗ mới và quan sát mùn gỗ.', 'Vệ sinh cành khô, tránh gây thêm vết thương.', 'Nhờ cán bộ BVTV nhận dạng loài sâu.'],
    keywords: ['lỗ thân', 'mùn gỗ', 'đục vỏ', 'đục thân'], sourceName: 'Cục Bảo vệ thực vật – Cảnh báo sâu đục vỏ sầu riêng', sourceUrl: 'https://www.ppd.gov.vn/canh-bao-svgh/bung-phat-sau-duc-vo-sau-rieng.html',
  },
  {
    id: 'vang-la-ung', name: 'Vàng lá liên quan úng nước', group: 'Sinh lý đất',
    symptoms: 'Lá vàng lan rộng, cây giảm sinh trưởng, đất quanh vùng rễ ướt lâu và thiếu thoáng khí.',
    favorableConditions: 'Mưa kéo dài, rãnh tắc hoặc tưới vượt khả năng thoát nước.',
    generalActions: ['Đo độ ẩm tại nhiều điểm quanh tán.', 'Khơi thông rãnh và theo dõi sau mưa.', 'Kiểm tra thêm rễ để loại trừ bệnh thối rễ.'],
    keywords: ['vàng lá', 'úng', 'độ ẩm cao', 'rãnh'], sourceName: 'Cục Bảo vệ thực vật – Quy trình canh tác sầu riêng an toàn', sourceUrl: PPD_GUIDE,
  },
  {
    id: 'chay-mep-man', name: 'Cháy mép lá liên quan EC cao', group: 'Sinh lý đất',
    symptoms: 'Mép và chóp lá khô cháy tương đối đồng đều; số đo EC đất hoặc nước tưới tăng.',
    favorableConditions: 'Tích muối do nước tưới, phân bón hoặc khô hạn kéo dài.',
    generalActions: ['Đo lại EC đất và kiểm tra EC nguồn nước.', 'So sánh nhiều cây và nhiều vị trí.', 'Trao đổi cán bộ khuyến nông trước khi điều chỉnh dinh dưỡng.'],
    keywords: ['cháy mép', 'cháy chóp', 'ec cao', 'mặn'], sourceName: 'CDGuard – quy tắc theo dõi EC; đối chiếu quy trình canh tác', sourceUrl: PPD_GUIDE,
  },
  {
    id: 'la-non-bien-dang', name: 'Lá non biến dạng cần kiểm tra', group: 'Sinh lý đất',
    symptoms: 'Lá non nhỏ, cong hoặc không mở đều; có thể liên quan côn trùng, dinh dưỡng hoặc điều kiện rễ.',
    favorableConditions: 'Đợt ra đọt, thời tiết bất lợi hoặc vùng rễ suy yếu.',
    generalActions: ['Chụp cả mặt trên, mặt dưới lá và toàn tán.', 'Đối chiếu lịch sử tưới/bón và số đo đất.', 'Không chẩn đoán chỉ từ một ảnh; hỏi cán bộ chuyên môn.'],
    keywords: ['lá cong', 'lá non', 'biến dạng', 'đọt'], sourceName: 'CDGuard – phiếu quan sát hiện trường; tham khảo quy trình canh tác', sourceUrl: PPD_GUIDE,
  },
];

export function normalizeVietnamese(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
}
