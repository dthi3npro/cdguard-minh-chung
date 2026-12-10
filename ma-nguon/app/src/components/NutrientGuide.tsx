import React from 'react';

/** Plain-language context for the displayed sensor estimates; not a fertilizer recommendation. */
export function NutrientGuide() {
  return <details className="rounded-xl border border-sky-100 bg-sky-50 p-3 text-sm text-slate-700">
    <summary className="min-h-11 cursor-pointer py-2 font-bold text-sky-900">N/P/K giúp theo dõi gì?</summary>
    <p><b>N · Đạm:</b> hỗ trợ phát triển thân, lá.</p>
    <p><b>P · Lân:</b> hỗ trợ phát triển rễ và sinh trưởng.</p>
    <p><b>K · Kali:</b> hỗ trợ vận chuyển chất và hoạt động của cây.</p>
    <p className="mt-2">Xem số đo và biểu đồ qua các lần đo. N/P/K từ cảm biến là ước lượng; cần đối chiếu thêm trước khi quyết định bón phân.</p>
  </details>;
}
