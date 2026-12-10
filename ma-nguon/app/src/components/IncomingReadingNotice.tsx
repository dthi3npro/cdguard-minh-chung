import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { CornerIndex, Garden } from '../types';
import { INCOMING_READING_CHANGED, pendingIncomingReadings, dismissIncomingReading, saveIncomingReading, incomingReadingIndex, type IncomingSensorReading } from '../services/incomingSensorReading';
import { roomStorageService, type DetailedMeasurement } from '../services/roomStorageService';
import { syncTreeRecord } from '../services/treeMeasurementService';
import { isReadingFresh } from '../services/deviceStatus';
import { evaluateReadingQuality, readingQualityWarning } from '../utils/crsCalculator';

const number = (value: number | undefined) => typeof value === 'number' && Number.isFinite(value)
  ? value.toLocaleString('vi-VN', { maximumFractionDigits: 2 }) : '—';
export function IncomingReadingSummary({ item, garden }: { item: IncomingSensorReading; garden: Garden }) {
  const model = incomingReadingIndex(garden, item).analysis;
  return <div data-incoming-summary className="space-y-3">
    <p className="text-sm text-slate-600">Đo lúc {new Date(item.data.ts).toLocaleString('vi-VN')} · Chưa lưu vào cây trên máy này</p>
    {!isReadingFresh(item.data.ts) && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">Đây là số đo đã gửi trước đó, chưa lưu vào cây trên máy này. Kiểm tra giờ đo và đúng cây trước khi lưu; không phải tín hiệu máy đang kết nối.</p>}
    <div className="grid grid-cols-2 gap-2">{[
      ['pH', number(item.data.ph)], ['EC', `${item.data.ec.toLocaleString('vi-VN', { maximumFractionDigits: 3 })} dS/m`],
      ['Độ ẩm', `${number(item.data.moisture)} %`], ['Nhiệt độ', `${number(item.data.temp)} °C`],
    ].map(([label, value]) => <div key={label} className="rounded-xl bg-emerald-50 p-2.5"><p className="text-xs text-slate-600">{label}</p><strong className="text-xl">{value}</strong></div>)}</div>
    <div className="rounded-xl border border-emerald-200 p-3"><p className="text-sm">CRS (Dự đoán độ linh động Cadimi)</p>
      <p className="text-2xl font-extrabold">{model?.crsDisplay != null ? `${number(model.crsDisplay)}/100 · ${model.band.label}` : '—'}</p>
      {model?.crsDisplay == null && <p className="text-sm">{model?.reasons.join(' ') || 'Chưa đủ thông tin để tính CRS.'}</p>}
      {model?.cPred != null && <p className="mt-1 font-bold">Cd linh động dự đoán: {number(model.cPred)} {model.cdUnit}</p>}
      <p className="text-xs text-slate-600">Ước tính từ pH, không thay xét nghiệm.{model?.phExtrapolated ? ' pH ngoài khoảng đã hiệu chỉnh.' : ''}</p>
    </div>
    <p className="text-sm">N {number(item.data.n)} · P {number(item.data.p)} · K {number(item.data.k)} <span className="text-xs text-slate-500">(ước lượng từ cảm biến)</span></p>
  </div>;
}

export function IncomingReadingNotice({ ownerId, garden, gardens, suppressed = false, onSaved, onNotice }: {
  ownerId: string; garden: Garden; gardens: Garden[]; suppressed?: boolean;
  onSaved: (record: DetailedMeasurement) => void; onNotice: (message: string) => void;
}) {
  const [items, setItems] = useState<IncomingSensorReading[]>([]);
  const [activeId, setActiveId] = useState('');
  const [editing, setEditing] = useState(false);
  const [snoozed, setSnoozed] = useState(true);
  const [gardenId, setGardenId] = useState(garden.id);
  const [treeId, setTreeId] = useState('');
  const [corner, setCorner] = useState<CornerIndex>(1);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState('');
  const saving = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const item = editing ? items.find(entry => entry.id === activeId) || items[0] : items[0];
  const targetGarden = gardens.find(entry => entry.id === gardenId) || garden;
  const trees = roomStorageService.getTreeLocations(targetGarden.id).filter(tree => !item?.data.treeId || tree.id === item.data.treeId);
  const availableGardens = gardens.filter(entry => entry.deviceId === item?.data.deviceId && (!item.data.gardenId || item.data.gardenId === entry.id));
  const suspect = item && evaluateReadingQuality(item.data).isSuspectReading;
  useEffect(() => {
    const refresh = () => { try { setItems(pendingIncomingReadings(ownerId, garden.deviceId)); } catch (cause) { setError((cause as Error).message); } };
    refresh();
    for (const event of [INCOMING_READING_CHANGED, 'cdguard:measurements-changed', 'storage']) window.addEventListener(event, refresh);
    return () => { for (const event of [INCOMING_READING_CHANGED, 'cdguard:measurements-changed', 'storage']) window.removeEventListener(event, refresh); };
  }, [ownerId, garden.deviceId]);
  useEffect(() => {
    if (!item) return;
    setActiveId(item.id); setEditing(false); setSnoozed(true); setTreeId(''); setConfirmed(false); setError('');
    setGardenId(item.data.gardenId || garden.id); setCorner(item.data.corner || 1);
  }, [item?.id, garden.id, ownerId]);
  useEffect(() => {
    if (item && !suppressed && !snoozed) { if (!dialog.current?.open) dialog.current?.showModal(); }
    else dialog.current?.close();
  }, [item?.id, suppressed, snoozed]);
  const postpone = () => { setSnoozed(true); dialog.current?.close(); };
  function discard() {
    if (!item || saving.current) return;
    try { dismissIncomingReading(ownerId, item.id); onNotice('Đã bỏ số đo khỏi danh sách chờ trên máy này.'); }
    catch (cause) { setError((cause as Error).message); }
  }
  function save() {
    if (!item || !confirmed || saving.current) return;
    saving.current = true;
    try {
      const record = saveIncomingReading(ownerId, item.id, targetGarden, treeId, corner, confirmed);
      onSaved(record); onNotice(`Đã lưu ${record.locationName} · Góc ${record.corner} trên máy.`);
      void syncTreeRecord(record).then(synced => { if (!synced) onNotice(`Đã lưu ${record.locationName} trên máy; chưa đồng bộ Firebase.`); });
    } catch (cause) { setError((cause as Error).message); }
    finally { saving.current = false; }
  }
  if (!item) return error ? <p role="alert" className="text-sm text-amber-900">{error}</p> : null;
  return <>
    {!suppressed && typeof document !== 'undefined' && document.getElementById('incoming-reading-header') && createPortal(
      <button type="button" onClick={() => setSnoozed(false)} data-incoming-reopen
        className="mt-1 flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-left text-emerald-950">
        <span className="min-w-0 text-xs"><strong>Số đo gần nhất · pH {number(item.data.ph)}</strong><span className="block text-[11px]">{new Date(item.data.ts).toLocaleString('vi-VN')} · Chưa lưu vào cây</span></span>
        <span className="shrink-0 text-xs font-bold">Xem & lưu →</span>
      </button>, document.getElementById('incoming-reading-header')!)}
    <dialog ref={dialog} data-incoming-reading aria-labelledby="incoming-reading-title" onCancel={event => { event.preventDefault(); postpone(); }}
      className="m-auto w-[calc(100%-24px)] max-w-md max-h-[85dvh] overflow-y-auto rounded-3xl border border-emerald-200 bg-white p-4 text-emerald-950 shadow-xl backdrop:bg-black/40">
      <div className="mb-3 flex items-center justify-between gap-2"><h2 id="incoming-reading-title" className="text-xl font-extrabold">{editing ? 'Lưu số đo vào cây' : (item && isReadingFresh(item.data.ts) ? 'Số đo mới nhất' : 'Số đo gần nhất chưa lưu')}</h2><button type="button" onClick={postpone} className="min-h-11 px-2 text-sm">Để sau</button></div>
      {items.length > 1 && <p className="mb-2 text-sm">Còn {items.length} số đo chờ lưu. Mỗi lần lưu một bản.</p>}
      <IncomingReadingSummary item={item} garden={targetGarden} />
      {suspect && <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">{readingQualityWarning(item.data)}</p>}
      {editing && <div className="mt-3 space-y-3" data-incoming-assignment>
        <label className="block text-sm font-bold">Lưu vào vườn<select aria-label="Vườn lưu số đo" className="mt-1 w-full rounded-xl border p-3" value={gardenId} onChange={event => { setGardenId(event.target.value); setTreeId(''); setConfirmed(false); setError(''); }}>
          <option value="">Chọn vườn</option>{availableGardens.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select></label>
        <label className="block text-sm font-bold">Cây<select aria-label="Cây lưu số đo" className="mt-1 w-full rounded-xl border p-3" value={treeId} onChange={event => { setTreeId(event.target.value); setConfirmed(false); setError(''); }}>
          <option value="">{trees.length ? 'Chọn cây đã đo' : 'Chưa có cây phù hợp — thêm cây trong Vườn'}</option>{trees.map(tree => <option key={tree.id} value={tree.id}>{tree.name}</option>)}</select></label>
        <fieldset><legend className="text-sm font-bold">Góc đã đo</legend><div className="mt-1 grid grid-cols-4 gap-2">{([1,2,3,4] as CornerIndex[]).map(value => <button key={value} type="button" disabled={!!item.data.corner && item.data.corner !== value} aria-pressed={corner === value} onClick={() => { setCorner(value); setConfirmed(false); }} className={`min-h-11 rounded-xl border text-sm font-bold disabled:opacity-40 ${corner === value ? 'bg-emerald-900 text-white' : 'bg-white'}`}>Góc {value}</button>)}</div></fieldset>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 h-5 w-5" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />Tôi đã đối chiếu số trên máy, đúng cây và góc đã chọn.</label>
      </div>}
      {error && <p role="alert" className="mt-2 text-sm text-amber-900">{error}</p>}
      <div className="mt-4 grid grid-cols-2 gap-2"><button type="button" className="cdg-secondary-button min-h-11" onClick={discard}>Bỏ số đo</button>
        <button type="button" disabled={editing && (!treeId || !confirmed || !availableGardens.some(entry => entry.id === gardenId))} className="cdg-primary-button min-h-11 disabled:opacity-40" onClick={editing ? save : () => setEditing(true)}>{editing ? 'Lưu vào cây' : 'Lưu ngay'}</button></div>
      <p className="mt-2 text-xs text-slate-500">Bỏ số đo chỉ bỏ khỏi danh sách chờ, không xóa dữ liệu gốc Firebase.</p>
    </dialog>
  </>;
}
