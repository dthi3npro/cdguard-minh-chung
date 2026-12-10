import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, MessageCircle } from 'lucide-react';
import { SpeakSummaryButton } from './SpeakSummaryButton';
import { TUTORIAL_STEPS } from '../tutorial/steps';

export const FIRST_USE_GUIDE_KEY = 'cdguard-first-use-guide-v1';
export const FIRST_USE_STEPS = TUTORIAL_STEPS;

/** A first-use lesson, separate from garden setup and replayable contextual help. */
export function FirstUseGuide({ onComplete }: { onComplete: () => void }) {
  const [index, setIndex] = useState(0);
  const step = FIRST_USE_STEPS[index];
  const Icon = step.icon;
  return <main className="flex min-h-[100dvh] flex-col bg-[#f5f7f5] p-5 text-emerald-950">
    <header className="mx-auto flex w-full max-w-md items-center justify-between py-3"><span className="text-xl font-extrabold">CDGuard</span><span className="text-sm font-semibold">Làm quen · {index + 1}/{FIRST_USE_STEPS.length}</span></header>
    <section className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 py-4" aria-labelledby="first-guide-title">
      <div className="rounded-[2rem] border border-emerald-200 bg-white p-4" aria-hidden="true">
        <div className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-emerald-100"><Icon size={48} strokeWidth={1.6} /></div>
        <div className="mt-4 space-y-2">{step.labels.map((label, i) => <div key={label} className="flex min-h-12 items-center gap-3 rounded-2xl bg-emerald-50 px-4 font-bold"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emerald-800 text-white">{i + 1}</span>{label}</div>)}</div>
      </div>
      <div aria-live="polite" aria-atomic="true"><h1 id="first-guide-title" className="text-3xl font-extrabold leading-tight">{step.title}</h1><p className="mt-4 text-lg leading-relaxed text-slate-700">{step.text}</p></div>
      <div key={index}><SpeakSummaryButton scope={`first-use-${index}`} text={`${step.title}. ${step.text}`} label="Nghe hướng dẫn bước này" /></div>
    </section>
    <footer className="sticky bottom-0 mx-auto w-full max-w-md space-y-3 bg-[#f5f7f5] py-3">
      <div className="flex gap-2" aria-label={`Bước ${index + 1} trên ${FIRST_USE_STEPS.length}`}>{FIRST_USE_STEPS.map((_, i) => <span key={i} className={`h-2 flex-1 rounded-full ${i <= index ? 'bg-emerald-800' : 'bg-emerald-100'}`} />)}</div>
      <button type="button" onClick={() => index === FIRST_USE_STEPS.length - 1 ? onComplete() : setIndex(index + 1)} className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-800 px-4 text-lg font-bold text-white">{index === FIRST_USE_STEPS.length - 1 ? <><Check size={22} />Đã hiểu, chọn vườn</> : <>Đã hiểu, tiếp tục<ArrowRight size={22} /></>}</button>
      {index > 0 && <button type="button" onClick={() => setIndex(index - 1)} className="flex min-h-12 w-full items-center justify-center gap-2 font-semibold"><ArrowLeft size={20} />Xem lại bước trước</button>}
      <p className="text-center text-sm text-slate-600"><MessageCircle className="mr-1 inline" size={16} />Luôn có thể xem lại ở Hướng dẫn sử dụng.</p>
    </footer>
  </main>;
}
