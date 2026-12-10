import {ManualPhInput} from './ManualPhInput';
import { MeasurementHelp } from './MeasurementHelp';
import { FieldProcess } from './FieldProcess';
import { MeasurementVideoGuideButton } from './MeasurementVideoGuide';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ExpectedReading, fetchRealtimeReading, RealtimeReading } from '../services/realtimeReading';
import { Garden, CornerIndex, SiteContext } from '../types';
import { OptionalSiteContextField } from './OptionalSiteContextField';
import { roomStorageService } from '../services/roomStorageService';
import { applyRealtimeToTree } from '../services/saveRealtimeTree';
import { useDisplayMode } from '../services/displayMode';
import { ensureGarden, ensureTree, setDeviceTarget, startSession } from '../data/firebaseRepository';
import { ensureFirebaseIdentity } from '../services/firebaseService';
import { queueMeasurement, syncMeasurementOutbox, pendingMeasurements } from '../services/measurementOutboxService';
import { SoilPreset } from '../data/schemaV2';
import { NutrientEstimatesPanel } from './NutrientEstimatesPanel';
import { readNutrientEstimates, emptyNutrientDraft, nutrientDraft } from '../services/nutrientEstimates';
import { normalizeSoilTexture } from '../config/soilParams';
import { normalizeLimingHistory } from '../services/gardenLiming';
import { PhIndexPanel } from './PhIndexPanel';
import { NutrientInputs } from './NutrientInputs';

export function RealtimeReadingModal({ onClose, garden, initialTreeId, onReadingSaved }: {
  onClose: () => void; garden: Garden; initialTreeId?: string; onReadingSaved?: (garden: Garden) => void;
}) {
  const displayMode = useDisplayMode();
  const [reading, setReading] = useState<RealtimeReading | null>(null);
  const [nutrients, setNutrients] = useState(emptyNutrientDraft);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [savedId, setSavedId] = useState<string | null>(null);
  const previewTarget = useRef<ExpectedReading | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);
  const preparing = useRef(false);
  const [isPreparing, setIsPreparing] = useState(false);
  const preparedTarget = useRef<{ key: string; ownerUid: string; expected: ExpectedReading } | null>(null);
  const trees = useMemo(() => roomStorageService.getTreeLocations(garden.id), [garden.id]);
  const [selectedTreeId, setSelectedTreeId] = useState(initialTreeId || '');
  const [corner, setCorner] = useState<CornerIndex>(1);
  const [siteContext, setSiteContext] = useState<SiteContext | undefined>(undefined);
  const [soilPreset, setSoilPreset] = useState<SoilPreset>('am');
  const [depthCm, setDepthCm] = useState(20);
  const [targetStatus, setTargetStatus] = useState('');
  const targetKey = `${garden.id}:${selectedTreeId}:${soilPreset}:${depthCm}:${corner}:${siteContext || ''}`;
  const currentTargetKey = useRef(targetKey);
  currentTargetKey.current = targetKey;

  const prepareTarget = useCallback(async () => {
    if (preparing.current || savingRef.current || request.current) return;
    if (!trees.some(item => item.id === selectedTreeId)) {
      setError('Chọn cây cần đo ở phía trên. Bối cảnh không bắt buộc.');
      const picker = document.querySelector<HTMLSelectElement>('[data-measurement-screen] [data-guide="measurement-tree"] select');
      picker?.scrollIntoView({ block: 'center' }); picker?.focus({ preventScroll: true });
      return;
    }
    preparing.current = true;
    setIsPreparing(true);
    setError('');
    setReading(null);
    setSavedId(null);
    setMessage('');
    preparedTarget.current = null;
    previewTarget.current = null;
    const tree = trees.find(item => item.id === selectedTreeId);
    const key = targetKey;
    try {
      if (!tree) throw new Error('Hãy chọn cây trước khi lấy số đo.');
      setTargetStatus('Đang gửi cây đã chọn lên hệ thống…');
      const ownerUid = await ensureFirebaseIdentity();
      const gardenId = await ensureGarden(garden.id, {
        name: garden.name, crop: garden.crop || 'durian', areaM2: Math.max(0, garden.area * 1000),
        soilTexture: normalizeSoilTexture(garden.soilTexture), careProfile: garden.careProfile,
        limingHistory: normalizeLimingHistory(garden.limingHistory),
      });
      if (currentTargetKey.current !== key) throw new Error('Đã đổi cây. Hãy gửi lựa chọn mới.');
      const treeId = await ensureTree(gardenId, tree.id, {
        code: tree.name || `Cây ${tree.spotNumber}`, bed: tree.row, careStage: tree.careStage,
        plantedYear: tree.treeAge > 0 ? new Date().getFullYear() - tree.treeAge : undefined, note: tree.notes,
      });
      if (currentTargetKey.current !== key) throw new Error('Đã đổi cây. Hãy gửi lựa chọn mới.');
      const sessionId = await startSession({ gardenId, deviceId: garden.deviceId, fw: 'legacy-bridge-v1.1' });
      if (currentTargetKey.current !== key) throw new Error('Đã đổi cây. Hãy gửi lựa chọn mới.');
      const selectedAt = await setDeviceTarget(garden.deviceId, { gardenId, treeId, sessionId, soilPreset, depthCm, corner });
      if (currentTargetKey.current !== key) throw new Error('Đã đổi cây. Hãy gửi lựa chọn mới.');
      preparedTarget.current = { key, ownerUid, expected: { deviceId: garden.deviceId, gardenId, treeId, sessionId, selectedAt, corner } };
      setTargetStatus(`Đã gửi cây ${tree.name} lên hệ thống. Chờ máy đo xác nhận bằng bản ghi cùng phiên.`);
    } catch (cause) {
      if (currentTargetKey.current === key) setError(cause instanceof Error ? cause.message : 'Chưa gửi được cây đã chọn.');
    } finally {
      preparing.current = false;
      setIsPreparing(false);
    }
  }, [corner, depthCm, garden, selectedTreeId, soilPreset, targetKey, trees]);

  const refresh = async () => {
    if (request.current || savingRef.current || preparing.current) return;
    const controller = new AbortController();
    const key = targetKey;
    request.current = controller;
    setBusy(true);
    setError('');
    setMessage('Đang lấy số đo từ máy…');
    try {
      const tree = trees.find(item => item.id === selectedTreeId);
      if (!tree) throw new Error('Hãy chọn cây trước khi lấy số đo.');
      const expected = preparedTarget.current?.key === key ? preparedTarget.current.expected : undefined;
      if (!expected) throw new Error('Hãy gửi cây đã chọn lên hệ thống trước khi bấm nút máy.');
      if (controller.signal.aborted || currentTargetKey.current !== key) return;
      const latest = await fetchRealtimeReading(controller.signal, expected);
      if (controller.signal.aborted || currentTargetKey.current !== key) return;
      if (siteContext && latest.siteContext && siteContext !== latest.siteContext) throw new Error('Bối cảnh máy gửi khác lựa chọn. Hãy kiểm tra lại trước khi lưu.');
      previewTarget.current = expected;
      setReading({ ...latest, ...(siteContext ? { siteContext } : {}) });
      setNutrients(nutrientDraft(latest));
      setSavedId(null);
      setMessage(`Đã nhận số đo cho ${tree.name}. Kiểm tra kết quả rồi bấm Lưu dữ liệu lên hệ thống.`);
    } catch (e) {
      if (!controller.signal.aborted) setError(e instanceof Error && e.name !== 'AbortError' && e.name !== 'TypeError'
        ? e.message : 'Chưa nhận được số đo. Kiểm tra kết nối và bấm lại.');
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  };
  const save = async () => {
    if (savingRef.current || request.current || preparing.current || !reading || savedId === reading.measurementId) return;
    const tree = trees.find(item => item.id === selectedTreeId);
    const expected = previewTarget.current;
    if (!tree || !expected || preparedTarget.current?.key !== targetKey || preparedTarget.current.expected !== expected) {
      setError('Hãy lấy lại số đo đúng cây và phiên trước khi lưu.');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setError('');
    setMessage('Đang lưu dữ liệu lên hệ thống…');
    let storedLocally = false;
    let queuedLocally = false;
    try {
      // Local history changes only after the user explicitly presses Save.
      const record = applyRealtimeToTree(garden, tree, reading, Date.now(), expected, nutrients);
      storedLocally = true;
      queueMeasurement({ ownerUid: preparedTarget.current.ownerUid, gardenId: expected.gardenId, recordId: record.id, payload: {
        corner: record.corner, siteContext: record.siteContext, qualityFlags: record.qualityFlags,
        measurementId: reading.measurementId, treeId: expected.treeId, sessionId: expected.sessionId,
        deviceId: reading.deviceId, tsDevice: reading.ts,
        ...readNutrientEstimates(record), ph: record.ph, ec: record.ec, moisture: record.moisture, temp: record.temperature,
        nutrientSources: record.nutrientSources, sensorNutrients: record.sensorNutrients,
        indexVersion: record.indexVersion, phIndex: record.phIndex,
        raw: { n: reading.sampleCount || 1, std: { ph: 0, ec: 0, moisture: 0, temp: 0 } },
        quality: { soilPreset, depthCm, tiltDeg: 0, insertTries: 1, pilotUsed: false,
          mudFoot: false, battV: 0, stable: false, score: 0 },
        crs: null, simulated: false,
      } });
      queuedLocally = true;
      await syncMeasurementOutbox();
      if (pendingMeasurements().some(item => item.recordId === record.id)) throw new Error('Chờ kết nối hệ thống.');
      roomStorageService.saveMeasurements(roomStorageService.getStoredMeasurements().map(item => item.id === record.id
        ? { ...item, syncedToCloud: true } : item));
      setSavedId(reading.measurementId || record.id);
      onReadingSaved?.({ ...garden, ph: record.ph, ec: record.ec, moisture: record.moisture,
        temperature: record.temperature, hasVerifiedReading: true, lastUpdated: record.timestamp });
      setMessage(`Đã lưu dữ liệu ${tree.name} lên hệ thống.`);
    } catch (cause) {
      setMessage('');
      setError(storedLocally
        ? `Đã giữ số đo ${tree.name} trên điện thoại, chưa lưu được lên hệ thống. ${queuedLocally ? 'Ứng dụng sẽ thử lại khi có mạng; bạn cũng có thể bấm Lưu lại.' : 'Chưa tạo được hàng đợi lưu; hãy kiểm tra bộ nhớ và bấm Lưu lại.'}`
        : cause instanceof Error ? cause.message : 'Chưa lưu được số đo. Hãy lấy lại dữ liệu.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  useEffect(() => () => { request.current?.abort(); request.current = null; }, []);

  return <div className="fixed inset-0 z-[100] bg-black/50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="realtime-title">
    <section data-measurement-screen className="bg-white rounded-2xl p-5 w-full max-w-md max-h-[90vh] overflow-y-auto shadow-xl text-slate-900">
      <div className="flex items-center justify-between gap-3 mb-3">
        <h2 id="realtime-title" className="text-xl font-bold text-emerald-900">Đo cây · Lưu dữ liệu</h2>
        <button disabled={saving || isPreparing} onClick={onClose} aria-label="Đóng màn hình đo" className="min-h-12 min-w-12 rounded-xl bg-slate-100 font-bold disabled:opacity-40">✕</button>
      </div>
      <div className="mb-4"><FieldProcess steps={['Chọn cây', 'Đo trên máy', 'Lưu điểm']} current={savedId ? 3 : reading ? 2 : targetStatus ? 1 : 0} /></div>
      <label data-guide="measurement-tree" className="block text-sm font-bold text-slate-700 mb-3">Cây cần đo
        <select disabled={saving || isPreparing} value={selectedTreeId} onChange={event => { request.current?.abort(); preparedTarget.current = null; previewTarget.current = null; setReading(null); setSavedId(null); setMessage(''); setError(''); setSelectedTreeId(event.target.value); setTargetStatus(''); }} className="mt-1 w-full rounded-xl border border-emerald-300 bg-white px-3 py-3 font-medium">
          <option value="">{trees.length === 0 ? 'Chưa có cây — hãy thêm cây trước' : 'Chọn cây cần đo'}</option>
          {trees.map(tree => <option key={tree.id} value={tree.id}>{tree.name}</option>)}
        </select>
      </label>
      <fieldset data-guide="measurement-corner" className="mb-3"><legend className="text-sm font-bold">Góc quanh tán</legend>
        <div className="grid grid-cols-4 gap-2 mt-2">{([1, 2, 3, 4] as CornerIndex[]).map(value => <button key={value} type="button" disabled={saving || isPreparing}
          aria-pressed={corner === value} onClick={() => { request.current?.abort(); preparedTarget.current = null; previewTarget.current = null;
            setReading(null); setSavedId(null); setMessage(''); setError(''); setTargetStatus(''); setCorner(value); }}
          className={`min-h-12 rounded-xl border font-bold ${corner === value ? 'bg-emerald-900 text-white' : 'bg-white text-emerald-900'}`}>Góc {value}</button>)}</div>
      </fieldset>
      <details className="cdg-disclosure"><summary>Hướng dẫn đo</summary><MeasurementVideoGuideButton disabled={saving || isPreparing || busy} /><MeasurementHelp hasTree={!!selectedTreeId} prepared={preparedTarget.current?.key === targetKey} hasReading={!!reading} locked={busy || saving || isPreparing} /></details>
      <ManualPhInput garden={garden} treeId={selectedTreeId} corner={corner} disabled={busy || saving || isPreparing} />
      <div data-guide="measurement-context"><OptionalSiteContextField value={siteContext} disabled={saving || isPreparing || busy} onChange={value => {
        request.current?.abort(); preparedTarget.current = null; previewTarget.current = null;
        setReading(null); setSavedId(null); setMessage(''); setError(''); setTargetStatus(''); setSiteContext(value);
      }} /></div>
      <div className="grid grid-cols-2 gap-2 mb-3">
        <label className="text-sm font-bold text-slate-700">Tình trạng đất
          <select disabled={saving || isPreparing} value={soilPreset} onChange={event => { request.current?.abort(); preparedTarget.current = null; previewTarget.current = null; setReading(null); setSavedId(null); setMessage(''); setError(''); setSoilPreset(event.target.value as SoilPreset); setTargetStatus(''); }} className="mt-1 w-full rounded-xl border border-emerald-300 bg-white px-3 py-3">
            <option value="kho">Khô</option><option value="cung">Cứng</option><option value="am">Ẩm</option>
            <option value="nut">Nứt</option><option value="uot">Ướt</option><option value="mem">Mềm/bùn</option>
          </select>
        </label>
        <label className="text-sm font-bold text-slate-700">Độ sâu
          <select disabled={saving || isPreparing} value={depthCm} onChange={event => { request.current?.abort(); preparedTarget.current = null; previewTarget.current = null; setReading(null); setSavedId(null); setMessage(''); setError(''); setDepthCm(Number(event.target.value)); setTargetStatus(''); }} className="mt-1 w-full rounded-xl border border-emerald-300 bg-white px-3 py-3">
            <option value={20}>0–20 cm</option><option value={40}>20–40 cm</option>
          </select>
        </label>
      </div>
      {targetStatus && <p className="text-sm text-emerald-700 mb-3">{targetStatus}</p>}
      <button data-guide="measurement-start" disabled={isPreparing || busy || saving} onClick={() => void prepareTarget()} className="w-full mb-3 rounded-xl border border-emerald-900 bg-emerald-900 py-3 font-bold text-white disabled:opacity-50">{isPreparing ? 'Đang gửi cây…' : !selectedTreeId ? '1. Chọn cây để bắt đầu' : '1. Gửi cây & bắt đầu'}</button>
      <div aria-live="polite">
        {busy && <p className="text-blue-700 mb-3">Đang lấy số đo…</p>}
        {error && <p className="text-amber-800 mb-3">{error}</p>}
        {!busy && !error && message && <p className="text-emerald-800 mb-3">{message}</p>}
        {reading && <>
          <div className="grid grid-cols-2 gap-3 my-4">
            {[
              ['pH', reading.ph, ''], ['EC', reading.ec, 'µS/cm'],
              ['Độ ẩm', reading.moisture, '%'], ['Nhiệt độ', reading.temp, '°C'],
            ].map(([label, value, unit]) => <div key={label} className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
              <p className="text-sm text-slate-600">{label}</p>
              <p className="text-2xl font-bold mt-1">{value} <span className="text-sm">{unit}</span></p>
            </div>)}
          </div>
          <NutrientEstimatesPanel reading={reading} />
          <details className="cdg-disclosure"><summary>Bổ sung N / P / K · tùy chọn</summary><NutrientInputs value={nutrients} onChange={setNutrients} disabled={saving || !!savedId} /></details>
          <PhIndexPanel garden={garden} reading={{id:reading.measurementId || reading.key,gardenId:reading.gardenId || garden.id,spotId:reading.treeId || selectedTreeId,ph:reading.ph,timestamp:reading.ts,deviceId:reading.deviceId,simulated:false}} />
          <p className="text-sm">Máy: {displayMode === 'research' ? reading.deviceId : 'CDGuard'}</p>
          <p className="text-sm font-semibold">Thời điểm đo gốc: {new Date(reading.ts).toLocaleString('vi-VN')}</p>
          {Date.now() - reading.ts > 5 * 60000 && <p className="text-slate-600 text-sm mt-2">Đang xem lần đo trước. Đo lại để cập nhật cây.</p>}
        </>}
      </div>
      <button data-guide="measurement-receive" disabled={busy || saving || isPreparing || !selectedTreeId || preparedTarget.current?.key !== targetKey} onClick={() => void refresh()} className="w-full mt-5 rounded-xl bg-emerald-700 text-white font-bold py-3 disabled:opacity-50">{busy ? 'Đang nhận dữ liệu…' : '2. Lấy số đo từ máy'}</button>
      <button disabled={!reading || busy || isPreparing || saving || savedId === reading?.measurementId} onClick={() => void save()} className="w-full mt-3 rounded-xl bg-emerald-900 text-white font-bold py-3 disabled:opacity-50">{saving ? 'Đang lưu lên hệ thống…' : savedId ? 'Đã lưu lên hệ thống' : '3. Lưu số đo'}</button>
    </section>
  </div>;
}
