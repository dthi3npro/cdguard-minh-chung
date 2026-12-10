import React from 'react';
import { Shield, AlertTriangle, CheckCircle2, AlertCircle, Radio, Sparkles } from 'lucide-react';

interface HeroCRSGaugeProps {
  score: number | null;
  ph: number | null | undefined;
  crop?: string;
  scopeLabel?: string;
  onMeasure?: () => void;
  onOpenDetails?: () => void;
}

export const HeroCRSGauge: React.FC<HeroCRSGaugeProps> = ({
  score,
  ph,
  scopeLabel,
  onMeasure,
  onOpenDetails,
}) => {
  const hasScore = typeof score === 'number' && Number.isFinite(score);
  const clampedScore = hasScore ? Math.max(0, Math.min(100, score)) : 0;
  
  // Angle: -90 deg (left/0) to +90 deg (right/100) -> 180 deg span
  const needleAngle = hasScore ? (clampedScore / 100) * 180 - 90 : -90;

  // Determine Level & Palette
  let levelColor = '#64748b'; // slate-500
  let levelBg = '#f1f5f9';    // slate-100
  let levelBorder = '#cbd5e1';// slate-300
  let levelLabel = 'Chưa cắm que đo';
  let levelDesc = 'Cắm que đo quanh tán lá để kiểm tra cây có bị ngấm độc Cadimi không';
  let icon = <Shield className="w-5 h-5 text-slate-500" />;

  if (hasScore) {
    if (clampedScore < 25) {
      levelColor = '#15803d'; // green-700
      levelBg = '#f0fdf4';    // green-50
      levelBorder = '#86efac';// green-300
      levelLabel = 'VÙNG AN TOÀN XUẤT KHẨU';
      levelDesc = ph != null && ph >= 5.5
        ? `Đất ngọt (pH ${ph.toFixed(1)}) · Độc tố bị khóa chặt dưới đất, rễ không hút được. Trái sạch an toàn!`
        : 'Chỉ số an toàn · Đất giữ độc tố tốt, rễ không hút được Cadimi';
      icon = <CheckCircle2 className="w-5 h-5 text-emerald-600" />;
    } else if (clampedScore < 50) {
      levelColor = '#a16207'; // yellow-700
      levelBg = '#fefce8';    // yellow-50
      levelBorder = '#fde047';// yellow-300
      levelLabel = 'CẢNH BÁO NHẸ · ĐẤT HƠI CHUA';
      levelDesc = ph != null 
        ? `pH ${ph.toFixed(1)} · Đất hơi chua, Cadimi bắt đầu dễ tan. Nên bón vôi nhẹ nâng đất trước khi nuôi trái`
        : 'Chỉ số trung bình · Cần theo dõi để tránh đất chua làm tan độc tố';
      icon = <AlertCircle className="w-5 h-5 text-amber-600" />;
    } else if (clampedScore < 75) {
      levelColor = '#c2410c'; // orange-700
      levelBg = '#fff7ed';    // orange-50
      levelBorder = '#fdba74';// orange-300
      levelLabel = 'NGUY CƠ CAO · CADIMI DỄ TAN VÀO RỄ';
      levelDesc = ph != null
        ? `pH ${ph.toFixed(1)} · Đất chua làm Cadimi tan ra nước, rễ hút lên trái! Cần bón vôi hạ chua ngay`
        : 'Chỉ số cao · Nguy cơ cây hút độc tố, nên bón vôi hạ chua khẩn cấp';
      icon = <AlertTriangle className="w-5 h-5 text-orange-600" />;
    } else {
      levelColor = '#b91c1c'; // red-700
      levelBg = '#fef2f2';    // red-50
      levelBorder = '#fca5a5';// red-300
      levelLabel = 'BÁO ĐỘNG ĐỎ · CÂY DỄ NHIỄM ĐỘC NẶNG';
      levelDesc = ph != null
        ? `pH ${ph.toFixed(1)} (Quá chua!) · Cadimi tan ồ ạt ngấm vào quả! Cần rải vôi khẩn cấp để khóa độc, cứu trái`
        : 'Chỉ số rất cao · Cây đang hút độc mạnh, ưu tiên hàng đầu là rải vôi cứu vườn';
      icon = <AlertTriangle className="w-5 h-5 text-red-600" />;
    }
  }

  return (
    <div 
      className="cdg-hero-crs-card rounded-3xl p-5 shadow-sm border transition-all duration-300 relative overflow-hidden"
      style={{ backgroundColor: levelBg, borderColor: levelBorder }}
      data-guide="hero-crs-gauge"
    >
      {/* Scope header */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700">
          <Shield className="w-4 h-4 text-emerald-800" />
          <span>CRS (Dự đoán độ linh động Cadimi)</span>
        </div>
        <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-white/80 border border-slate-200 text-slate-600">
          {scopeLabel || 'Toàn vườn'}
        </span>
      </div>

      {/* Speedometer Gauge SVG (Half-circle 180 deg) */}
      <div className="relative flex flex-col items-center justify-center my-1">
        <svg viewBox="0 0 240 135" className="w-64 max-w-full drop-shadow-xs">
          <defs>
            {/* Gradient along the 180 deg arch */}
            <linearGradient id="gaugeGradient" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#16a34a" />   {/* Green */}
              <stop offset="35%" stopColor="#eab308" />  {/* Yellow */}
              <stop offset="70%" stopColor="#f97316" />  {/* Orange */}
              <stop offset="100%" stopColor="#dc2626" /> {/* Red */}
            </linearGradient>
          </defs>

          {/* Background Arch Track */}
          {hasScore ? (
            <path
              d="M 30 120 A 90 90 0 0 1 210 120"
              fill="none"
              stroke="url(#gaugeGradient)"
              strokeWidth="22"
              strokeLinecap="round"
            />
          ) : (
            <path
              d="M 30 120 A 90 90 0 0 1 210 120"
              fill="none"
              stroke="#cbd5e1"
              strokeWidth="20"
              strokeDasharray="8 6"
              strokeLinecap="round"
            />
          )}

          {/* Tick marks and numbers */}
          <text x="26" y="133" fontSize="10" fill="#64748b" fontWeight="bold">0</text>
          <text x="65" y="55" fontSize="9" fill="#15803d" fontWeight="bold">25</text>
          <text x="120" y="32" fontSize="10" fill="#ca8a04" fontWeight="bold" textAnchor="middle">50</text>
          <text x="175" y="55" fontSize="9" fill="#ea580c" fontWeight="bold">75</text>
          <text x="214" y="133" fontSize="10" fill="#dc2626" fontWeight="bold">100</text>

          {/* Needle Indicator */}
          {hasScore ? (
            <g transform={`rotate(${needleAngle}, 120, 120)`} className="transition-transform duration-700 ease-out">
              {/* Needle Polygon */}
              <polygon points="116,120 120,38 124,120" fill="#0f172a" />
              <circle cx="120" cy="120" r="10" fill="#0f172a" />
              <circle cx="120" cy="120" r="4" fill="#ffffff" />
            </g>
          ) : (
            /* Standby sleep indicator */
            <circle cx="120" cy="120" r="7" fill="#94a3b8" />
          )}
        </svg>

        {/* Center Display Badge */}
        <div className="mt-[-28px] text-center z-10">
          <div className="flex items-baseline justify-center gap-1">
            <span className="text-4xl sm:text-5xl font-black tracking-tight text-slate-900">
              {hasScore ? clampedScore.toFixed(1) : '—'}
            </span>
            <span className="text-xs font-bold text-slate-500">/ 100</span>
          </div>
        </div>
      </div>

      {/* Status Banner */}
      <div 
        className="mt-3 px-4 py-2.5 rounded-2xl flex items-center gap-2.5 shadow-2xs border bg-white/95"
        style={{ borderColor: levelBorder }}
      >
        <span className="shrink-0">{icon}</span>
        <div className="min-w-0 flex-1">
          <p className="text-xs sm:text-sm font-black tracking-wide" style={{ color: levelColor }}>
            {levelLabel}
          </p>
          <p className="text-xs text-slate-600 font-medium leading-snug mt-0.5">
            {levelDesc}
          </p>
        </div>
      </div>

      {/* Action Footers */}
      <div className="mt-3.5 flex items-center justify-between gap-2 pt-2 border-t border-black/5">
        {!hasScore && onMeasure ? (
          <button
            type="button"
            onClick={onMeasure}
            className="flex-1 min-h-12 rounded-2xl bg-emerald-900 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-sm hover:bg-emerald-800 active:scale-98 transition-transform"
          >
            <Radio className="w-4 h-4 animate-pulse text-emerald-400" />
            <span>CẮM QUE ĐO NGAY</span>
          </button>
        ) : (
          <>
            <div className="text-xs text-slate-500 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>{hasScore ? 'Cơ chế: Đất ngọt khóa độc · Đất chua nhả độc' : 'Sẵn sàng nhận số đo'}</span>
            </div>
            {onOpenDetails && (
              <button
                type="button"
                onClick={onOpenDetails}
                className="text-xs font-bold text-emerald-900 hover:underline px-2 py-1"
              >
                Chi tiết & Toa thuốc →
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
};
