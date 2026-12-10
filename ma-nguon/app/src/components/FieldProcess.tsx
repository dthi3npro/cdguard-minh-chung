import React from 'react';
import { Check, ChevronRight } from 'lucide-react';

/** Visible steps replace repeated prose; completion is provided by actual UI state. */
export function FieldProcess({ steps, current = 0, label = 'Các bước thao tác' }: { steps: readonly string[]; current?: number; label?: string }) {
  return <ol aria-label={label} className="cdg-process">{steps.map((step, index) => <li key={step} className={`cdg-process-step ${index === current ? 'is-current' : index < current ? 'is-done' : ''}`} aria-current={index === current ? 'step' : undefined}>
    <span className="cdg-process-number" aria-hidden="true">{index < current ? <Check size={14} /> : index + 1}</span><span>{step}</span>{index < steps.length - 1 && <ChevronRight size={14} className="cdg-process-arrow" aria-hidden="true" />}
  </li>)}</ol>;
}
