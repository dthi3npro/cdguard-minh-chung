import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Camera, CheckCircle2, ImagePlus, Sparkles } from 'lucide-react';
import { cameraError } from '../services/hardwareFeedback';
import { LEAF_CROPS, LEAF_DISEASES, LEAF_KNOWLEDGE_UPDATED, detectCrop, getLeafDisease, type CropId } from '../data/leafDiseaseCatalog';
import { analyzeLeafHealth, type LeafHealthAnalysis } from '../services/leafHealthService';
import { recognizeLeafCrop, type CropRecognition } from '../services/leafCropRecognition';
import { validateLeafImage } from '../services/leafImage';
import { fieldJournal } from '../services/fieldJournalService';
import { roomStorageService } from '../services/roomStorageService';
import { latestTreeReading } from '../services/treeContext';
import { evaluateReadingQuality, normalizeMeasurementMetadata } from '../utils/crsCalculator';

const ERRORS: Record<string, string> = {
  INVALID_IMAGE: 'Hãy chọn ảnh JPG, PNG hoặc ảnh chụp từ camera.',
  IMAGE_TOO_LARGE: 'Ảnh vượt quá 10 MB. Hãy chọn ảnh nhỏ hơn.',
  MODEL_UNAVAILABLE: 'Chưa mở được bộ nhận dạng. Hãy thử lại; nếu còn lỗi, cập nhật CDGuard lên bản mới nhất. Trên web, cần mạng để tải bộ nhận dạng lần đầu.',
  INVALID_AI_RESPONSE: 'Chưa đọc được kết quả nhận dạng. Hãy thử lại với ảnh rõ hơn.',
};
const RETAKE: Record<string, string> = {
  IMAGE_TOO_SMALL: 'Ảnh quá nhỏ. Hãy chụp lại lá rõ nét, ít nhất 128 × 128 điểm ảnh.',
  IMAGE_READ_FAILED: 'Không đọc được ảnh. Hãy thử ảnh JPG hoặc chụp lại bằng camera.',
  IMAGE_POOR_QUALITY: 'Ảnh quá tối hoặc quá sáng. Hãy chụp lại dưới ánh sáng tự nhiên.',
  IMAGE_BLURRY: 'Ảnh chưa rõ nét. Hãy chụp lại một lá rõ nét, đủ sáng và chiếm phần lớn khung hình.',
  LEAF_PHOTO_UNCLEAR: 'Chưa xác nhận được ảnh lá. Hãy chụp lại một lá rõ nét, tránh để thân cây, đất hoặc bàn tay chiếm khung hình.',
  LEAF_CROP_UNCLEAR: 'Chưa nhận ra loại cây trong ảnh. Hãy chụp lại một lá rõ nét và chiếm phần lớn khung hình.',
  LEAF_CROP_MISMATCH: 'Ảnh có dấu hiệu khác loại cây đã chọn. Hãy chụp lại lá đúng loại cây.',
};

export function LeafPhotoPanel({ gardenId, gardenCrop, initialTreeId }: { gardenId: string; gardenCrop: string; initialTreeId?: string }) {
  const [crop, setCrop] = useState<CropId | ''>('');
  const [customCrop, setCustomCrop] = useState('');
  const [manualOpen, setManualOpen] = useState(false);
  const [cropConfirmed, setCropConfirmed] = useState(false);
  const [recognition, setRecognition] = useState<CropRecognition | null>(null);
  const [recognizing, setRecognizing] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [photoUrl, setPhotoUrl] = useState('');
  const [scanning, setScanning] = useState(false);
  const [analysis, setAnalysis] = useState<LeafHealthAnalysis | null>(null);
  const [error, setError] = useState('');
  const [retakeMessage, setRetakeMessage] = useState('');
  const [treeId, setTreeId] = useState(initialTreeId || '');
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveSoilContext, setSaveSoilContext] = useState(true);
  const [confirmedLeafLabel, setConfirmedLeafLabel] = useState('');
  const soil = treeId ? latestTreeReading(gardenId, treeId) : undefined;
  const hasSoilConcern = soil && (soil.ph < 5.5 || soil.moisture > 80);
  const trees = roomStorageService.getTreeLocations(gardenId);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const requestId = useRef(0);
  const base = import.meta.env.BASE_URL;
  const cropInfo = LEAF_CROPS.find(item => item.id === crop);
  const diseases = LEAF_DISEASES.filter(item => item.crop === crop);

  useEffect(() => {
    requestId.current++;
    setFile(null);
    setConfirmedLeafLabel(''); setSaveSoilContext(true);
    setPhotoUrl('');
    setAnalysis(null);
    setError('');
    setRetakeMessage('');
    setTreeId(initialTreeId || ''); setSaved(false);
    setScanning(false);
    setCrop(''); setCustomCrop(''); setManualOpen(false); setCropConfirmed(false);
    setRecognition(null); setRecognizing(false);
    return () => { requestId.current++; };
  }, [gardenId, gardenCrop, initialTreeId]);
  useEffect(() => () => { if (photoUrl) URL.revokeObjectURL(photoUrl); }, [photoUrl]);

  function showPhotoError(caught: unknown, fallback: string) {
    const code = caught instanceof Error ? caught.message : '';
    if (RETAKE[code]) setRetakeMessage(RETAKE[code]);
    else setError(ERRORS[code] || fallback);
  }

  function choosePhoto(selected?: File) {
    if (!selected) return;
    requestId.current++;
    const id = requestId.current;
    setAnalysis(null);
    setConfirmedLeafLabel('');
    setSaved(false);
    setError('');
    setRetakeMessage('');
    setScanning(false);
    setCrop(''); setCustomCrop(''); setManualOpen(false); setCropConfirmed(false);
    setRecognition(null); setRecognizing(false);
    try {
      validateLeafImage(selected);
      setFile(selected);
      setPhotoUrl(URL.createObjectURL(selected));
      setRecognizing(true);
      void recognizeLeafCrop(selected).then(result => {
        if (id !== requestId.current) return;
        if (result.uncertain) setRetakeMessage(RETAKE.LEAF_CROP_UNCLEAR);
        else setRecognition(result);
      }).catch(caught => {
        if (id === requestId.current) showPhotoError(caught, 'Chưa gợi ý được loại cây. Hãy thử lại với ảnh lá rõ hơn.');
      }).finally(() => { if (id === requestId.current) setRecognizing(false); });
    } catch (caught) {
      setFile(null);
      setPhotoUrl('');
      setError(ERRORS[caught instanceof Error ? caught.message : ''] || 'Không mở được ảnh này.');
    }
  }

  async function analyze() {
    if (!file || !crop || !cropConfirmed || scanning || retakeMessage) return;
    const id = ++requestId.current;
    setScanning(true);
    setConfirmedLeafLabel('');
    setSaved(false);
    setAnalysis(null);
    setError('');
    try {
      const result = await analyzeLeafHealth(file, crop);
      if (id !== requestId.current) return;
      if (result.status === 'unclear') setRetakeMessage(result.recommendedActions[0]);
      else setAnalysis(result);
    } catch (caught) {
      if (id === requestId.current) showPhotoError(caught, 'Không phân tích được ảnh lúc này. Hãy thử lại.');
    } finally {
      if (id === requestId.current) setScanning(false);
    }
  }

  function chooseKnownCrop(next: CropId) {
    requestId.current++;
    setRecognizing(false);
    setConfirmedLeafLabel('');
    setCrop(next); setCustomCrop(''); setManualOpen(false); setCropConfirmed(true);
    setAnalysis(null); setSaved(false); setError('');
  }

  function chooseCustomCrop() {
    if (customCrop.trim().length < 2) return;
    const known = detectCrop(customCrop.trim());
    if (known) { chooseKnownCrop(known); return; }
    requestId.current++;
    setRecognizing(false);
    setCrop(''); setCropConfirmed(true); setAnalysis(null); setSaved(false); setError('');
  }

  async function savePhoto() {
    if (!file || retakeMessage || analysis?.status === 'unclear' || (!analysis && !(cropConfirmed && !crop && customCrop.trim()))
      || !trees.some(tree => tree.id === treeId) || saving || saved) return;
    if (analysis && soil && saveSoilContext && !confirmedLeafLabel.trim()) { setError('Hãy ghi nhãn bạn xác nhận, hoặc ghi Chưa xác định; cũng có thể bỏ chọn lưu đối chiếu đất.'); return; }
    setSaving(true); setError('');
    const version = requestId.current;
    try {
      const image = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 1000 / Math.max(image.width, image.height));
      canvas.width = Math.round(image.width * scale); canvas.height = Math.round(image.height * scale);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Không chuẩn bị được ảnh để lưu.');
      context.drawImage(image, 0, 0, canvas.width, canvas.height); image.close();
      if (version !== requestId.current) return;
      const note = analysis
        ? `${LEAF_CROPS.find(item => item.id === crop)?.name || 'Chưa rõ cây'} (người dùng xác nhận).\n${analysis.title}\nĐiểm nhóm ảnh: ${analysis.confidence}/100.\n${analysis.recommendedActions.join('\n')}\n${analysis.note}`
        : `Ảnh lá ${customCrop.trim()} do người dùng xác nhận. CDGuard chưa có model bệnh cho cây này; chưa đưa ra chẩn đoán.`;
      const comparison = analysis && soil && saveSoilContext ? {
        modelVersion: analysis.modelVersion, predictedClassId: analysis.candidates[0]?.classId,
        predictedLabel: analysis.candidates[0] ? getLeafDisease(analysis.candidates[0].classId)?.name || analysis.title : analysis.title,
        userConfirmedLabel: confirmedLeafLabel.trim(), confidence: analysis.confidence, reviewStatus: 'unreviewed' as const,
        soil: { readingId: soil.id, measuredAt: soil.timestamp, ph: soil.ph, ec: soil.ec, moisture: soil.moisture,
          temp: soil.temperature, crs: soil.crs, ...normalizeMeasurementMetadata(soil), qualityFlags: evaluateReadingQuality(soil).qualityFlags },
      } : undefined;
      const text = comparison ? `${note}\n\nĐối chiếu do người dùng lưu (chưa thẩm định): ${comparison.userConfirmedLabel}.\nĐất đo lúc ${new Date(comparison.soil.measuredAt).toLocaleString('vi-VN')}: pH ${comparison.soil.ph}, EC ${comparison.soil.ec} dS/m, ẩm ${comparison.soil.moisture}%.` : note;
      const leafAnalysis = analysis ? { modelVersion: analysis.modelVersion, status: analysis.status, title: analysis.title,
        classId: analysis.candidates[0]?.classId, confidence: analysis.confidence } : undefined;
      fieldJournal.addNote({ gardenId, treeId, kind: 'photo', photo: canvas.toDataURL('image/jpeg', .72), text, leafComparison: comparison, leafAnalysis });
      setSaved(true);
    } catch (e) { if (version === requestId.current) setError((e as Error).message || 'Chưa lưu được ảnh.'); }
    finally { setSaving(false); }
  }

  return <section className="space-y-3 rounded-2xl border bg-white p-4 shadow-sm">
    <div><h3 className="text-xl font-bold text-slate-900">Chụp lá</h3><p className="mt-1 text-sm text-slate-600">Chụp rõ một lá → xác nhận cây → xem gợi ý.</p></div>
    <details className="cdg-disclosure text-sm text-slate-600"><summary>Ảnh xử lý trên máy · xem lưu ý</summary><p>Ảnh không gửi lên máy chủ, không tự dùng để huấn luyện. Cần mạng tải bộ nhận dạng lần đầu; bộ ảnh hiện có 6 nhóm cây. Gợi ý không thay chẩn đoán thực địa.</p></details>
    <input ref={cameraRef} aria-label="Chụp ảnh lá" className="hidden" type="file" accept="image/*" capture="environment" onCancel={() => setError('Chưa nhận ảnh từ camera. Bạn có thể bấm Chọn ảnh để dùng thư viện; nếu camera bị chặn, cho phép Camera tại Cài đặt điện thoại → Ứng dụng → CDGuard → Quyền.')} onChange={event => { choosePhoto(event.target.files?.[0]); event.target.value = ''; }}/>
    <input ref={galleryRef} aria-label="Chọn ảnh lá từ thư viện" className="hidden" type="file" accept="image/*" onChange={event => { choosePhoto(event.target.files?.[0]); event.target.value = ''; }}/>
    <div className="grid grid-cols-2 gap-2">
      <button disabled={scanning} onClick={() => { try { cameraRef.current?.click(); } catch (e) { setError(cameraError(e)); } }} className="flex min-h-14 items-center justify-center gap-2 rounded-xl border border-purple-800 bg-purple-800 p-3 text-sm font-bold text-white disabled:opacity-50"><Camera className="h-5 w-5"/>Chụp ảnh</button>
      <button disabled={scanning} onClick={() => galleryRef.current?.click()} className="flex items-center justify-center gap-2 rounded-xl border p-3 text-sm font-bold text-slate-700 disabled:opacity-50"><ImagePlus className="h-5 w-5"/>Chọn ảnh</button>
    </div>
    {photoUrl && <img src={photoUrl} alt="Lá được chọn để phân tích" className="max-h-64 w-full rounded-xl bg-slate-100 object-contain"/>}
    {file && <p className="truncate text-sm text-slate-500">Ảnh: {file.name}</p>}
    {file && !retakeMessage && <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-sm">
      <p className="font-bold text-slate-900">Loại cây trong ảnh</p>
      {recognizing && <p role="status" className="text-slate-600">Đang gợi ý loại lá…</p>}
      {recognition && <div className="space-y-2">
        <p className="text-slate-700">AI gợi ý loại cây sau. Chọn nếu đúng:</p>
        <div className="flex flex-wrap gap-2">{recognition.suggestions.map(item => <button key={item.crop} type="button" onClick={() => chooseKnownCrop(item.crop)} className={`rounded-xl border px-3 py-2 font-semibold ${cropConfirmed && crop === item.crop ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-emerald-300 bg-white text-emerald-900'}`}>{item.name}</button>)}</div>
        <p className="text-xs text-slate-600">Chỉ so trong 6 nhóm đã học; ảnh cây khác vẫn có thể nhận gợi ý sai.</p>
      </div>}
      {!recognizing && !recognition && <p className="text-slate-600">Chưa tự nhận diện được loại cây. Bạn hãy chọn hoặc nhập tên.</p>}
      {!recognizing && <button type="button" onClick={() => setManualOpen(value => !value)} className="min-h-11 rounded-xl border border-slate-300 bg-white px-3 font-semibold text-slate-800">{manualOpen ? 'Ẩn phần sửa loại cây' : 'AI đoán sai? Sửa hoặc nhập loại cây'}</button>}
      {manualOpen && <div className="space-y-2">
        <label className="block font-semibold">Chọn cây đã có model bệnh
          <select value={crop} onChange={event => {
            const next = event.target.value as CropId | '';
            if (next) chooseKnownCrop(next);
            else { requestId.current++; setCrop(''); setCropConfirmed(false); setRecognizing(false); setAnalysis(null); setSaved(false); }
          }} className="mt-1 min-h-12 w-full rounded-xl border bg-white p-3">
            <option value="">Chọn loại cây</option>{LEAF_CROPS.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <label className="block font-semibold">Hoặc nhập cây khác
          <input value={customCrop} maxLength={80} onChange={event => { setCustomCrop(event.target.value); setCropConfirmed(false); setAnalysis(null); setSaved(false); }} placeholder="Ví dụ: mít, nhãn, ổi…" className="mt-1 min-h-12 w-full rounded-xl border bg-white p-3" />
        </label>
        <button type="button" disabled={customCrop.trim().length < 2} onClick={chooseCustomCrop} className="min-h-11 rounded-xl bg-emerald-700 px-4 font-bold text-white disabled:opacity-50">Xác nhận tên cây</button>
      </div>}
      {cropConfirmed && <p className="font-semibold text-emerald-900">Đã xác nhận: {crop ? cropInfo?.name : customCrop.trim()}</p>}
      {!cropConfirmed && detectCrop(gardenCrop) && <p className="text-xs text-slate-600">Hồ sơ vườn ghi: {LEAF_CROPS.find(item => item.id === detectCrop(gardenCrop))?.name}. Hãy đối chiếu với lá trong ảnh.</p>}
    </div>}
    {retakeMessage && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{retakeMessage}</p>}
    {!retakeMessage && cropConfirmed && cropInfo && <p className="text-sm text-slate-600">Có {diseases.length} nhóm ảnh cho {cropInfo.name.toLowerCase()}. {!cropInfo.hasHealthyClass ? 'Bộ ảnh chưa có lá khỏe: chỉ đối chiếu hai nhóm tổn thương, chưa phân biệt được khỏe/bệnh.' : 'Chưa loại trừ bệnh ngoài danh mục.'}</p>}
    {!retakeMessage && cropConfirmed && !crop && customCrop.trim() && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Chưa có model bệnh cho {customCrop.trim()}. Bạn có thể lưu ảnh và tên cây vào nhật ký; app chưa đưa chẩn đoán bệnh.</p>}
    {!retakeMessage && cropConfirmed && crop && <button disabled={!file || scanning} onClick={() => void analyze()} className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 py-3 font-black text-white disabled:opacity-50"><Sparkles className={`h-4 w-4 ${scanning ? 'animate-spin' : ''}`}/>{scanning ? 'Đang nhận dạng bệnh…' : 'Phân tích bệnh lá'}</button>}
    {scanning && <p role="status" className="text-sm text-slate-500">Lần đầu có thể mất thêm thời gian để mở bộ nhận dạng.</p>}
    {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {analysis && <div aria-live="polite" className={`space-y-3 rounded-xl border p-3 text-sm ${analysis.status === 'healthy' ? 'border-emerald-200 bg-emerald-50' : analysis.status === 'likely_disease' ? 'border-red-200 bg-red-50' : 'border-amber-200 bg-amber-50'}`}>
      <div className="flex items-start gap-2">{analysis.status === 'healthy' ? <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-700"/> : <AlertTriangle className="h-5 w-5 shrink-0 text-amber-700"/>}<div><h4 className="font-black text-slate-900">{analysis.title}</h4><p className="mt-1 text-slate-600">Điểm nhóm đứng đầu: {analysis.confidence}/100 · không phải xác suất mắc bệnh</p></div></div>
      {analysis.candidates.length > 0 && <div><b>Những nhóm ảnh gần nhất</b><ul className="mt-2 space-y-2">{analysis.candidates.map(candidate => {
        const info = getLeafDisease(candidate.classId)!;
        return <li key={candidate.classId}><div className="flex justify-between gap-2"><span>{info.name}</span><b>{Math.round(candidate.score * 100)}%</b></div><div className="mt-1 h-1.5 overflow-hidden rounded bg-white/80"><div className="h-full bg-emerald-600" style={{ width: `${candidate.score * 100}%` }}/></div></li>;
      })}</ul></div>}
      {analysis.candidates[0] && <p><b>Đối chiếu dấu hiệu:</b> {getLeafDisease(analysis.candidates[0].classId)!.signs}</p>}
      <div><b>Hướng xử lý ban đầu</b><ul className="ml-4 mt-1 list-disc space-y-1">{analysis.recommendedActions.map(action => <li key={action}>{action}</li>)}</ul></div>
      {analysis.candidates[0] && <a className="block font-bold text-emerald-800 underline" href={getLeafDisease(analysis.candidates[0].classId)!.sourceUrl} target="_blank" rel="noreferrer">Nguồn hướng dẫn: {getLeafDisease(analysis.candidates[0].classId)!.sourceName}</a>}
      <p className="border-t border-current/10 pt-2 text-sm text-slate-700">{analysis.note} {analysis.needsExpert ? 'Nên gửi ảnh/mẫu cho cán bộ BVTV để xác nhận.' : ''}</p>
    </div>}
    {analysis && hasSoilConcern && <aside className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950"><b>Đối chiếu điều kiện gốc</b><p>Cây này có số đo đất gần nhất pH = {soil.ph}, độ ẩm = {soil.moisture}%, đo lúc {new Date(soil.timestamp).toLocaleString('vi-VN')}. Nếu lá vàng hoặc cháy rìa, cần kiểm tra thêm khả năng rễ bị ảnh hưởng bởi đất chua hoặc ẩm độ cao, không chỉ nhìn triệu chứng trên lá.</p>{evaluateReadingQuality(soil).isSuspectReading && <p className="font-semibold">Số đo đất có cờ nghi ngờ. Cần đo lại trước khi dùng làm căn cứ.</p>}<p>Đây là gợi ý đối chiếu, chưa xác nhận nguyên nhân hay tác nhân gây bệnh.</p></aside>}
    {analysis && <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3"><label className="block text-sm font-semibold">Nhãn lá bạn xác nhận (hoặc ghi Chưa xác định)<input maxLength={160} value={confirmedLeafLabel} disabled={saving || saved} onChange={event => setConfirmedLeafLabel(event.target.value)} placeholder="Ví dụ: vàng lá, chưa xác định tác nhân" className="mt-2 min-h-12 w-full rounded-xl border border-slate-300 px-3 text-base" /></label><label className="flex gap-3 text-sm"><input type="checkbox" checked={saveSoilContext} disabled={!soil || saving || saved} onChange={event => setSaveSoilContext(event.target.checked)} className="mt-1 h-5 w-5 shrink-0" /><span>Lưu đối chiếu ảnh lá + nhãn gợi ý + nhãn bạn xác nhận + số đo đất vào nhật ký để cùng cán bộ BVTV kiểm chứng. {soil ? 'Giữ nguyên giờ đo đất gốc.' : 'Chọn cây đã có số đo đất để dùng tùy chọn này.'}</span></label></div>}
    {(analysis || cropConfirmed && !crop && !!customCrop.trim()) && <div className="space-y-3 rounded-xl border border-emerald-200 bg-white p-3"><label className="block font-semibold">Lưu ảnh vào hồ sơ cây<select aria-label="Cây nhận ảnh" className="mt-2 min-h-12 w-full rounded-xl border px-3" value={treeId} disabled={saving || saved} onChange={e => setTreeId(e.target.value)}><option value="">Chọn cây</option>{trees.map(tree => <option key={tree.id} value={tree.id}>{tree.name}</option>)}</select></label><button disabled={!treeId || saving || saved} onClick={() => void savePhoto()} className="min-h-12 w-full rounded-xl bg-emerald-800 px-3 py-3 font-bold text-white disabled:opacity-40">{saved ? 'Đã lưu ảnh vào nhật ký' : saving ? 'Đang lưu ảnh…' : analysis ? 'Lưu ảnh và kết quả vào cây' : 'Lưu ảnh và tên cây vào nhật ký'}</button><p className="text-sm text-slate-500">Nhật ký ảnh được lưu trên thiết bị này. Bạn có thể tải bản sao trong hồ sơ vườn.</p></div>}
    {!retakeMessage && <details className="rounded-xl border border-slate-200 p-3 text-sm">
      <summary className="cursor-pointer font-bold text-emerald-900">Xem nhóm ảnh đã học và ảnh tham khảo</summary>
      {!cropInfo && <p className="mt-2">Chọn loại cây để xem danh mục ảnh.</p>}
      <div className="mt-3 grid grid-cols-2 gap-3">{diseases.map(info => <article key={info.id} className="overflow-hidden rounded-lg border bg-slate-50"><img src={`${base}leaf-reference/${info.id}.jpg`} alt={`Ảnh tham khảo: ${info.name}`} loading="lazy" className="aspect-square w-full object-contain"/><div className="space-y-1 p-2"><h4 className="font-bold">{info.name}</h4><p className="text-sm text-slate-600">{info.signs}</p><a href={info.sourceUrl} target="_blank" rel="noreferrer" className="text-emerald-800 underline">Nguồn hướng dẫn</a></div></article>)}</div>
      {cropInfo && <p className="mt-3 text-sm text-slate-500">Ảnh: {cropInfo.authors} · <a className="underline" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a> · thu nhỏ/mã hóa JPG từ bộ ảnh nghiên cứu. <a className="underline" href={cropInfo.datasetUrl} target="_blank" rel="noreferrer">Bộ dữ liệu gốc</a>. Cập nhật kiến thức: {LEAF_KNOWLEDGE_UPDATED}.</p>}
    </details>}
  </section>;
}

