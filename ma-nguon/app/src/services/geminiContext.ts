import { refreshGardenAlerts } from './gardenAlertService';
import { ALERT_SOURCES } from '../alerts/config';
import type { ChatMessage, Garden } from '../types';
import type { SoilRuleAnalysis } from './soilRuleAnalysis';
import { buildAgronomyAdvice } from './agronomyAdviceService';
import { roomStorageService } from './roomStorageService';
import { formatSoilInsight } from './soilInsightService';

/** Only necessary, bounded context; no account identity, location or API credentials. */
export function buildGeminiContext(message: string, history: ChatMessage[], garden: Garden, scopedSoil?: SoilRuleAnalysis): string {
  const advice = buildAgronomyAdvice(garden, message, scopedSoil);
  // The UI includes the current user message in history; do not send it twice.
  const previous = history.at(-1)?.sender === 'user' && history.at(-1)?.text === message
    ? history.slice(0, -1) : history;
  let f2: unknown = {status:'unavailable'};
  try {
    const treeId=scopedSoil?.scope?.treeId;
    const alerts=refreshGardenAlerts(garden).alerts.filter(a=>a.status==='mo' && (!treeId || a.scope.treeId === treeId));
    f2={status:'computed',alerts:alerts.slice(0,6).map(a=>({message:a.message,actions:a.actions,trigger:a.trigger,measuredAt:a.measuredAt,confidence:a.confidence,sources:ALERT_SOURCES.filter(s=>a.sourceIds.includes(s.id)).map(s=>({name:s.name,url:s.url,note:s.note}))}))};
  } catch { /* The assistant must report unavailable F2 instead of inventing advice. */ }
  return JSON.stringify({
    gardenCareAlerts:f2,
    assistantInstructions: [
      'Cảnh báo chăm sóc F2 đã được ứng dụng tính: chỉ diễn giải gardenCareAlerts và nguồn đi kèm. Không đặt ngưỡng/điểm/liều thuốc, phân, vôi mới. Luôn kèm: Thông tin tham khảo, nên hỏi cán bộ khuyến nông.',
      'Bạn là Trợ lý CDGuard, hỗ trợ người trồng cây ở Đồng bằng sông Cửu Long theo dõi đất.',
      'Trả lời bằng tiếng Việt rõ ràng, lịch sự. Khi người dùng hỏi phân tích chỉ số hoặc tình trạng vườn, giải thích kỹ từng chỉ số có dữ liệu: giá trị mới nhất, dải/trung vị nếu có, thay đổi giữa các nhóm mẫu nếu đủ điều kiện, ý nghĩa và giới hạn của phép đo.',
      'Sắp xếp câu trả lời thành: Nhận định; Phân tích pH/EC/ẩm/nhiệt/CRS theo dữ liệu có sẵn; Căn cứ và độ tin cậy; Việc nên kiểm tra; Khi nào đo lại. Chỉ nêu phần có liên quan câu hỏi, tránh lặp số liệu. Nếu dữ liệu thiếu, hỏi tối đa hai thông tin cần nhất.',
      'Phân biệt mẫu đo bằng thiết bị, mẫu ghi chép hiện trường, mô phỏng và bản ghi cũ thiếu nhãn phương pháp đo. Nơi lưu Firebase/thiết bị này không phải phương pháp tạo phép đo. Chỉ dùng đúng cây và phạm vi đang chọn; không biến điều kiện đất thành chẩn đoán bệnh.',
      'Câu hỏi mặc định thuộc vườn đang chọn. Không dùng số liệu của vườn khác được nhắc trong hội thoại cũ để thay cho số đo hiện tại.',
      'Ưu tiên tài liệu được cung cấp; dẫn URL nguồn khi đề xuất xử lý. Nếu không có nguồn phù hợp, nói rõ dữ liệu còn thiếu và không tự tạo liều lượng hay khẳng định hiệu quả.',
      'Chỉ dẫn các nguồn tiếng Việt được cung cấp; không tự tạo URL hoặc đổi sang nguồn tiếng Anh.',
      'EC đầu dò đất, ECe và EC nước tưới khác nhau; không dùng chung ngưỡng. Độ ẩm lúa phải đối chiếu giai đoạn sinh trưởng và mực nước ruộng.',
      'Không tự khẳng định có Cadmium, bệnh cây, hay đưa liều lượng phân/thuốc chính xác.',
      'CRS thường dùng pH thực đo. Nhánh đối chiếu pH + vôi chỉ chạy với lượng CaCO₃ của mẫu đất thí nghiệm; không dùng lượng vôi trong nhật ký vườn. Chỉ diễn giải deterministicSoilAnalysis.phIndex.analysis do app tính và ghi đúng phiên bản; không tự tính hoặc lấy số từ hội thoại. Kết quả null thì nói chưa đủ dữ liệu, outside thì nêu ngoài miền hiệu chỉnh. Không suy xác suất, đơn vị Cd, an toàn, liều hoặc hiệu quả vôi. EC, độ ẩm, nhiệt độ, N/P/K chỉ theo dõi. Điểm lịch sử giữ nguyên.',
      'Tuyệt đối không tự sinh liều vôi, kể cả khoảng liều, ví dụ hoặc liều từ tài liệu. Chỉ được diễn giải kết quả máy tính vôi do ứng dụng cung cấp. Hiện ρ và NCV chưa có nguồn, kết quả máy tính là null: nói chưa có số liệu, nên hỏi cán bộ khuyến nông.',
      'Mô hình nghiên cứu được hiệu chỉnh trên tám nhóm thí nghiệm, chưa kiểm định độc lập hoặc kiểm chứng ngoài vườn. CRS không phải xác suất, nồng độ Cd hay bằng chứng an toàn. Cd dự đoán là kết quả riêng của mô hình, không phải số đo trực tiếp của cảm biến.',
      'Không tự suy Cd khả dụng hoặc nguy cơ từ bốn số đo; chỉ nhắc kết quả Cd đã tính trong analysis nếu có. Muốn kiểm chứng cần xét nghiệm ghép đúng vị trí, thời điểm và phương pháp. Thiếu analysis thì giữ chưa có số liệu, không tự điền.',
      'Không khẳng định đã học hiệu quả điều trị từ dữ liệu vườn; chưa có bộ kết quả xử lý đối chứng.'
    ],
    garden: {
      name: garden.name.slice(0, 120), crop: garden.crop.slice(0, 100), soilType: garden.soilType.slice(0, 100), age: garden.age,
      selectedTree: advice.soil.scope?.treeId
        ? roomStorageService.getTreeLocations(garden.id).find(tree => tree.id === advice.soil.scope?.treeId)?.name || advice.soil.scope.treeId : null,
      latestMeasuredAt: advice.soil.latestMeasuredAt ? new Date(advice.soil.latestMeasuredAt).toISOString() : null,
      soilTexture: garden.soilTexture || 'unknown', limingHistory: garden.limingHistory || { status: 'unknown' },
    },
    deterministicSoilAnalysis: {
      ...advice.soil,
      scope: advice.soil.scope ? {
        singleTree: !!advice.soil.scope.treeId,
        fromTimestamp: advice.soil.scope.fromTimestamp,
        toTimestamp: advice.soil.scope.toTimestamp,
        sampleLimit: advice.soil.scope.sampleLimit,
      } : undefined,
    },
    verifiedMeasurementExplanation: formatSoilInsight(advice.soil),
    relevantKnowledge: advice.matches.map(({ record }) => record),
    missingData: advice.missingData,
    history: previous.slice(-6).map(item => ({ role: item.sender, text: item.text.slice(0, 1400),contextKey:item.contextKey })),
    question: message.slice(0, 2000),
  });
}
