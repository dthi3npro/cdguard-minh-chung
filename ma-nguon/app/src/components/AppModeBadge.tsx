import React from 'react';
import { APP_PROFILE, APP_PROFILE_WARNING, type AppProfile } from '../services/demoMode';

export function AppModeBadge({ profile = APP_PROFILE }: { profile?: AppProfile }) {
  if (profile !== 'demo') return null;
  return <span data-app-profile={profile} title={APP_PROFILE_WARNING || (profile === 'demo' ? 'Chế độ trình diễn; số đo mô phỏng không phải số đo cảm biến.' : 'Chế độ nhận thiết bị thật; nhãn này không xác nhận máy đã kết nối.')} className={`inline-flex shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-extrabold ${profile === 'demo' ? 'border-amber-400 bg-amber-100 text-amber-950' : 'border-emerald-300 bg-emerald-50 text-emerald-950'}`}>
    {profile === 'demo' ? 'DEMO' : 'THIẾT BỊ THẬT'}
  </span>;
}
