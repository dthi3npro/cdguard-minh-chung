import { useId, useRef, type ReactNode } from 'react';
import { ChevronRight, X } from 'lucide-react';

export function ChecklistDetails({ title, label, children, className = 'flex-1' }: { title: string; label: ReactNode; children: ReactNode; className?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();

  return <>
    <button type="button" aria-haspopup="dialog" title={title} onClick={() => dialog.current?.showModal()}
      className={`flex min-h-11 min-w-0 items-center gap-2 px-2 py-1 text-left text-sm font-bold ${className}`}>
      <span className="min-w-0 flex-1">{label}</span>
      <ChevronRight aria-hidden="true" size={16} className="shrink-0 text-slate-600" />
    </button>
    <dialog ref={dialog} aria-labelledby={heading} className="cdg-home-task-dialog cdg-checklist-dialog">
      <header><h2 id={heading}>{title}</h2><button type="button" autoFocus aria-label="Đóng chi tiết" onClick={() => dialog.current?.close()}><X size={20}/></button></header>
      <div className="space-y-3 p-4 text-sm leading-relaxed">{children}</div>
    </dialog>
  </>;
}
