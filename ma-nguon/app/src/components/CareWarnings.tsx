import React from 'react';
import type { CareWarning } from '../services/careRules';
export function CareWarnings({ warnings }: { warnings: CareWarning[] }) {
  return <div className="space-y-2" aria-live="polite">{warnings.map(item => <div key={item.rule} role={item.severity === 'warning' ? 'alert' : 'note'} className={`rounded-xl border p-3 text-sm leading-relaxed ${item.severity === 'warning' ? 'border-amber-400 bg-amber-50 text-amber-950' : 'border-slate-200 bg-slate-50 text-slate-700'}`}><b>{item.rule} · {item.title}</b><p className="mt-1">{item.message}</p><a href={item.source} target="_blank" rel="noreferrer" className="mt-2 inline-block underline">Căn cứ tham khảo</a></div>)}</div>;
}
