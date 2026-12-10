import React, { useEffect, useRef, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';
import type { DetailedMeasurement } from '../services/roomStorageService';
import { fieldJournal } from '../services/fieldJournalService';
import { useVoiceAssistant } from '../services/useVoiceAssistant';
import { checkCareRules, parseCareEntry, type CareEntryParts } from '../services/careRules';
import { extractCareEntry } from '../services/careEntryService';
import { CareWarnings } from './CareWarnings';
import { JOURNAL_QUICK_PHRASES } from '../services/hardwareFeedback';
const inputClass = 'mt-2 min-h-12 w-full rounded-xl border border-slate-300 bg-white p-3 text-base text-slate-900';
interface CareEntryFormProps {
  mode: 'note' | 'case'; gardenId: string; treeId: string; latest?: DetailedMeasurement; beforeReadingId?: string; afterReadingId?: string; onSaved: (message: string) => void;
}
export const CareEntryForm: React.FC<CareEntryFormProps> = ({ mode, gardenId, treeId, latest, beforeReadingId, afterReadingId, onSaved }) => {
  const [draft, setDraft] = useState(''); const [parts, setParts] = useState<CareEntryParts>({ problem: '', treatment: '', outcome: '' });
  const [evidence, setEvidence] = useState(''); const [busy, setBusy] = useState(false); const [notice, setNotice] = useState(''); const [error, setError] = useState('');
  const version = useRef(0); const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; version.current++; }; }, []);
  const voice = useVoiceAssistant(`${gardenId}:${treeId}:${mode}`, value => { version.current++; setDraft(value); }, 'journal');
  const warnings = checkCareRules([draft, parts.problem, parts.treatment, parts.outcome].join('\n'), latest);
  async function extract() {
    if (!draft.trim() || busy) return;
    voice.stop(); const current = ++version.current; setBusy(true); setError('');
    setParts(parseCareEntry(draft)); setNotice('Đã tách tại chỗ; đang kiểm tra thêm nếu có kết nối…');
    try { const result = await extractCareEntry(draft); if (current === version.current) { setParts(result.parts); setNotice(result.online ? 'Đã hỗ trợ tách nội dung. Hãy đối chiếu và sửa trước khi lưu.' : 'Đã dùng bộ tách tại chỗ. Có thể còn thiếu mục; bạn điền thêm trước khi lưu.'); } }
    finally { if (alive.current) setBusy(false); }
  }
  return <form className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4" onSubmit={event => {
    event.preventDefault(); setError('');
    try {
      if (mode === 'note') fieldJournal.addNote({ gardenId, treeId, text: draft, kind: 'note', structured: parts });
      else fieldJournal.addCase({ gardenId, treeId, ...parts, evidenceReference: evidence, beforeReadingId, afterReadingId });
      voice.stop(); onSaved(mode === 'note' ? 'Đã lưu ghi chú trên thiết bị.' : 'Đã lưu ca xử lý do chủ vườn ghi nhận, chưa thẩm định.');
    } catch (cause) { setError((cause as Error).message); }
  }}><h3 className="text-lg font-bold">{mode === 'note' ? 'Thêm ghi chú thực địa' : 'Ghi nhận ca xử lý'}</h3>
    <label className="block text-sm font-semibold">Nội dung quan sát hoặc chăm sóc<textarea required={mode === 'note'} maxLength={4000} rows={4} value={draft} onChange={e => { version.current++; setDraft(e.target.value); }} placeholder="Ví dụ: Vấn đề: lá vàng. Biện pháp: khơi rãnh thoát nước. Kết quả: sau 3 ngày đất bớt ướt." className={inputClass} /></label>
    <button type="button" disabled={!voice.canListen || busy} onClick={() => voice.toggleListening(draft)} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-300 px-3 py-3 font-semibold disabled:opacity-40">{voice.listening ? <MicOff size={19} /> : <Mic size={19} />}{voice.listening ? 'Dừng đọc nội dung' : 'Đọc nhật ký bằng giọng nói'}</button>
    {!voice.canListen && <p className="text-sm text-slate-700">Điện thoại chưa hỗ trợ nhập giọng nói tại đây. Chạm câu mẫu bên dưới hoặc gõ nội dung.</p>}{voice.notice && <p role="status" className="text-sm text-slate-700">{voice.notice}</p>}
    <fieldset className="space-y-2"><legend className="text-sm font-semibold">Thêm nhanh việc đã làm thực tế</legend><div className="flex flex-wrap gap-2">{JOURNAL_QUICK_PHRASES.map(phrase => <button type="button" key={phrase} disabled={busy || voice.listening} className="min-h-12 rounded-xl border border-slate-400 bg-slate-50 px-3 py-2 text-left text-sm font-semibold text-emerald-950 disabled:opacity-40" onClick={() => { version.current++; setDraft(value => `${value.trim()}${value.trim() ? '\n' : ''}${phrase}`.slice(0, 4000)); }}>{phrase}</button>)}</div><p className="text-xs text-slate-700">Câu mẫu để ghi nhật ký, chưa phải khuyến nghị bón. Chỉ lưu việc bạn đã thực hiện.</p></fieldset>
    <button type="button" disabled={!draft.trim() || busy || voice.listening} onClick={() => void extract()} className="min-h-12 w-full rounded-xl border border-emerald-700 px-3 py-3 font-bold text-emerald-900 disabled:opacity-40">{busy ? 'Đang hỗ trợ tách thông tin…' : 'Tự tách thông tin & Kiểm tra an toàn'}</button>
    <p className="text-xs leading-relaxed text-slate-500">Cảnh báo theo quy tắc hiện ngay khi nhập. Khi bấm tự tách và có mạng, nội dung được gửi tới dịch vụ AI để hỗ trợ chia mục; không tự lưu hay bịa thêm kết quả.</p>
    <CareWarnings warnings={warnings} />
    {(mode === 'case' || Object.values(parts).some(Boolean)) && <div className="space-y-3">{([['problem', 'Vấn đề'], ['treatment', 'Biện pháp'], ['outcome', 'Kết quả quan sát']] as const).map(([key, label]) => <label key={key} className="block text-sm font-semibold">{label}<textarea required={mode === 'case'} maxLength={4000} rows={3} value={parts[key]} onChange={e => { version.current++; setParts(current => ({ ...current, [key]: e.target.value })); }} className={inputClass} placeholder="Chưa có thông tin; bạn điền điều đã quan sát thực tế." /></label>)}</div>}
    {mode === 'case' && <label className="block text-sm font-semibold">Căn cứ đối chiếu<textarea required maxLength={4000} rows={2} value={evidence} onChange={e => setEvidence(e.target.value)} placeholder="Mốc ảnh, ngày đo hoặc người xác nhận…" className={inputClass} /></label>}
    {notice && <p role="status" className="text-sm text-slate-600">{notice}</p>}{error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
    <p className="text-xs text-slate-500">Các lưu ý hỗ trợ rà soát; không xác nhận có Cd, không tự kê liều bón. Ca xử lý do người dùng ghi nhận, chưa tự dùng để huấn luyện mô hình.</p>
    <button type="submit" disabled={busy || voice.listening} className="min-h-12 w-full rounded-xl bg-emerald-800 px-3 py-3 font-bold text-white disabled:opacity-40">{mode === 'note' ? 'Lưu ghi chú' : 'Lưu ca xử lý'}</button>
  </form>;
}
