import React from 'react';
import { useVoiceAssistant } from '../services/useVoiceAssistant';
import { useDisplayMode, displayText } from '../services/displayMode';
export function SpeakSummaryButton({ text, scope, label = 'Nghe đọc tóm tắt' }: { text: string; scope: string; label?: string }) {
  text = displayText(text, useDisplayMode());
  const voice = useVoiceAssistant(`${scope}:${text}`, () => undefined);
  return <div className="space-y-2"><button type="button" onClick={() => voice.readAnswer('summary', text)} className="min-h-12 rounded-xl border border-emerald-700 bg-white px-4 py-3 font-semibold text-emerald-950">{voice.speakingId ? 'Dừng đọc' : label}</button>{voice.notice && <p role="status" className="text-sm text-slate-700">{voice.notice}</p>}</div>;
}
