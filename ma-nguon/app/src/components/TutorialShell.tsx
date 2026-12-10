import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { TUTORIAL_STEPS } from '../tutorial/steps';
import { SpeakSummaryButton } from './SpeakSummaryButton';
export function TutorialShell({ onComplete }: { onComplete: () => void }) {
  const [index, setIndex] = useState(0), step = TUTORIAL_STEPS[index], Icon = step.icon;
  const last = index === TUTORIAL_STEPS.length - 1;
  return <main className="flex min-h-[100dvh] flex-col bg-[#f5f7f5] p-5 text-emerald-950" aria-label="Làm quen CDGuard">
    <header className="flex items-center justify-between py-3"><b className="text-xl">CDGuard</b><button onClick={onComplete} className="min-h-12 px-3 font-bold">Để sau</button></header>
    <div className="flex gap-2" aria-label={`Bước ${index + 1}/${TUTORIAL_STEPS.length}`}>{TUTORIAL_STEPS.map((s, i) => <span key={s.id} className={`h-2 flex-1 rounded-full ${i <= index ? 'bg-emerald-800' : 'bg-emerald-100'}`}/>)}</div>
    <section key={step.id} className="cdg-module-content flex flex-1 flex-col justify-center gap-5 py-6" aria-live="polite"><p className="text-sm font-bold">Làm quen · {index + 1}/{TUTORIAL_STEPS.length}</p><h1 className="text-3xl font-extrabold">{step.title}</h1>
      <div className="space-y-4 rounded-3xl border border-emerald-200 bg-white p-5" data-guide-target={step.target}><span className="mx-auto grid h-24 w-24 place-items-center rounded-3xl bg-emerald-100"><Icon size={52} strokeWidth={1.6}/></span><div className="space-y-2">{step.labels.map((label, i) => <div key={label} className="flex min-h-14 items-center gap-3 rounded-2xl bg-emerald-50 p-3 font-bold"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-emerald-900 text-white">{i + 1}</span>{label}</div>)}</div></div>
      <p className="text-lg leading-relaxed text-slate-700">{step.text}</p><SpeakSummaryButton scope={`tutorial-v3-${step.id}`} text={`${step.title}. ${step.text}`} label="Nghe hướng dẫn"/>
    </section>
    <footer className="flex gap-3 pb-3"><button disabled={index === 0} onClick={() => setIndex(i => i - 1)} className="cdg-secondary-button flex-1 disabled:opacity-40"><ArrowLeft size={19}/>Quay lại</button><button onClick={() => last ? onComplete() : setIndex(i => i + 1)} className="cdg-primary-button flex-1">{last ? <><Check size={19}/>Bắt đầu</> : <>Tiếp tục<ArrowRight size={19}/></>}</button></footer>
  </main>;
}
