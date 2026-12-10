import {MetricMascot} from './MetricMascot';
import React, { useState } from 'react';
import { CRSResult } from '../types';
import { Shield, AlertTriangle, Info, HelpCircle, X } from 'lucide-react';

interface CRSGaugeProps {
  crsResult: CRSResult;
  lastUpdated?: number;
  ph: number;
  ec: number;
  moisture: number;
  temperature: number;
}

export const CRSGauge: React.FC<CRSGaugeProps> = ({
  crsResult,
  lastUpdated
}) => {
  const { score, levelText, color, bgLightColor, borderColor } = crsResult;
  const [showExplanation, setShowExplanation] = useState(false);

  // Calculate SVG stroke offset for gauge
  const radius = 75;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (score / 100) * circumference;

  return (
    <div className="bg-white rounded-2xl p-4 sm:p-5 shadow-sm border border-slate-200 relative overflow-hidden">
      {/* Background soft tint */}
      <div
        className="absolute inset-0 opacity-15 pointer-events-none"
        style={{ backgroundColor: bgLightColor }}
      />

      <div className="flex flex-col items-center justify-center text-center relative z-10">
        <div className="flex items-center gap-1.5 mb-1 text-xs sm:text-sm font-bold uppercase tracking-wider text-slate-600">
          <Shield className="w-4 h-4 text-[#176a4d]" />
          <span>CRS (Dự đoán độ linh động Cadimi)</span>
        </div>

        {/* Gauge Ring */}
        <div className="relative my-2 flex items-center justify-center w-40 h-40 sm:w-48 sm:h-48">
          <svg className="w-full h-full transform -rotate-90" viewBox="0 0 180 180">
            {/* Background Circle */}
            <circle
              cx="90"
              cy="90"
              r={radius}
              stroke="#EBF0EC"
              strokeWidth="14"
              fill="transparent"
            />
            {/* Value Arc */}
            <circle
              cx="90"
              cy="90"
              r={radius}
              stroke={color}
              strokeWidth="14"
              fill="transparent"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              className="transition-all duration-1000 ease-out"
            />
          </svg>

          {/* Center Value */}
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-4xl sm:text-5xl font-black tracking-tight text-slate-900">
              {score}
            </span>
            <span className="text-xs text-slate-500 font-semibold mt-0.5">thang điểm 100</span>
          </div>
        </div>

        {/* Status Badge */}
        <div
          className="px-4 py-2 rounded-full font-extrabold text-sm sm:text-base flex items-center gap-2 shadow-xs border my-1"
          style={{ backgroundColor: bgLightColor, color: color, borderColor: borderColor }}
        >
          {score >= 50 ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <Info className="w-4 h-4 shrink-0" />}
          <span>Mức CRS: {levelText}</span>
        </div>

        {/* Core Farmer Disclaimer */}
        <p className="text-xs text-slate-600 font-medium mt-1 max-w-md">
          Đây là điểm từ hồ sơ đang xem. Mở mục CRS để xem cách tính theo phiên bản mô hình hiện tại.
        </p>

        {/* Explanation Modal Trigger Button */}
        <button
          onClick={() => setShowExplanation(true)}
          className="mt-2.5 px-3.5 py-2 bg-emerald-50 hover:bg-emerald-100 text-[#176a4d] border border-emerald-300 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all active:scale-95 min-h-[44px]"
        >
          <HelpCircle className="w-4 h-4" />
          <span>Vì sao có điểm {score}/100 này?</span>
        </button>

        {/* Timestamp */}
        {lastUpdated && (
          <p className="text-[11px] text-slate-400 font-medium mt-2">
            Số đo lúc: {new Date(lastUpdated).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} ({new Date(lastUpdated).toLocaleDateString('vi-VN')})
          </p>
        )}
      </div>

      {/* Explanation Modal Dialog */}
      {showExplanation && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl p-4 sm:p-6 max-w-md w-full shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <Shield className="w-5 h-5 text-[#176a4d]" />
                <h3 className="font-extrabold text-base text-slate-900">CRS (Dự đoán độ linh động Cadimi) · {score}/100</h3>
              </div>
              <button
                onClick={() => setShowExplanation(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-full bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              CRS hiện tại lấy pH đã đo làm đầu vào. Mục Đối chiếu vôi tính thêm theo lượng CaCO₃ của mẫu thí nghiệm.
            </p>

            {/* Final Lab Disclaimer Note */}
            <div className="p-3 bg-slate-100 rounded-2xl border border-slate-300 text-xs text-slate-700 leading-relaxed">
              ⚠️ <strong>Giới hạn hiện tại:</strong> Mức CRS thấp không đồng nghĩa Cd thấp. Dùng CRS để sàng lọc điều kiện cần rà soát; xác nhận Cd trong đất hoặc nông sản cần kết quả xét nghiệm phù hợp.
            </div>

            <button
              onClick={() => setShowExplanation(false)}
              className="w-full bg-[#176a4d] hover:bg-emerald-700 text-white font-extrabold py-3 rounded-xl text-sm transition-all"
            >
              Đã hiểu
            </button>
          </div>
        </div>
      )}
    </div>
  );
};


/** Display an immutable saved value; this variant never invokes a calculator. */
export function SavedCRSGauge({score,color='#94a3b8'}:{score:number|null;color?:string}) {
  const present=score!==null&&Number.isFinite(score)&&score>=0&&score<=100;
  return <span className="mx-auto block w-full"><span className="mx-auto mb-1 block w-fit"><MetricMascot metric="crs" size={44}/></span><span className="relative mx-auto block aspect-square w-full max-w-28" role="img" aria-label={present?`CRS đã lưu ${score}/100`:'CRS chưa có số liệu'}><svg className="h-full w-full -rotate-90" viewBox="0 0 112 112" aria-hidden="true"><circle cx="56" cy="56" r="47" fill="none" stroke="#e2e8f0" strokeWidth="7"/>{present&&<circle cx="56" cy="56" r="47" fill="none" stroke={color} strokeWidth="7" strokeLinecap="round" strokeDasharray={`${score/100*295.31} 295.31`}/>}</svg><span className="absolute inset-0 flex flex-col items-center justify-center px-2 text-center"><strong className="text-3xl">{present?score:'—'}</strong><small className="text-[11px]">{present?'Điểm đã lưu':'Chưa có số liệu'}</small></span></span></span>;
}
