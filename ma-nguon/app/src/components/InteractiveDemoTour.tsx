import React, { useState, useEffect } from 'react';
import { Play, Pause, RotateCcw, X, CheckCircle, AlertTriangle, ShieldCheck, Sparkles, Radio } from 'lucide-react';

interface InteractiveDemoTourProps {
  isOpen: boolean;
  onClose: () => void;
}

export const InteractiveDemoTour: React.FC<InteractiveDemoTourProps> = ({ isOpen, onClose }) => {
  const [step, setStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);

  const steps = [
    {
      title: '1. Vườn Sầu Riêng Xuất Khẩu (50 Cây)',
      desc: 'Giả lập vườn sầu riêng Ri6 đang vào giai đoạn nuôi trái. Cần đo đất định kỳ để ngăn Cadimi ngấm vào cơm quả.',
      metricPh: 6.2,
      metricCrs: 22,
      badgeText: '🟢 Trạng thái chung: Đất ngọt, rất an toàn',
      badgeColor: 'bg-emerald-100 text-emerald-900 border-emerald-200',
    },
    {
      title: '2. Cắm Que Đo Vào Cây Số 08 (Gần Mương)',
      desc: 'Cắm đầu dò quanh mép tán lá Cây 08... Máy đang quét 5 mẫu lấy trung bình (3.. 2.. 1.. Bíp!)',
      metricPh: 4.6,
      metricCrs: null,
      badgeText: '⚡ Đang lấy số đo thực địa...',
      badgeColor: 'bg-sky-100 text-sky-900 border-sky-200',
    },
    {
      title: '3. BÁO ĐỘNG: Đất Chua Gắt & Cadimi Dễ Ngấm!',
      desc: 'pH = 4.6 (Đất quá chua!). Kim CRS quay vụt sang ĐỎ (72/100). Đất chua làm độc tố Cadimi tan ồ ạt ra nước, rễ đang hút thẳng lên trái!',
      metricPh: 4.6,
      metricCrs: 72.4,
      badgeText: '🔴 BÁO ĐỘNG: CADIMI TAN VÀO RỄ (72/100)',
      badgeColor: 'bg-red-100 text-red-900 border-red-300 animate-pulse',
    },
    {
      title: '4. Làm Theo Đơn Thuốc: Bón Vôi Khóa Độc',
      desc: 'App ra lệnh ngay: Rải 1.5 kg vôi quanh tán lá + tưới đẫm nước 3 ngày liền để vôi ngấm sâu khóa chặt độc tố dưới đất.',
      metricPh: 4.6,
      metricCrs: 72.4,
      badgeText: '💊 Đang thực hiện đơn thuốc rải vôi',
      badgeColor: 'bg-amber-100 text-amber-900 border-amber-300',
    },
    {
      title: '5. KẾT QUẢ: 7 Ngày Sau Đo Lại · Đất Ngọt Trái Sạch!',
      desc: 'Sau khi bón vôi, đất ngọt trở lại (pH 6.0)! Kim đồng hồ quay về VÙNG XANH AN TOÀN (22/100). Độc tố bị khóa chết dưới đất, trái sạch đạt chuẩn xuất khẩu!',
      metricPh: 6.0,
      metricCrs: 22.1,
      badgeText: '🎉 AN TOÀN XUẤT KHẨU (CRS 22/100)',
      badgeColor: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    },
  ];

  useEffect(() => {
    if (!isOpen || !isPlaying) return;
    const timer = setInterval(() => {
      setStep((prev) => (prev < steps.length - 1 ? prev + 1 : 0));
    }, 6000); // 6 seconds per step -> ~30s full tour
    return () => clearInterval(timer);
  }, [isOpen, isPlaying, steps.length]);

  if (!isOpen) return null;

  const current = steps[step];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
      <div className="w-full max-w-lg rounded-3xl bg-white p-5 sm:p-6 shadow-2xl border border-emerald-200 space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-xl bg-emerald-900 text-white">
              <Sparkles className="w-4 h-4 text-amber-400" />
            </span>
            <div>
              <h3 className="font-black text-base text-slate-900">Mô Phỏng Thực Hành 60 Giây</h3>
              <p className="text-xs text-slate-500 font-medium">Dành cho Giám khảo & Người dùng làm quen</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500"
            aria-label="Đóng mô phỏng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step progress pills */}
        <div className="flex gap-1.5">
          {steps.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setStep(idx)}
              className={`h-2 flex-1 rounded-full transition-all ${
                idx === step ? 'bg-emerald-800' : idx < step ? 'bg-emerald-400' : 'bg-slate-200'
              }`}
              title={`Bước ${idx + 1}`}
            />
          ))}
        </div>

        {/* Card stage */}
        <div className="rounded-2xl p-4 bg-slate-50 border border-slate-200 space-y-3">
          <div className="flex items-center justify-between">
            <span className={`text-xs font-black px-3 py-1 rounded-full border ${current.badgeColor}`}>
              {current.badgeText}
            </span>
            <span className="text-xs font-bold text-slate-400">
              Bước {step + 1} / {steps.length}
            </span>
          </div>

          <h4 className="font-extrabold text-base sm:text-lg text-slate-900">{current.title}</h4>
          <p className="text-sm text-slate-700 leading-relaxed font-medium">{current.desc}</p>

          {/* Mini gauge display */}
          <div className="flex items-center justify-around p-3 rounded-xl bg-white border border-slate-200 shadow-2xs">
            <div className="text-center">
              <span className="text-xs font-bold text-slate-400 block">pH Đất</span>
              <span className="text-2xl font-black text-slate-900">{current.metricPh.toFixed(1)}</span>
            </div>
            <div className="h-8 w-px bg-slate-200" />
            <div className="text-center">
              <span className="text-xs font-bold text-slate-400 block">CRS (Dự đoán độ linh động Cadimi)</span>
              <span className={`text-2xl font-black ${
                current.metricCrs == null
                  ? 'text-slate-400'
                  : current.metricCrs > 50
                  ? 'text-red-600'
                  : 'text-emerald-700'
              }`}>
                {current.metricCrs != null ? current.metricCrs.toFixed(1) : '—'}
              </span>
            </div>
            <div className="h-8 w-px bg-slate-200" />
            <div className="text-center">
              <span className="text-xs font-bold text-slate-400 block">Độc tố Cadimi</span>
              <span className="text-xs font-extrabold flex items-center gap-1 justify-center mt-1">
                {current.metricCrs == null ? (
                  <Radio className="w-4 h-4 text-slate-400" />
                ) : current.metricCrs > 50 ? (
                  <AlertTriangle className="w-4 h-4 text-red-600" />
                ) : (
                  <CheckCircle className="w-4 h-4 text-emerald-600" />
                )}
                {current.metricCrs == null ? 'Đang đo' : current.metricCrs > 50 ? 'Nguy cơ cao' : 'Bị khóa chặt'}
              </span>
            </div>
          </div>
        </div>

        {/* Controls */}
        <div className="flex items-center justify-between pt-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsPlaying(!isPlaying)}
              className="p-2.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700"
              title={isPlaying ? 'Tạm dừng' : 'Tiếp tục'}
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => { setStep(0); setIsPlaying(true); }}
              className="p-2.5 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700"
              title="Chạy lại từ đầu"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-2xl bg-emerald-900 text-white font-extrabold text-sm hover:bg-emerald-800 transition-colors shadow-xs"
          >
            Trải Nghiệm Vườn Thật →
          </button>
        </div>
      </div>
    </div>
  );
};
