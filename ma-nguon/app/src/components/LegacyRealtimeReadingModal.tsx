import { moduleChatAccount } from '../services/moduleChatHistory';
import { useChatViewport } from '../services/useChatViewport';
import {ManualPhInput} from './ManualPhInput';
import { MeasurementHelp } from './MeasurementHelp';
import { FieldProcess } from './FieldProcess';
import { MeasurementVideoGuideButton } from './MeasurementVideoGuide';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { CornerIndex, Garden, SiteContext } from '../types';
import { OptionalSiteContextField } from './OptionalSiteContextField';
import { fetchFirebaseReadingsSince, fetchLatestFirebaseReading } from '../services/firebaseService';
import { roomStorageService, type DetailedMeasurement } from '../services/roomStorageService';
import { manualSoilRecord, recordForSelectedTree, storeTreeRecord, syncTreeRecord } from '../services/treeMeasurementService';
import { NutrientEstimatesPanel } from './NutrientEstimatesPanel';
import { NutrientInputs } from './NutrientInputs';
import { PhIndexPanel } from './PhIndexPanel';
import { applyNutrientDraft, emptyNutrientDraft, nutrientDraft } from '../services/nutrientEstimates';
import { isReadingFresh } from '../services/deviceStatus';
import { playMeasurementBeep } from '../services/hardwareFeedback';
import { useDisplayMode, describePh, describeEc, displayText } from '../services/displayMode';
import { evaluateReadingQuality, readingQualityWarning } from '../utils/crsCalculator';

const corners: CornerIndex[] = [1, 2, 3, 4];
const dayKey = (timestamp: number) => new Date(timestamp).toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
const button = 'min-h-12 rounded-xl border px-3 py-3 font-bold disabled:opacity-40';

export function LegacyRealtimeReadingModal({ onClose, garden: profileGarden, initialTreeId, onReadingSaved, onDeviceSelected, manualOnly = false }: {
  onClose: () => void; garden: Garden; initialTreeId?: string; onReadingSaved?: (garden: Garden) => void; onDeviceSelected?: (deviceId: string) => void; manualOnly?: boolean;
}) {
  const [selectedDeviceId, setSelectedDeviceId] = useState(profileGarden.deviceId || '');
  const garden = useMemo(() => ({ ...profileGarden, deviceId: selectedDeviceId }), [profileGarden, selectedDeviceId]);
  const trees = useMemo(() => roomStorageService.getTreeLocations(garden.id).sort((a, b) =>
    (a.row ?? Number.MAX_SAFE_INTEGER) - (b.row ?? Number.MAX_SAFE_INTEGER)
    || (a.col ?? a.spotNumber) - (b.col ?? b.spotNumber)
    || a.spotNumber - b.spotNumber || a.id.localeCompare(b.id)), [garden.id]);
  const [treeId, setTreeId] = useState(initialTreeId || '');
  const [mode, setMode] = useState<'crs' | 'manual' | 'full'>('crs');
  const [crsMethod, setCrsMethod] = useState<'paper' | 'meter'>('paper');
  const fullMeasurement = mode === 'full';
  const viewport = useChatViewport(true);
  const displayMode = useDisplayMode();
  const [corner, setCorner] = useState<CornerIndex>(1);
  const [siteContext, setSiteContext] = useState<SiteContext | undefined>(undefined);
  const [nutrients, setNutrients] = useState(emptyNutrientDraft);
  const [selectedAt, setSelectedAt] = useState<number | null>(null);
  const [preview, setPreview] = useState<DetailedMeasurement | null>(null);
  const [isExistingReading, setIsExistingReading] = useState(false);
  const [confirmedTree, setConfirmedTree] = useState(false);
  const [confirmedQuality, setConfirmedQuality] = useState(false);
  const [sourceTreeName, setSourceTreeName] = useState('');
  const [autoEnabled, setAutoEnabled] = useState(false);
  const [running, setRunning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [records, setRecords] = useState(() => roomStorageService.getMeasurements(garden.id));
  const revision = useRef(0);
  const operationBusy = useRef(false);
  const mounted = useRef(true);
  const request = useRef<AbortController | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const tree = trees.find(item => item.id === treeId);
  const suspect = preview ? evaluateReadingQuality(preview).isSuspectReading : false;
  const locked = running || busy;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      revision.current += 1;
      request.current?.abort();
      void audio.current?.close().catch(() => undefined);
    };
  }, []);

  function sound(alarm = false) {
    playMeasurementBeep(audio.current, alarm);
  }

  function pause(reason: string, alarm = false) {
    revision.current += 1;
    request.current?.abort();
    setRunning(false);
    setMessage('Đã tạm dừng đo rảnh tay. Kiểm tra xong, bấm bắt đầu để nhận một số đo mới.');
    setError(reason);
    if (alarm) sound(true);
  }

  useEffect(() => {
    if (!running) return;
    const hidden = () => { if (document.hidden) pause('Màn hình đo đã ra nền. Hãy mở lại và bắt đầu phiên mới.'); };
    const offline = () => pause('Mất mạng. Đã dừng nhận và tự nhảy góc.');
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('offline', offline);
    return () => { document.removeEventListener('visibilitychange', hidden); window.removeEventListener('offline', offline); };
  }, [running]);

  function resetSelection() {
    revision.current += 1;
    request.current?.abort();
    setRunning(false); setSelectedAt(null); setPreview(null);
    setIsExistingReading(false); setConfirmedTree(false); setConfirmedQuality(false);
    setSourceTreeName(''); setMessage(''); setError('');
    setNutrients(emptyNutrientDraft());
  }

  function start() {
    if (operationBusy.current) return;
    if (!tree) {
      setError('Chọn cây cần đo ở phía trên. Bối cảnh không bắt buộc.');
      const picker = document.querySelector<HTMLSelectElement>('[data-measurement-screen] [data-guide="measurement-tree"] select');
      picker?.scrollIntoView({ block: 'center' }); picker?.focus({ preventScroll: true });
      return;
    }
    resetSelection();
    if (autoEnabled && (!navigator.onLine || document.hidden)) {
      setError('Cần có mạng và giữ màn hình đo mở để dùng chế độ rảnh tay.'); return;
    }
    if (autoEnabled) {
      try {
        const Audio = window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (Audio && (!audio.current || audio.current.state === 'closed')) audio.current = new Audio();
        void audio.current?.resume().catch(() => undefined);
      } catch { /* Some browsers do not support Web Audio. */ }
    }
    setSelectedAt(Date.now());
    setRunning(autoEnabled);
    setMessage(`${tree.name} · Góc ${corner}. Bây giờ bấm đo trên máy ${garden.deviceId}.${autoEnabled ? ' Giữ màn hình mở, chờ báo đã lưu rồi chuyển góc.' : ' Sau đó bấm Lấy số đo.'}`);
  }

  async function persist(record: DetailedMeasurement, advance: boolean, currentRevision: number) {
    if (currentRevision !== revision.current || !mounted.current) return;
    const stored = storeTreeRecord({ ...record, savedAt: Date.now() });
    setRecords(roomStorageService.getMeasurements(garden.id));
    onReadingSaved?.({ ...garden, ph: stored.ph, ec: stored.ec, moisture: stored.moisture,
      temperature: stored.temperature, hasVerifiedReading: true, lastUpdated: stored.timestamp });
    setMessage('Đã lưu số đo trên máy; đang đồng bộ…');
    if (!(stored.syncedToCloud || await syncTreeRecord(stored))) {
      if (mounted.current) setPreview(stored);
      if (advance) throw new Error('Đã giữ số đo trên điện thoại, chưa xác nhận lưu lên hệ thống. Bấm Lưu lại khi có mạng; chưa tự chuyển góc.');
      setMessage(`Đã lưu ${stored.locationName} · Góc ${stored.corner} trên máy. CRS và Cd dự đoán được tính từ pH khi xem; chưa đồng bộ Firebase.`);
      return;
    }
    if (!mounted.current) return;
    setRecords(roomStorageService.getMeasurements(garden.id));
    if (currentRevision !== revision.current) return;
    setPreview(null); setConfirmedQuality(false); setConfirmedTree(false); setIsExistingReading(false);
    setMessage(`Đã lưu ${record.locationName} · Góc ${record.corner}. Giờ đo gốc: ${new Date(record.timestamp).toLocaleString('vi-VN')}.`);
    if (!advance) { setSelectedAt(null); return; }
    sound();
    const index = trees.findIndex(item => item.id === record.spotId);
    if (record.corner === 4 && index === trees.length - 1) {
      setRunning(false); setSelectedAt(null);
      setMessage('Đã hoàn tất cây cuối cùng. Tất cả số đo của phiên đã được xác nhận lưu.'); return;
    }
    if (index < 0 || !trees[index]) throw new Error('Danh sách cây đã thay đổi. Hãy chọn lại cây trước khi đo tiếp.');
    // New target starts only after the previous save is acknowledged. Never replay a backlog into new corners.
    const nextCorner = (record.corner! < 4 ? record.corner! + 1 : 1) as CornerIndex;
    const nextTree = record.corner === 4 ? trees[index + 1] : trees[index];
    setCorner(nextCorner); setTreeId(nextTree.id); setSelectedAt(Date.now());
    setMessage(`Đã lưu ${record.locationName} · Góc ${record.corner}. Tiếp theo: ${nextTree.name} · Góc ${nextCorner}. Chờ bạn bấm đo trên máy.`);
  }

  useEffect(() => {
    if (!running || !tree || !selectedAt) return;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    const currentRevision = revision.current;
    const poll = async () => {
      if (disposed || currentRevision !== revision.current) return;
      if (operationBusy.current) { timer = setTimeout(poll, 1000); return; }
      operationBusy.current = true; setBusy(true);
      const controller = new AbortController(); request.current = controller;
      try {
        if (!navigator.onLine || document.hidden) throw new Error('Mất mạng hoặc màn hình đã ra nền. Hãy bắt đầu lại khi sẵn sàng.');
        const batch = await fetchFirebaseReadingsSince(garden.deviceId, selectedAt, controller.signal);
        if (disposed || currentRevision !== revision.current) return;
        if (batch.length > 1) throw new Error('Có nhiều lần đo mới cùng lúc. Đã dừng để tránh gán nhầm cây/góc; hãy kiểm tra từng bản ghi trước khi đo tiếp.');
        if (!batch.length) return;
        const record = recordForSelectedTree(garden, tree, batch[0], selectedAt, Date.now(), false, { corner, siteContext });
        setNutrients(nutrientDraft(record));
        setPreview(record); setIsExistingReading(false); setConfirmedQuality(false); setSourceTreeName(batch[0].data?.treeName || '');
        if (evaluateReadingQuality(record).isSuspectReading) {
          pause(readingQualityWarning(record), true); return;
        }
        // A measurement already assigned elsewhere must never advance this target.
        const duplicate = roomStorageService.getMeasurements().find(item => item.id === record.id);
        if (duplicate) throw new Error('Số đo này đã được lưu. Hãy bấm đo mới để tiếp tục đúng góc.');
        await persist(record, true, currentRevision);
      } catch (cause) {
        if (!disposed && currentRevision === revision.current) pause(cause instanceof Error ? cause.message : 'Chưa nhận được số đo. Hãy thử lại.', true);
      } finally {
        operationBusy.current = false;
        if (mounted.current) setBusy(false);
        if (!disposed && currentRevision === revision.current) timer = setTimeout(poll, 2500);
      }
    };
    timer = setTimeout(poll, 500);
    return () => { disposed = true; clearTimeout(timer); request.current?.abort(); };
  }, [running, treeId, corner, siteContext, selectedAt, garden.id, garden.deviceId]);

  async function refresh() {
    if (!tree || operationBusy.current || running) return;
    operationBusy.current = true; setBusy(true); setError(''); setMessage('Đang lấy số đo từ máy…');
    const currentRevision = revision.current;
    try {
      if (!garden.deviceId.trim()) throw new Error('Chọn máy đo của vườn trước khi lấy số đo.');
      const result = await fetchLatestFirebaseReading(undefined, garden.deviceId);
      const ts = result.data?.ts;
      const existing = !!ts && (!isReadingFresh(ts) || ts <= (selectedAt ?? Date.now()));
      const record = recordForSelectedTree(garden, tree, result, selectedAt ?? 0, Date.now(), existing, { corner, siteContext });
      if (!mounted.current || currentRevision !== revision.current) return;
      setPreview(record); setIsExistingReading(existing); setConfirmedTree(false); setConfirmedQuality(false);
      setNutrients(nutrientDraft(record));
      setSourceTreeName(result.data?.treeName || '');
      setMessage(existing ? 'Đây là số đo cũ. Cần xác nhận đúng cây và góc; ứng dụng giữ nguyên giờ đo gốc.' : 'Đã nhận số đo. Kiểm tra rồi bấm lưu.');
      if (evaluateReadingQuality(record).isSuspectReading) { setError(readingQualityWarning(record)); sound(true); }
    } catch (cause) {
      if (mounted.current && currentRevision === revision.current) { setPreview(null); setMessage(''); setError(cause instanceof Error ? cause.message : 'Chưa lấy được số đo.'); }
    } finally { operationBusy.current = false; if (mounted.current) setBusy(false); }
  }

  async function save() {
    if (!preview || !tree || preview.spotId !== tree.id || operationBusy.current || running
      || (isExistingReading && !confirmedTree) || (suspect && !confirmedQuality)) return;
    operationBusy.current = true; setBusy(true); setError('');
    const currentRevision = revision.current;
    try { await persist(applyNutrientDraft(preview, nutrients), false, currentRevision); }
    catch (cause) { if (mounted.current && currentRevision === revision.current) { setMessage(''); setError(cause instanceof Error ? cause.message : 'Chưa lưu được số đo.'); } }
    finally { operationBusy.current = false; if (mounted.current) setBusy(false); }
  }

  const today = records.filter(record => record.spotId === treeId && record.corner && !record.simulated && dayKey(record.timestamp) === dayKey(Date.now()));
  return <div className="fixed inset-0 z-[100] bg-black/50 flex items-center justify-center p-2 sm:p-4" style={viewport.height ? { top: viewport.top, bottom: 'auto', height: `min(${viewport.height}px, var(--cdg-safe-height))` } : undefined} role="dialog" aria-modal="true" aria-labelledby="legacy-realtime-title">
    <section data-measurement-screen className="bg-white rounded-2xl p-4 w-full max-w-md max-h-full min-w-0 overflow-y-auto overscroll-contain shadow-xl text-slate-900 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="legacy-realtime-title" className="text-xl font-bold text-emerald-900">Đo quanh tán cây</h2>
        <button type="button" onClick={() => { revision.current += 1; request.current?.abort(); onClose(); }} aria-label="Đóng màn hình đo" className="min-h-12 min-w-12 rounded-xl bg-slate-100">✕</button>
      </div>
      <div role="group" aria-label="Chế độ đo" className="grid grid-cols-2 gap-2">
        <button type="button" disabled={locked} aria-pressed={mode === 'crs'} onClick={() => { if (mode !== 'crs') { resetSelection(); setAutoEnabled(false); setMode('crs'); } }} className={`${button} border-emerald-200 aria-pressed:bg-emerald-900 aria-pressed:text-white`}>Đo CRS</button>
        <button type="button" disabled={locked} aria-pressed={mode === 'manual'} onClick={() => { resetSelection(); setAutoEnabled(false); setMode('manual'); }} className={`${button} border-emerald-200 aria-pressed:bg-emerald-900 aria-pressed:text-white`}>Nhập số đo đất</button>
        {!manualOnly && <button type="button" disabled={locked} aria-pressed={fullMeasurement} onClick={() => { resetSelection(); setMode('full'); }} className={`${button} col-span-2 border-emerald-200 aria-pressed:bg-emerald-900 aria-pressed:text-white`}>Đo toàn bộ cây</button>}
      </div>
      {mode === 'crs' ? <>
        <p className="text-sm text-slate-700">Dùng pH để xem CRS (Dự đoán độ linh động Cadimi).</p>
        <div role="group" aria-label="Cách đo CRS" className="grid grid-cols-2 gap-2">
          <button type="button" aria-pressed={crsMethod === 'paper'} onClick={() => setCrsMethod('paper')} className={`${button} border-emerald-200 aria-pressed:bg-emerald-100`}>Chọn màu giấy thử</button>
          <button type="button" aria-pressed={crsMethod === 'meter'} onClick={() => setCrsMethod('meter')} className={`${button} border-emerald-200 aria-pressed:bg-emerald-100`}>Nhập số máy đo pH</button>
        </div>
      </> : <p className="text-sm text-slate-700">{mode === 'manual' ? 'Nhập bộ số đo cho góc đã chọn. N, P và K có thể để trống.' : 'Dùng máy đo pH, EC, độ ẩm, nhiệt độ và N/P/K nếu máy có gửi.'}</p>}
      {fullMeasurement && !manualOnly && <label className="block text-sm font-bold">Máy đo của vườn
        <select aria-label="Máy đo của vườn" disabled={locked} value={selectedDeviceId} onChange={event => { resetSelection(); setSelectedDeviceId(event.target.value); if (event.target.value) onDeviceSelected?.(event.target.value); }} className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2">
          <option value="">Chọn máy đo</option>
          {[...new Set([profileGarden.deviceId, 'esp32-01'].filter(Boolean))].map(id => <option key={id} value={id}>Máy CDGuard · {id}</option>)}
        </select>
      </label>}
      {fullMeasurement && !manualOnly && <FieldProcess steps={['Chọn cây', 'Đo trên máy', 'Lưu điểm']} current={preview ? 2 : running || selectedAt ? 1 : 0} />}
      <label data-guide="measurement-tree" className="block text-sm font-bold">Cây cần đo
        <select disabled={locked} value={treeId} onChange={event => { resetSelection(); setTreeId(event.target.value); setCorner(1); }} className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-base">
          <option value="">{trees.length ? 'Chọn cây' : 'Chưa có cây trong vườn'}</option>
          {trees.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      <fieldset data-guide="measurement-corner"><legend className="mb-2 text-sm font-bold">{fullMeasurement ? 'Góc quanh tán · số đo hôm nay' : 'Góc lấy mẫu quanh tán'}</legend>
        <div className="grid grid-cols-4 gap-2">{corners.map(value => {
          const completed = today.filter(record => record.corner === value);
          const flagged = completed.some(record => evaluateReadingQuality(record).isSuspectReading);
          return <button type="button" key={value} disabled={locked} aria-pressed={corner === value} onClick={() => { resetSelection(); setCorner(value); }}
            style={{ paddingInline: 4 }} className={`${button} text-center text-sm ${corner === value ? 'border-emerald-900 bg-emerald-900 text-white ring-2 ring-emerald-700 ring-offset-2' : flagged ? 'border-purple-300 bg-purple-50 text-purple-900' : 'border-slate-300 bg-white text-slate-800'}`}>
            <span className="whitespace-nowrap">Góc {value}</span>{mode !== 'crs' && <span className="mt-1 block text-[11px] font-medium">{completed.length ? flagged ? '⚠ Cần kiểm tra' : '✓ Đã lưu' : 'Chưa đo'}</span>}
          </button>;
        })}</div>
      </fieldset>
      {mode === 'crs' ? <div key={JSON.stringify([garden.id, treeId, corner, crsMethod])}><ManualPhInput garden={garden} treeId={treeId} corner={corner} mode={crsMethod} /></div> : mode === 'manual' ? <>
        <form key={`${treeId}:${corner}`} className="space-y-3" onSubmit={event => {
          event.preventDefault();
          if (!tree) return;
          setError('');
          const form = event.currentTarget;
          try {
            const record = storeTreeRecord(manualSoilRecord(garden, tree, corner, new FormData(form)));
            setRecords(roomStorageService.getMeasurements(garden.id));
            const savedRevision = ++revision.current;
            const label = `${tree.name} · Góc ${corner}`;
            const signedIn = moduleChatAccount() !== 'guest-device';
            setMessage(`Đã lưu trên máy: ${label}.${signedIn ? ' Đang gửi Firebase…' : ''}`);
            onReadingSaved?.({ ...garden, ph: record.ph, ec: record.ec, moisture: record.moisture, temperature: record.temperature, lastUpdated: record.timestamp });
            form.reset();
            if (signedIn) void syncTreeRecord(record).then(synced => {
              if (mounted.current && revision.current === savedRevision) {
                setMessage(synced ? `Đã đồng bộ Firebase: ${label}.` : `Đã lưu trên máy: ${label}. Chờ đồng bộ Firebase.`);
              }
            });
          } catch (cause) { setError((cause as Error).message); }
        }}>
          <div className="grid grid-cols-2 gap-2">
            {([['ph','pH'],['ec','EC (dS/m)'],['moisture','Độ ẩm (%)'],['temperature','Nhiệt độ (°C)'],['n','N (mg/kg)'],['p','P (mg/kg)'],['k','K (mg/kg)']] as const)
              .map(([key,label],index) => <label key={key} className="min-w-0 text-sm font-bold">{label}<input name={key} inputMode="decimal" required={index < 4} className="mt-1 min-h-12 w-full rounded-lg border px-2 text-base" /></label>)}
          </div>
          <button type="submit" disabled={!tree} className="cdg-primary-button w-full">Lưu số đo vào cây</button>
        </form>
        {message && <p role="status">{message}</p>}
        {error && <p role="alert" className="rounded-lg bg-amber-50 p-3">{error}</p>}
      </> : <>
      {treeId && <PhIndexPanel compact garden={garden} reading={preview ?? records.find(row=>row.spotId===treeId)} />}
      <details className="cdg-disclosure"><summary>Hướng dẫn đo</summary><MeasurementVideoGuideButton disabled={running || busy} /><MeasurementHelp hasTree={!!treeId} prepared={!!selectedAt} hasReading={!!preview} locked={running || busy} /></details>
      <div data-guide="measurement-context"><OptionalSiteContextField value={siteContext} disabled={locked} onChange={value => { resetSelection(); setSiteContext(value); }} /></div>
      <label className="flex items-start gap-3 rounded-xl border border-slate-300 bg-slate-50 p-3">
        <input type="checkbox" role="switch" checked={autoEnabled} disabled={busy || running || garden.deviceId !== 'esp32-01'} onChange={event => { resetSelection(); setAutoEnabled(event.target.checked); }} className="mt-1 h-6 w-6 shrink-0 accent-emerald-800" />
        <span className="text-sm"><b className="block">Đo tuần tự rảnh tay</b>Góc 1 → 4 → cây kế tiếp. Tự dừng nếu số đo cần kiểm tra.</span>
      </label>
      {running ? <div className="space-y-2 rounded-xl border border-emerald-300 p-3" role="status">
        <p className="font-bold">Đang chờ: {tree?.name} · Góc {corner}</p><p className="text-sm">{busy ? 'Đang đọc hoặc lưu số đo…' : 'Bấm đo trên máy. Giữ màn hình này mở.'}</p>
        <button type="button" onClick={() => pause('Bạn đã tạm dừng. Những bản ghi đã lưu vẫn được giữ.')} className={`${button} w-full border-amber-400 bg-amber-50 text-amber-950`}>Tạm dừng đo rảnh tay</button>
      </div> : <button data-guide="measurement-start" type="button" disabled={busy} onClick={start} className={`${button} w-full border-emerald-800 bg-emerald-800 text-white`}>
        {!tree ? '1. Chọn cây để bắt đầu' : autoEnabled ? 'Bắt đầu đo rảnh tay' : '1. Bắt đầu đo góc đã chọn'}</button>}
      {!running && <button data-guide="measurement-receive" type="button" disabled={!tree || busy} onClick={() => void refresh()} className={`${button} w-full border-slate-300`}>Lấy số đo gần nhất</button>}
      {preview && <div className={`rounded-xl border p-3 text-sm space-y-2 ${suspect ? 'bg-purple-50 border-purple-300 text-purple-950' : 'bg-slate-50 border-slate-300'}`}>
        <p className="font-bold">{preview.locationName} · Góc {preview.corner}</p>
        <p>Đo lúc {new Date(preview.timestamp).toLocaleString('vi-VN')}</p>
        <div className="grid grid-cols-2 gap-2 text-base font-semibold"><p>pH {preview.ph.toFixed(2)}</p><p>EC {preview.ec.toFixed(3)} dS/m</p><p>Ẩm {preview.moisture}%</p><p>Nhiệt {preview.temperature}°C</p></div>
        {displayMode === 'farmer' && <p className="text-sm font-semibold">pH — {describePh(preview.ph)}. EC — {describeEc(preview.ec)}; chưa đủ để kết luận độ mặn đất.</p>}
        <NutrientEstimatesPanel reading={preview} />
        {!running && <details className="cdg-disclosure"><summary>Bổ sung N / P / K · tùy chọn</summary><NutrientInputs value={nutrients} onChange={setNutrients} disabled={busy || records.some(row => row.id === preview.id)} /></details>}
        {suspect && <p className="font-semibold">{readingQualityWarning(preview)}</p>}
        {evaluateReadingQuality(preview).qualityFlags.includes('QUANTIZED_EC_59_118') && <p className="rounded-lg border border-amber-300 bg-amber-50 p-2 text-amber-950">EC gần 59 hoặc 118 µS/cm. Ghi chú theo dõi bước nhảy của đầu đo; riêng cờ này không dừng lưu tự động.</p>}
        {sourceTreeName && <p>Nhãn trên máy: {sourceTreeName}</p>}
      </div>}
      {preview && isExistingReading && <label className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
        <input type="checkbox" checked={confirmedTree} onChange={event => setConfirmedTree(event.target.checked)} className="mt-1 h-6 w-6 shrink-0" />
        <span>Tôi xác nhận số đo cũ lúc {new Date(preview.timestamp).toLocaleString('vi-VN')} thuộc {tree?.name}, Góc {corner}. Máy không tự chứng minh vị trí này.</span>
      </label>}
      {preview && suspect && <label className="flex items-start gap-3 rounded-xl border border-purple-300 bg-purple-50 p-3 text-sm text-purple-950">
        <input type="checkbox" checked={confirmedQuality} onChange={event => setConfirmedQuality(event.target.checked)} className="mt-1 h-6 w-6 shrink-0" />
        <span>Tôi đã kiểm tra thực tế và đầu kim; vẫn muốn lưu số đo này kèm ghi chú cần kiểm tra. Luồng rảnh tay tiếp tục ở trạng thái dừng.</span>
      </label>}
      {preview && !running && <button type="button" disabled={busy || (isExistingReading && !confirmedTree) || (suspect && !confirmedQuality)} onClick={() => void save()}
        className={`${button} w-full text-white ${suspect ? 'bg-purple-800 border-purple-800' : 'bg-emerald-800 border-emerald-800'}`}>{suspect ? 'Lưu và đánh dấu cần kiểm tra' : 'Lưu số đo vào cây'}</button>}
      {message && <p role="status" className="text-sm leading-relaxed text-slate-700">{displayText(message, displayMode)}</p>}
      {error && <p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm leading-relaxed text-amber-950">{displayText(error, displayMode)}</p>}
      <details className="cdg-disclosure text-sm text-slate-600"><summary>Lưu ý khi đo</summary><p>Đối chiếu đúng cây, góc và số trên máy. Bật âm thanh để nghe báo; số đo nghi ngờ vẫn có cảnh báo trên màn hình.</p></details>
      </>}
    </section>
  </div>;
}
