import React, { useEffect, useState } from 'react';
import { FERTILIZER_TYPES, FERTILIZER_UNITS, type FertilizerType, type FertilizerUnit } from '../config/fertilizerParams';
import { fertilizerJournal, type FertilizerEntry } from '../services/fertilizerJournal';
import type { FertilizerLogItem } from '../services/roomStorageService';
const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export function FertilizerJournalPanel({ gardenId }: { gardenId: string }) {
  const [rows, setRows] = useState<FertilizerLogItem[]>([]);
  const [open, setOpen] = useState(false); const [editing, setEditing] = useState<string>();
  const [day, setDay] = useState(localDay); const [type, setType] = useState<FertilizerType>('urea');
  const [amount, setAmount] = useState(''); const [unit, setUnit] = useState<FertilizerUnit>('kg');
  const [notes, setNotes] = useState(''); const [error, setError] = useState(''); const [notice, setNotice] = useState('');
  useEffect(() => {
    const refresh = () => { try { setRows(fertilizerJournal.list(gardenId)); } catch (e) { setError((e as Error).message); } };
    setOpen(false); setEditing(undefined); setError(''); setNotice(''); refresh(); return fertilizerJournal.subscribe(refresh);
  }, [gardenId]);
  const start = (row?: FertilizerEntry) => { setEditing(row?.id); setDay(row?.dateStr || localDay()); setType(row?.fertilizerType || 'urea'); setAmount(row ? String(row.amount) : ''); setUnit(row?.unit || 'kg'); setNotes(row?.notes || ''); setError(''); setOpen(true); };
  return <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 text-slate-900">
    <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-bold">Nhật ký bón phân</h2><button type="button" onClick={() => start()} className="min-h-11 rounded-xl bg-emerald-800 px-3 text-sm font-bold text-white">Thêm lần bón</button></div>
    <p className="text-sm text-slate-600">Ghi lượng đã bón, không phải liều khuyến nghị.</p>
    {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}{notice && <p role="status" className="text-sm text-emerald-800">{notice}</p>}
    {open && <form className="space-y-3 rounded-xl bg-slate-50 p-3" onSubmit={event => { event.preventDefault(); try { fertilizerJournal.save({ gardenId, dateStr: day, fertilizerType: type, amount: amount.trim() ? Number(amount) : NaN, unit, notes }, editing); setOpen(false); setError(''); setNotice('Đã lưu nhật ký trên thiết bị này.'); } catch (e) { setError((e as Error).message); } }}>
      <label className="block text-sm font-semibold">Ngày bón<input required type="date" value={day} onChange={e => setDay(e.target.value)} className="mt-1 min-h-12 w-full rounded-lg border bg-white p-2" /></label>
      <label className="block text-sm font-semibold">Loại phân<select value={type} onChange={e => setType(e.target.value as FertilizerType)} className="mt-1 min-h-12 w-full rounded-lg border bg-white p-2">{FERTILIZER_TYPES.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
      <div className="grid grid-cols-2 gap-3"><label className="text-sm font-semibold">Lượng đã bón<input required type="number" min="0.000001" step="any" value={amount} onChange={e => setAmount(e.target.value)} className="mt-1 min-h-12 w-full rounded-lg border p-2" /></label><label className="text-sm font-semibold">Đơn vị<select value={unit} onChange={e => setUnit(e.target.value as FertilizerUnit)} className="mt-1 min-h-12 w-full rounded-lg border bg-white p-2">{FERTILIZER_UNITS.map(value => <option key={value}>{value}</option>)}</select></label></div>
      <label className="block text-sm font-semibold">Ghi chú<textarea maxLength={4000} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Ví dụ: vùng bón, tên thương mại, NPK 16-16-8…" className="mt-1 w-full rounded-lg border p-2" /></label>
      <div className="flex gap-3"><button type="submit" className="min-h-11 rounded-lg bg-emerald-800 px-4 font-bold text-white">Lưu nhật ký</button><button type="button" onClick={() => setOpen(false)} className="min-h-11 rounded-lg border px-4">Hủy</button></div>
    </form>}
    {!rows.length && <p className="text-sm text-slate-500">Chưa có lần bón phân nào được ghi nhận.</p>}
    <ul className="max-h-96 space-y-2 overflow-y-auto">{rows.map(row => <li key={row.id} className="rounded-xl border border-slate-200 p-3">
      <p className="font-semibold">{row.productName} · {row.dosage}</p><p className="text-sm text-slate-600">Ngày bón: {row.dateStr}{row.spotId ? ' · Theo cây đã ghi trong nhật ký' : ' · Vườn đang chọn'}</p>{row.notes && <p className="mt-1 whitespace-pre-wrap break-words text-sm">{row.notes}</p>}
      <div className="mt-2 flex gap-4">{'fertilizerType' in row && <button type="button" className="min-h-11 text-sm font-semibold text-emerald-800 underline" onClick={() => start(row as FertilizerEntry)}>Sửa</button>}<button type="button" className="min-h-11 text-sm text-rose-700 underline" onClick={() => { if (window.confirm('Xóa lần bón phân này khỏi nhật ký của vườn?')) { try { fertilizerJournal.remove(gardenId, row.id); setNotice('Đã xóa lần bón đã chọn.'); } catch (e) { setError((e as Error).message); } } }}>Xóa</button></div>
    </li>)}</ul>
  </section>;
}
