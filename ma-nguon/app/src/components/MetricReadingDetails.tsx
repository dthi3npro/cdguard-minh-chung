import React, { useEffect, useRef } from 'react';
import { X, ListChecks, TrendingUp } from 'lucide-react';
import { METRIC_VISUALS, metricAssessment, metricReference, type MetricReference, type VisualMetric } from '../config/metricVisuals';
import { ALERT_CONFIG, ruleReady } from '../alerts/config';
import {durianPhCare} from '../services/durianPhCare';

interface Props {
  metric: VisualMetric; value: number | null; scope: string;
  reference?: MetricReference | null;
  onClose: () => void; onChart: () => void; onAlerts?: () => void;
  statistic?: 'latest' | 'average';
}
type BandGuidance = { reason: string; actions: string[] };
const METRIC_GUIDANCE: Record<'moisture' | 'temp' | 'ec' | 'n' | 'p' | 'k', {
  below: BandGuidance; within: BandGuidance; above: BandGuidance; unrated: BandGuidance;
}> = {
  moisture: {
    below: {
      reason: 'Độ ẩm đất dưới khoảng 45–85% của ma trận sầu riêng. Nếu cây không ở giai đoạn xiết nước tạo mầm hoa, đất khô kéo dài dễ làm rễ tơ suy, rụng hoa/trái non và trên đất phèn có thể kích hoạt oxy hóa pyrit làm tụt pH.',
      actions: [
        'Xác nhận cây có đang trong lịch xiết nước làm bông (dải minh họa 30–45%) hay không; nếu đang nuôi đọt hoặc nuôi trái thì kiểm tra béc tưới ngay.',
        'Kiểm tra độ ẩm đất thực tế ở tầng rễ 10–20 cm dưới tán trước khi mở nước tưới vừa đủ ẩm đều.',
        'Kết hợp tủ rơm hoặc vật liệu hữu cơ sạch giữ ẩm, luôn chừa thoáng vùng cổ rễ.',
      ],
    },
    within: {
      reason: 'Độ ẩm đất nằm trong khoảng tham khảo 45–85% (dải tối ưu cho sinh trưởng và nuôi trái thường quanh 60–80%, còn khi xiết nước làm bông cần giữ 30–45%). Đảm bảo đất ẩm đều và thoát nước tốt để tránh nấm Phytophthora.',
      actions: [
        'Đối chiếu độ ẩm hiện tại với giai đoạn sinh trưởng của từng cây (ra đọt, làm bông, nuôi trái).',
        'Giữ rãnh thoát nước thông thoáng sau mưa hoặc tưới; kiểm tra mặt đất dưới tán tránh đóng váng.',
        'Đo lặp cùng góc và độ sâu để theo dõi diễn biến độ ẩm trước và sau tưới.',
      ],
    },
    above: {
      reason: 'Độ ẩm đất vượt 85% (ngưỡng cảnh báo úng nước của ma trận sầu riêng). Rễ tơ sầu riêng rất mẫn cảm thiếu oxy khi bão hòa nước kéo dài (12–48 giờ), làm suy rễ và tăng nguy cơ thối rễ, xì mủ.',
      actions: [
        'Kiểm tra ngay quanh gốc xem có nước đọng; ưu tiên khơi thông rãnh thoát nước dưới tán trước khi bón phân hay vôi.',
        'Tạm ngưng tưới tại khu vực đang ẩm bão hòa và theo dõi dấu hiệu vỏ gốc, lá non.',
        'Khi mặt đất ráo, xới phá váng nhẹ 1–3 cm dưới tán nếu đất đóng váng (tránh làm đứt rễ tơ).',
      ],
    },
    unrated: {
      reason: 'Độ ẩm phù hợp của sầu riêng thay đổi theo giai đoạn sinh trưởng (xiết nước làm bông vs nuôi đọt, nuôi trái) và khả năng thoát nước từng vườn.',
      actions: [
        'Đối chiếu độ ẩm vừa đo với giai đoạn hiện tại của cây và thực tế mặt đất dưới tán.',
        'Theo dõi cùng góc, cùng độ sâu trước và sau tưới.',
      ],
    },
  },
  temp: {
    below: {
      reason: 'Nhiệt độ đất dưới 22 °C làm chậm quá trình trao đổi chất và hút nước/dinh dưỡng của rễ tơ sầu riêng (dải sinh trưởng tối ưu của sầu riêng nhiệt đới là 24–30 °C, giới hạn tham khảo 22–32 °C).',
      actions: [
        'Kiểm tra giờ đo và độ ẩm đất: sáng sớm sau mưa lạnh nhiệt độ đất thường hạ thấp tạm thời.',
        'Tránh tưới dồn vào chiều muộn nếu nền đất đang lạnh và thoát nước chậm.',
        'Đo lặp ở cùng khung giờ trưa/sáng để xác nhận nền nhiệt vùng rễ.',
      ],
    },
    within: {
      reason: 'Nhiệt độ vùng rễ nằm trong dải tham khảo 22–32 °C (tối ưu 24–30 °C cho sinh trưởng sầu riêng). Mức nhiệt này hỗ trợ rễ tơ và hệ vi sinh vật đất hoạt động ổn định.',
      actions: [
        'Duy trì lớp che phủ hữu cơ sạch dưới tán (chừa thoáng cổ rễ) để giữ nhiệt độ đất ổn định giữa trưa nắng.',
        'So sánh các lần đo ở cùng khung giờ trong ngày và cùng độ sâu cắm đầu dò.',
        'Kết hợp theo dõi độ ẩm đất để đảm bảo vùng rễ vừa mát vừa thông thoáng.',
      ],
    },
    above: {
      reason: 'Nhiệt độ đất vượt 32 °C gây stress nhiệt cho rễ tơ tầng mặt (tập trung 0–30 cm) và khi đi kèm đất ẩm cao hoặc khô hạn dễ đẩy nhanh mất nước và làm rễ suy yếu.',
      actions: [
        'Kiểm tra độ ẩm vùng rễ và lớp tủ gốc; cân nhắc tủ rơm hoặc hữu cơ sạch dưới tán (chừa thoáng cổ rễ) để hạ nhiệt tầng mặt.',
        'Tránh để đất vừa nóng vừa khô kéo dài; chia nhỏ nhịp tưới vào sáng sớm hoặc chiều mát nếu đất khô.',
        'Kiểm tra lại độ sâu cắm đầu dò và giờ đo để tránh sai số do nắng chiếu trực tiếp.',
      ],
    },
    unrated: {
      reason: 'Nhiệt độ đất biến động theo giờ đo trong ngày, độ che phủ tán và lớp tủ gốc; dải tham khảo sầu riêng nhiệt đới thường 22–32 °C (tối ưu 24–30 °C).',
      actions: [
        'So sánh các lần đo ở cùng khung giờ trong ngày và cùng độ sâu cắm đầu dò.',
        'Kiểm tra độ ẩm và lớp tủ gốc khi đất nóng vào buổi trưa.',
      ],
    },
  },
  ec: {
    below: {
      reason: 'EC khối đất dưới 0,2 dS/m phản ánh nồng độ ion hòa tan thấp hoặc đất đang quá khô làm đầu dò tiếp xúc kém (khi đất khô hoặc EC = 0, kết quả đo các kênh dễ bị sai lệch).',
      actions: [
        'Kiểm tra xem đất lúc đo có quá khô không và đầu dò 4 kim có cắm ngập hết vào đất ẩm vừa phải hay không.',
        'Lau sạch kim đo, làm ẩm nhẹ đất nếu quá khô rồi đo đối chiếu lại cùng góc.',
        'Nếu đất đủ ẩm mà EC vẫn thấp kéo dài, đối chiếu nhật ký bón phân và tình trạng sinh trưởng lá/đọt.',
      ],
    },
    within: {
      reason: 'EC khối đất nằm trong khoảng tham khảo 0,2–1,5 dS/m (sầu riêng nhạy cảm với mặn, ngưỡng thận trọng của ma trận là ≤ 1,5 dS/m; lưu ý EC khối đầu dò khác với ECe dịch bão hòa và EC nước tưới).',
      actions: [
        'Đọc EC kèm độ ẩm đất và lịch bón phân: vừa bón phân hóa học xong EC thường tăng tạm thời.',
        'Tránh bón dồn lượng phân khoáng lớn một lần làm tăng đột biến áp suất thẩm thấu quanh rễ.',
        'Trong mùa khô hạn mặn (tháng 1–5), đo kiểm riêng EC nước tưới trước khi tưới (ngưỡng thận trọng < 0,5‰ ≈ 780 µS/cm).',
      ],
    },
    above: {
      reason: 'EC đất vượt ngưỡng tham khảo 1,5 dS/m. Sầu riêng rất nhạy cảm với mặn/tích muối; EC cao gây stress thẩm thấu, cháy chóp rễ và các ion cạnh tranh/Cl⁻ có thể làm tăng tính linh động Cadimi (Cd) trong dung dịch đất.',
      actions: [
        'Tạm hoãn bón phân NPK và đặc biệt phân chứa clo (KCl) khi EC vượt ngưỡng; kiểm tra lịch bón gần nhất.',
        'Đo riêng EC/độ mặn nước tưới (ngưng tưới nếu nước > 0,5‰ ≈ 780 µS/cm) để phân biệt nhiễm mặn từ nước hay dư phân.',
        'Nếu đã xác nhận nguồn nước ngọt sạch và rãnh thoát nước tốt, cân nhắc biện pháp rửa muối theo quy trình SOFRI.',
      ],
    },
    unrated: {
      reason: 'EC đầu dò đất phụ thuộc độ ẩm lúc đo, lịch bón phân và khác với ECe dịch bão hòa hay EC nước tưới (mốc 0,5‰ ≈ 780 µS/cm).',
      actions: [
        'Xem kèm độ ẩm đất và nhật ký bón phân; đo riêng EC nước tưới khi nghi ngờ nhiễm mặn.',
        'Mở Cảnh báo chăm sóc để đối chiếu từng cây với nền vườn.',
      ],
    },
  },
  n: {
    below: {
      reason: 'Chỉ số N · Đạm ước lượng từ đầu dò đang dưới khoảng tham khảo 30–120. Lưu ý đầu dò điện dẫn nhanh chỉ là ước lượng tham khảo (nghiên cứu Baldi và cs. 2026 ghi nhận R² = 0,05–0,24 so với phân tích phòng thí nghiệm), đồng thời độ ẩm thấp hoặc EC thấp cũng có thể làm số đọc N tụt theo.',
      actions: [
        'Quan sát lá già/cơi đọt thực tế và đối chiếu nhật ký bón hữu cơ, phân đạm gần nhất thay vì chỉ nhìn một số đọc đầu dò.',
        'Nếu cây ra đọt hoặc phục hồi sau thu hoạch cần bổ sung đạm, ưu tiên hữu cơ hoai kết hợp axit humic và chia nhỏ lần bón (tránh bón dồn đạm amoni làm chua đất).',
        'Khi cần chỉnh công thức phân cho cả vườn, đối chiếu phân tích đất hoặc lá (DRIS) với cán bộ kỹ thuật.',
      ],
    },
    within: {
      reason: 'Chỉ số N · Đạm ước lượng nằm trong khoảng tham khảo 30–120 (hỗ trợ theo dõi xu hướng sinh trưởng thân, lá). Do chỉ số N từ đầu dò 7-trong-1 chịu ảnh hưởng bởi EC và độ ẩm đất (R² = 0,05–0,24 theo Baldi và cs. 2026), cần đối chiếu thêm giai đoạn cây và phân tích mẫu khi quyết định liều.',
      actions: [
        'Đối chiếu với giai đoạn cây: giai đoạn xiết nước/ra hoa hạn chế đạm để tránh đi đọt cạnh tranh bông; giai đoạn kiến thiết và phục hồi ưu tiên hữu cơ sạch.',
        'Theo dõi cùng góc, cùng độ ẩm để so sánh xu hướng trước và sau các đợt bón.',
        'Không dùng con số đầu dò này để tự tính liều phân hóa học.',
      ],
    },
    above: {
      reason: 'Chỉ số N · Đạm ước lượng vượt khoảng tham khảo 30–120 (hoặc EC đất đang cao khiến đầu dò điện dẫn đọc tăng theo, theo Baldi và cs. 2026). Dư đạm hóa học dễ làm cây đi đọt mạnh gây rụng bông/trái non, tăng nhạy cảm sâu bệnh và bón dồn gốc amoni có thể làm tụt pH đất.',
      actions: [
        'Kiểm tra nhật ký bón phân gần nhất và chỉ số EC đất; tạm ngưng bổ sung đạm hóa học nếu cây đang làm bông hoặc nuôi trái non.',
        'Đảm bảo thoát nước và giữ hữu cơ hoai ổn định vùng rễ thay vì bón dồn phân khoáng.',
        'Nếu nghi ngờ mất cân đối dinh dưỡng, gửi mẫu lá/đất phân tích theo chuẩn DRIS trước khi điều chỉnh.',
      ],
    },
    unrated: {
      reason: 'Số N · Đạm từ đầu dò điện dẫn nhanh chỉ mang tính ước lượng tham khảo (R² = 0,05–0,24 theo Baldi và cs. 2026), dùng để theo dõi xu hướng và đối chiếu nhật ký bón phân.',
      actions: [
        'Đối chiếu nhật ký bón hữu cơ/đạm và biểu hiện đọt lá theo giai đoạn cây.',
        'Xác nhận bằng phân tích đất hoặc lá trước khi đổi liều phân.',
      ],
    },
  },
  p: {
    below: {
      reason: 'Chỉ số P · Lân ước lượng từ đầu dò đang dưới khoảng tham khảo 10–60. Trên đất phèn chua (pH < 5,5), lân dễ bị sắt và nhôm cố định thành dạng khó tiêu; đồng thời đầu dò nhanh chỉ là ước lượng tham khảo (R² = 0,05–0,24 theo Baldi và cs. 2026).',
      actions: [
        'Kiểm tra pH đất trước: cải tạo pH về 5,5–6,5 bằng vôi phù hợp và hữu cơ hoai giúp tăng lân dễ tiêu tự nhiên (Ngô Phương Ngọc và cs. 2026).',
        'Nếu cần bổ sung lân, rà nguồn sản phẩm và chứng nhận kiểm soát Cadimi (Cd) vì phân lân khoáng kém chất lượng có thể đưa thêm Cd vào vùng rễ (NSW DPI).',
        'Đối chiếu phân tích đất/lá trước khi chọn loại và lượng phân lân.',
      ],
    },
    within: {
      reason: 'Chỉ số P · Lân ước lượng nằm trong khoảng tham khảo 10–60 (lân hỗ trợ phát triển bộ rễ và phân hóa mầm hoa). Do đầu dò nhanh chỉ cho ước lượng tham khảo (R² = 0,05–0,24 theo Baldi và cs. 2026), không suy trực tiếp thành lượng lân hữu hiệu phòng thí nghiệm.',
      actions: [
        'Giữ pH đất trong ngưỡng 5,5–6,5 để hạn chế lân bị keo đất chua giữ chặt.',
        'Kiểm soát bao bì, lô phân lân đang dùng nhằm tránh tích lũy Cd và dư lân như cảnh báo tại các vườn ĐBSCL (Thai và cs. 2025).',
        'Theo dõi cùng góc đo và nhật ký bón giữa các giai đoạn.',
      ],
    },
    above: {
      reason: 'Chỉ số P · Lân ước lượng vượt khoảng tham khảo 10–60 (hoặc tăng kèm EC sau bón phân). Khảo sát tại ĐBSCL (Thai và cs. 2025) ghi nhận nhiều vườn sầu riêng có xu hướng tích lũy lân cao do bón dư lân vô cơ; bón thừa lân có thể gây đối kháng kẽm (Zn) và đưa thêm tạp chất Cd nếu nguồn lân chưa kiểm soát.',
      actions: [
        'Rà lại lịch sử bón DAP, MAP, super lân; tạm ngưng bổ sung lân vô cơ khi chưa có kết quả phân tích đất xác nhận thiếu.',
        'Kiểm tra thông tin kiểm soát Cd của nguồn phân lân đang dùng và quan sát lá non để phát hiện dấu hiệu thiếu vi lượng Zn.',
        'Ưu tiên hữu cơ hoai và giữ pH ổn định thay vì tăng liều lân khoáng.',
      ],
    },
    unrated: {
      reason: 'Số P · Lân từ đầu dò điện dẫn nhanh chỉ mang tính ước lượng tham khảo (R² = 0,05–0,24 theo Baldi và cs. 2026), cần gắn với pH đất và kiểm soát nguồn Cd của phân lân.',
      actions: [
        'Kiểm tra pH đất và nhật ký bón phân lân gần nhất.',
        'Xác nhận bằng phân tích đất/lá trước khi bón thêm lân.',
      ],
    },
  },
  k: {
    below: {
      reason: 'Chỉ số K · Kali ước lượng từ đầu dò đang dưới khoảng tham khảo 60–200. Kali hỗ trợ vận chuyển đường, chất khô và giảm rối loạn sinh lý trái sầu riêng (Le Van Dang và cs. 2025), tuy nhiên số đầu dò nhanh chỉ mang tính ước lượng tham khảo (R² = 0,05–0,24 theo Baldi và cs. 2026).',
      actions: [
        'Đối chiếu giai đoạn cây (nuôi trái, lên cơm cần nhu cầu K/Ca cân đối theo chuẩn DRIS) và kết quả đất/lá trước khi bón bổ sung.',
        'Trên đất chua hoặc có CRS cao, hạn chế dùng KCl vì ion Cl⁻ làm tăng tính linh động Cd (Hussain 2022; Acosta 2011); trao đổi kỹ sư chọn nguồn kali ít clo (như K₂SO₄/SOP).',
        'Kết hợp hữu cơ hoai để tăng khả năng giữ cation K⁺ trong vùng rễ.',
      ],
    },
    within: {
      reason: 'Chỉ số K · Kali ước lượng nằm trong khoảng tham khảo 60–200. Mức này hỗ trợ theo dõi cân đối K–Ca–Mg cho cây sầu riêng; lưu ý đây vẫn là ước lượng tham khảo từ đầu dò (R² = 0,05–0,24 theo Baldi và cs. 2026) và biến động cùng EC.',
      actions: [
        'Theo dõi cân đối K với Ca và Mg theo giai đoạn nuôi trái để hạn chế sượng/rối loạn sinh lý trái.',
        'Khi bón kali trên đất có nguy cơ Cd hoặc EC tăng, ưu tiên nguồn ít clo (SOP) theo tư vấn kỹ thuật.',
        'Ghi lại loại phân, ngày bón và đo lặp cùng điều kiện ẩm.',
      ],
    },
    above: {
      reason: 'Chỉ số K · Kali ước lượng vượt khoảng tham khảo 60–200 (hoặc EC đang cao khiến tín hiệu đầu dò tăng theo). Kali quá cao có thể gây cạnh tranh hấp thu Canxi (Ca²⁺) và Magie (Mg²⁺), đồng thời nếu bón KCl nhiều sẽ tăng EC và ion Cl⁻ làm tăng Cd linh động (Acosta 2011; Hussain 2022).',
      actions: [
        'Tạm ngưng bón thêm phân kali (nhất là KCl) và kiểm tra ngay chỉ số EC đất cùng nhật ký bón gần đây.',
        'Theo dõi cân đối Ca/Mg và dấu hiệu cháy mép lá, rối loạn cơm trái để trao đổi với cán bộ kỹ thuật.',
        'Nếu EC đất vượt ngưỡng, ưu tiên kiểm tra nước tưới và thoát nước trước khi điều chỉnh dinh dưỡng.',
      ],
    },
    unrated: {
      reason: 'Số K · Kali từ đầu dò điện dẫn nhanh chỉ mang tính ước lượng tham khảo (R² = 0,05–0,24 theo Baldi và cs. 2026), không thay thế phân tích đất/lá.',
      actions: [
        'Đối chiếu giai đoạn nuôi trái, chỉ số EC và nhật ký bón KCl/SOP.',
        'Xác nhận bằng phân tích mẫu trước khi thay đổi công thức phân.',
      ],
    },
  },
};

export function MetricReadingDetails({ metric, value, scope, reference = null, onClose, onChart, onAlerts,statistic='average' }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const effectiveReference = reference ?? metricReference(metric);
  const assessment = metricAssessment(metric, value, effectiveReference);
  const info = METRIC_VISUALS[metric];
  const phCare=metric==='ph'&&effectiveReference?durianPhCare(value):null;
  const rule = metric === 'ph' && effectiveReference ? ALERT_CONFIG.rules.find(item => item.id === (assessment.kind === 'below' ? 'PH_CHUA' : assessment.kind === 'above' ? 'PH_DU_VOI' : '')) : undefined;
  const metricGuide = metric === 'moisture' || metric === 'temp' || metric === 'ec' || metric === 'n' || metric === 'p' || metric === 'k' ? METRIC_GUIDANCE[metric] : null;
  const bandGuide = metricGuide
    ? metricGuide[assessment.kind === 'below' || assessment.kind === 'above' || assessment.kind === 'within' ? assessment.kind : 'unrated']
    : null;
  const sources = effectiveReference?.sources?.length ? effectiveReference.sources : (metricReference(metric)?.sources ?? []);
  const actions = phCare?phCare.actions:rule && ruleReady(rule) ? rule.actions : assessment.kind === 'missing'
    ? ['Đo và lưu số liệu cho đúng cây, hoặc chọn khoảng thời gian có số đo.']
    : bandGuide ? bandGuide.actions
      : ['Theo dõi từng cây và các lần đo trong điều kiện tương tự.', 'Kiểm tra lại đầu dò và tình trạng thực tế trước khi thay đổi cách chăm sóc.'];
  const reason = phCare?phCare.reason:assessment.kind === 'missing'
    ? 'Chưa có số liệu hợp lệ trong bộ lọc đang chọn.'
    : bandGuide ? bandGuide.reason
      : assessment.kind === 'above' ? 'Giá trị đang xem cao hơn mốc tham khảo.'
        : assessment.kind === 'below' ? 'Giá trị đang xem thấp hơn mốc tham khảo.'
          : assessment.kind === 'within' ? 'Giá trị đang xem nằm trong khoảng tham khảo, chưa đại diện cho mọi cây và mọi lần đo.'
            : 'App dùng số liệu này để theo dõi diễn biến theo từng cây và nền riêng của vườn.';
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    try { dialog.current?.showModal(); } catch { dialog.current?.setAttribute('open', ''); }
    return () => { previous?.focus(); };
  }, []);
  const format = (number: number) => number.toLocaleString('vi-VN', { maximumFractionDigits: metric === 'ec' ? 3 : 2 });
  return <dialog ref={dialog} onCancel={event => { event.preventDefault(); onClose(); }} className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%_-_24px)] max-w-md overflow-y-auto rounded-3xl border border-slate-200 bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/50" aria-labelledby="metric-detail-title">
    <header className="flex items-center gap-3 border-b p-4"><h2 id="metric-detail-title" className="flex-1 text-xl font-extrabold">{info.label}</h2><button autoFocus type="button" onClick={onClose} aria-label="Đóng chi tiết chỉ số" className="grid h-11 w-11 place-items-center rounded-full bg-slate-100"><X size={22} /></button></header>
    <div className="space-y-4 p-4"><div className="rounded-2xl p-4" style={{ backgroundColor: assessment.tint, color: assessment.color }}><strong className="block text-lg">{assessment.symbol} {assessment.label}</strong><p className="mt-2 text-3xl font-extrabold">{value != null && Number.isFinite(value) ? format(value) : '—'} <small className="text-sm font-semibold">{info.unit || (value != null ? 'chưa rõ đơn vị' : '')}</small></p>{effectiveReference && <p className="mt-2 text-sm">Khoảng tham khảo: {format(effectiveReference.min)}–{format(effectiveReference.max)}{info.unit && info.unit !== 'pH' ? ` ${info.unit}` : ''}</p>}</div>
      <p className="text-sm text-slate-600">{scope} · {statistic==='latest'?'lần đo gần nhất đã lưu':'trung bình trong bộ lọc'}</p>
      <section><h3 className="font-bold">Vì sao?</h3><p className="mt-2 text-sm leading-relaxed text-slate-700">{reason}</p></section>
      <section><h3 className="flex items-center gap-2 font-bold"><ListChecks size={20} />Việc nên làm</h3><ol className="mt-2 space-y-2">{actions.map((action, i) => <li key={action} className="flex gap-2 rounded-xl bg-slate-50 p-3 text-sm"><b>{i + 1}.</b><span>{action}</span></li>)}</ol></section>
      {sources.map(source => source.url && <a key={source.id} href={source.url} target="_blank" rel="noreferrer" className="block text-sm text-emerald-900 underline">Nguồn: {source.name}</a>)}
      <p className="text-xs text-slate-600">Mức tham khảo không xác nhận an toàn cadimi. Chưa tự tính liều phân/vôi; nên hỏi cán bộ khuyến nông.</p>
      {onAlerts && <button type="button" onClick={onAlerts} className="cdg-primary-button w-full">Cảnh báo & hướng xử lý theo cây</button>}
      <button type="button" onClick={onChart} className="cdg-secondary-button w-full"><TrendingUp size={19} />Xem biểu đồ lịch sử</button>
    </div>
  </dialog>;
}
