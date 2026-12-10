import { soilTextureLabel } from '../config/soilParams';
import { limingSummary } from './gardenLiming';
import type { SoilMetricValues, SoilRuleAnalysis } from './soilRuleAnalysis';

const dateTime = (value: number) => new Date(value).toLocaleString('vi-VN');
const signed = (value: number, digits: number) => `${value > 0 ? '+' : ''}${value.toFixed(digits)}`;
export const soilStorageLabel = (origin?: SoilRuleAnalysis['latestOrigin']) =>
  origin === 'Firebase' ? 'đọc từ Firebase' : origin === 'Thiết bị này' ? 'lưu trên thiết bị này' : 'trong lịch sử vườn';

export function formatSoilSource(soil: SoilRuleAnalysis): string {
  const kind = soil.dataKind === 'đo bằng thiết bị' ? 'mẫu đo bằng thiết bị'
    : soil.dataKind === 'ghi chép hiện trường' ? 'mẫu ghi chép hiện trường'
      : soil.dataKind === 'mô phỏng' ? 'mẫu mô phỏng' : 'bản ghi cũ';
  return `${soil.sampleCount} ${kind}, ${soilStorageLabel(soil.latestOrigin)}`;
}
const range = (soil: SoilRuleAnalysis, key: keyof SoilMetricValues, digits: number) => {
  const stats = soil.statistics;
  return stats ? `; trong ${soil.sampleCount} mẫu: ${stats.min[key].toFixed(digits)}–${stats.max[key].toFixed(digits)}, trung vị ${stats.median[key].toFixed(digits)}` : '';
};

/** Descriptive evidence for chat. Rule thresholds here explain CRS, not crop suitability. */
export function formatSoilInsight(soil: SoilRuleAnalysis): string {
  if (!soil.hasData || !soil.current) return '**Số đo:** Chưa có mẫu hợp lệ trong đúng phạm vi đang hỏi. Cần chọn cây, đo bằng thiết bị và lưu kết quả trước khi đánh giá điều kiện đất.';
  const current = soil.current;
  const ageNote = soil.stale ? 'Mẫu gần nhất đã quá 7 ngày; nên đo mới trước khi quyết định xử lý.' : 'Dùng ngày đo ghi trong dữ liệu, không xem đây là phép đo trực tiếp lúc hỏi.';
  const origin = formatSoilSource(soil);
  const quality = soil.excludedCount ? ` ${soil.excludedCount} bản ghi thiếu hợp lệ hoặc trùng mã đã bị loại.` : '';
  const window = soil.statistics ? `${dateTime(soil.statistics.firstMeasuredAt)} → ${dateTime(soil.latestMeasuredAt!)}` : dateTime(soil.latestMeasuredAt!);
  const comparison = soil.recentComparison;
  const model = soil.phIndex?.analysis;
  const crs = model?.crsRaw == null ? 'chưa có số liệu: cần pH, nguồn và thời điểm của lần đo.'
    : `${model.crsRaw.toFixed(2)} · mô hình ${model.version}. Cd linh động dự đoán ${model.cPred!.toFixed(4)} µg/kg (dự đoán). ${model.reasons.join(' ')} Phân mức minh họa, không phải ngưỡng an toàn; chưa kiểm định độc lập.`;
  const changes = comparison
    ? `**So với 3 mẫu trước của cùng cây:** Trung vị 3 mẫu gần nhất trừ trung vị 3 mẫu trước: pH ${signed(comparison.delta.ph, 2)}, EC ${signed(comparison.delta.ec, 2)} dS/m, ẩm ${signed(comparison.delta.moisture, 1)} điểm %, nhiệt ${signed(comparison.delta.temperature, 1)}°C. Nhóm trước đo ${dateTime(comparison.earlierFrom)}–${dateTime(comparison.earlierTo)}. Đây là chênh lệch quan sát; cần xác nhận cùng vị trí, độ sâu và cách đo trước khi gọi là xu hướng.\n\n`
    : soil.scope?.treeId
      ? '**So sánh theo thời gian:** Cần ít nhất 6 mẫu hợp lệ của đúng cây để đối chiếu hai nhóm; hiện chưa đủ.\n\n'
      : '**So sánh theo thời gian:** Các mẫu toàn vườn có thể thuộc nhiều cây/vị trí; chọn một cây để phân tích thay đổi của cây đó.\n\n';
  return `**Dữ liệu dùng để phân tích:** ${origin}, từ ${window}. ${ageNote}${quality}`
    + (soil.dataKind === 'chưa rõ nguồn' ? ' Bản ghi cũ chưa gắn nhãn phương pháp đo; xem lại nhật ký trước khi quyết định xử lý.' : '')
    + `\n\n`
    + `**Đọc từng chỉ số:**\n`
    + `• pH ${current.ph.toFixed(2)}${range(soil, 'ph', 2)}. Chờ ngưỡng có nguồn để phân mức; không tự suy ra pH hiệu chỉnh.\n`
    + `• EC đầu dò ${current.ec.toFixed(3)} dS/m${range(soil, 'ec', 3)}. Dùng theo dõi, không tham gia CRS mới. Không dùng chung ngưỡng với ECe hoặc EC nước tưới.\n`
    + `• Ẩm đầu dò ${current.moisture.toFixed(1)}%${range(soil, 'moisture', 1)}. Cần đối chiếu hiện trạng và hiệu chuẩn trước khi quyết định tưới; không tham gia CRS mới.\n`
    + `• Nhiệt độ đất ${current.temperature.toFixed(1)}°C${range(soil, 'temperature', 1)}. Đây là bối cảnh lúc đo; không tự xác định bệnh hay nhu cầu xử lý.\n\n`
    + `**CRS theo pH:** ${crs} Sa cấu/vôi là metadata. Không dùng EC, ẩm, nhiệt hoặc N/P/K để tạo điểm thay thế. Điểm cũ chỉ giữ trong lịch sử.\n`
    + `**Thông tin đã nhập:** Sa cấu ${soilTextureLabel(soil.phIndex?.soilTexture)}; ${limingSummary(soil.phIndex?.limingHistory)}. Đây là thông tin ghi nhận, chưa xác định mức thay đổi pH.\n\n`
    + changes
    + '**Kiểm tra tiếp:** Đo lại đúng cây, vị trí, độ sâu và điều kiện tương tự; ghi nước tưới, lần bón phân gần nhất và biểu hiện lá/rễ. Nếu cần xác nhận Cadmium, gửi mẫu xét nghiệm phù hợp.';
}
