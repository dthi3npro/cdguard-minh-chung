import React from 'react';
import { Pill, Droplets, Calendar, Sparkles } from 'lucide-react';

interface ActionPrescriptionCardProps {
  ph: number | null | undefined;
  crs: number | null | undefined;
  treeName?: string;
}

export const ActionPrescriptionCard: React.FC<ActionPrescriptionCardProps> = ({
  ph,
  crs,
  treeName,
}) => {
  const hasPh = typeof ph === 'number' && Number.isFinite(ph);
  void crs;

  let title = 'Đơn Thuốc Chăm Sóc Cây';
  let statusText = 'Chưa có số đo đất gần đây.';
  let actionText = 'Cắm que đo đất quanh tán lá để xem cây cần bón vôi hay bón phân.';
  let waterSchedule = 'Tưới nước duy trì độ ẩm 65–75% cho gốc.';
  let badgeColor = 'bg-slate-100 text-slate-700 border-slate-200';

  if (hasPh) {
    if (ph < 5.0) {
      badgeColor = 'bg-red-50 text-red-800 border-red-200';
      title = 'Rải Vôi Khẩn Cấp Để Khóa Độc Cadimi';
      statusText = `Đất chua gắt (pH ${ph.toFixed(1)}). Độc tố Cadimi tan ồ ạt trong nước đất, rễ vừa dễ bị cháy thúi vừa hút độc thẳng lên trái sầu riêng.`;
      actionText = 'Rải 1.5 – 2.0 kg vôi nông nghiệp (hoặc vôi nung) đều quanh mép tán lá. Nhớ rải cách gốc 0.5m, tránh rải sát cổ rễ.';
      waterSchedule = 'Tưới xả nước đẫm 3 ngày liền cho vôi ngấm sâu khóa độc. Sau 7 ngày cắm que đo lại.';
    } else if (ph < 5.5) {
      badgeColor = 'bg-amber-50 text-amber-800 border-amber-200';
      title = 'Nâng Ngọt Đất Trước Đợt Bón Phân Nuôi Trái';
      statusText = `Đất hơi chua (pH ${ph.toFixed(1)}). Rễ ăn phân chậm, độc tố bắt đầu dễ ngấm. Cần nâng đất ngọt để cây đón phân nuôi quả.`;
      actionText = 'Rải 0.8 – 1.0 kg vôi dolomite hoặc tưới nước vôi trong, kết hợp bón 5–10 kg phân hữu cơ hoai mục.';
      waterSchedule = 'Tưới giữ ẩm đều 2–3 ngày/lần. Kiểm tra lại đất sau 10 ngày.';
    } else if (ph <= 6.5) {
      badgeColor = 'bg-emerald-50 text-emerald-800 border-emerald-200';
      title = 'Đất Chuẩn Ngọt Đẹp · An Tâm Nuôi Trái';
      statusText = `pH ${ph.toFixed(1)} cực chuẩn cho sầu riêng. Độc tố Cadimi bị giữ chặt dưới đất, rễ bắt phân cực mạnh.`;
      actionText = 'Tuyệt đối không cần bón vôi nữa! An tâm bón phân NPK nuôi trái lớn đều theo cữ.';
      waterSchedule = 'Duy trì tưới giữ ẩm bình thường (độ ẩm 60–70%).';
    } else {
      badgeColor = 'bg-sky-50 text-sky-800 border-sky-200';
      title = 'Đất Hơi Thừa Vôi · Ngưng Bón Vôi';
      statusText = `pH ${ph.toFixed(1)} hơi cao. Đất bị dư vôi kiềm, cây dễ bị vàng lá vì thiếu vi lượng (sắt, kẽm, bo).`;
      actionText = 'Tạm ngưng mọi loại vôi. Xịt phân bón lá bổ sung vi lượng Bo - Kẽm để cây xanh lá lại.';
      waterSchedule = 'Tưới nước xả bình thường để đất tự hồi phục.';
    }
  }

  return (
    <div className="cdg-prescription-card rounded-3xl bg-white p-4 sm:p-5 border border-slate-200 shadow-xs space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="p-2 rounded-xl bg-emerald-100 text-emerald-900">
            <Pill className="w-4 h-4" />
          </span>
          <div>
            <h4 className="font-extrabold text-sm sm:text-base text-slate-900">{title}</h4>
            <p className="text-xs text-slate-500 font-medium">
              {treeName ? `Áp dụng cho ${treeName}` : 'Dành cho vườn đang chọn'}
            </p>
          </div>
        </div>
        <span className={`text-xs font-bold px-2.5 py-1 rounded-full border ${badgeColor}`}>
          {hasPh ? `pH ${ph.toFixed(1)}` : 'Chưa đo'}
        </span>
      </div>

      <div className="grid gap-2.5 text-xs sm:text-sm pt-1">
        <div className="flex items-start gap-2.5 p-2.5 rounded-2xl bg-slate-50 border border-slate-100">
          <Sparkles className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
          <div>
            <b className="text-slate-800 block mb-0.5">Tình trạng đất:</b>
            <span className="text-slate-600 leading-relaxed">{statusText}</span>
          </div>
        </div>

        <div className="flex items-start gap-2.5 p-2.5 rounded-2xl bg-emerald-50/60 border border-emerald-100">
          <Pill className="w-4 h-4 shrink-0 text-emerald-700 mt-0.5" />
          <div>
            <b className="text-emerald-950 block mb-0.5">Việc cần làm hôm nay:</b>
            <span className="text-emerald-900 leading-relaxed font-medium">{actionText}</span>
          </div>
        </div>

        <div className="flex items-start gap-2.5 p-2.5 rounded-2xl bg-sky-50/60 border border-sky-100">
          <Droplets className="w-4 h-4 shrink-0 text-sky-700 mt-0.5" />
          <div>
            <b className="text-sky-950 block mb-0.5">Lịch tưới & theo dõi:</b>
            <span className="text-sky-900 leading-relaxed">{waterSchedule}</span>
          </div>
        </div>
      </div>

      <div className="pt-1 flex items-center justify-between text-xs text-slate-500">
        <span className="flex items-center gap-1">
          <Calendar className="w-3.5 h-3.5 text-slate-400" />
          <span>Khuyến cáo sinh thái · Nên hỏi thêm cán bộ khuyến nông</span>
        </span>
      </div>
    </div>
  );
};
