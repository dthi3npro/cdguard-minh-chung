import { PhIndexPanel } from './PhIndexPanel';
import React, { useEffect, useState } from 'react';
import type { Garden } from '../types';
import { roomStorageService, type DetailedMeasurement } from '../services/roomStorageService';
import { getCalibrations, getLabLinks, pairedStats, researchCsv, calibrationCsv, saveCalibration, saveLabLink, TREATMENTS,
  type CalibrationPair, type CalibrationLog, type LabLink, type LabMethod, type PotTreatment } from '../services/researchData';
import { calculateCRSBreakdown, CRS_RULE_VERSION, evaluateReadingQuality, SITE_CONTEXT_LABELS } from '../utils/crsCalculator';
import { downloadText } from '../services/hardwareFeedback';
const input = 'mt-1 min-h-12 w-full rounded-xl border border-slate-400 bg-white px-3 py-2 text-base text-slate-950';
const button = 'min-h-12 rounded-xl border border-emerald-700 px-4 py-3 font-semibold text-emerald-950 disabled:opacity-40';
const card = 'space-y-3 rounded-2xl border border-slate-300 bg-white p-4';
const date = (ts?: number) => ts === undefined ? 'Chưa ghi nhận' : new Date(ts).toLocaleString('vi-VN');
const number = (text: string) => text.trim() ? Number(text.replace(',', '.')) : NaN;
const localNow = () => { const now = new Date(); return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const ecNote = 'EC nhập theo dS/m (= mS/cm). Nếu máy báo µS/cm, chia 1.000 trước khi nhập.';

export const ResearchMeasurementDetails: React.FC<{ record: DetailedMeasurement; garden?: Garden }> = ({ record, garden }) => {
  const [open, setOpen] = useState(false);
  const parts = record.crs == null ? null : calculateCRSBreakdown(record.ph, record.ec, record.moisture, record.temperature);
  return <div className="mt-3 w-full space-y-3 text-sm"><div className="space-y-2 rounded-xl border border-slate-300 bg-slate-50 p-3">
    <p className="break-all font-semibold">Bản ghi: {record.id} · Thiết bị: {record.deviceId || 'Chưa ghi'}</p>
    <dl className="space-y-1"><div><dt className="inline font-semibold">{record.deviceId ? 'Đo trên thiết bị:' : 'Giờ đo gốc đã lưu:'} </dt><dd className="inline">{date(record.timestamp)}</dd></div><div><dt className="inline font-semibold">Lưu trên máy: </dt><dd className="inline">{date(record.savedAt)}</dd></div><div><dt className="inline font-semibold">Lưu Firebase: </dt><dd className="inline">{date(record.firebaseSavedAt)}</dd></div></dl>
    <p>Cờ chất lượng: {evaluateReadingQuality(record).qualityFlags.join(', ') || 'Không có cờ trong bộ kiểm tra hiện tại'}</p>
    <p>{record.corner ? `Góc ${record.corner}` : 'Chưa ghi góc'} · {record.siteContext ? SITE_CONTEXT_LABELS[record.siteContext] : 'Chưa ghi bối cảnh'}</p>
    <p>Phương pháp pH: {record.phMethod==='probe_direct'?'Đầu dò trực tiếp':record.phMethod==='water_1_5'?'pH nước 1:5':record.phMethod==='cacl2_0_01M'?'pH CaCl₂ 0,01 M':'Chưa ghi'} · EC: {record.ecMethod==='bulk_probe'?'EC khối đất':record.ecMethod==='saturated_paste_ECe'?'ECe dịch chiết bão hòa':record.ecMethod==='irrigation_water'?'EC nước tưới':'Chưa ghi'}</p>
    {parts && <p>Đối chiếu quy tắc cộng điểm cũ ({CRS_RULE_VERSION}): pH {parts.phPoints.toFixed(2)} + EC {parts.ecPoints.toFixed(2)} + Ẩm {parts.moisturePoints.toFixed(2)} + Tương tác {parts.interactionPoints.toFixed(2)} → {parts.score}/100. Không áp dụng cho bản ghi mới.</p>}
    <PhIndexPanel garden={garden || {id: record.gardenId}} reading={record} compact />
    </div>
    <button type="button" className={button} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Đóng khung phòng thí nghiệm' : 'Ghép mã túi mẫu / phiếu xét nghiệm'}</button>
    {open && <ResearchLabForm key={record.id} record={record} />}
  </div>;
}
type LabDraft = Record<'bagCode' | 'potCode' | 'treatment' | 'experimentDay' | 'totalCdMgKg' | 'availableCdUgKg' | 'referencePh' | 'referenceEcDsM' | 'method' | 'labName' | 'reportCode' | 'labReportedOn' | 'cdFruitMgKgFresh' | 'sampledAt' | 'belowLoq', string>;
const blankLab: LabDraft = { bagCode: '', potCode: '', treatment: '', experimentDay: '', totalCdMgKg: '', availableCdUgKg: '', referencePh: '', referenceEcDsM: '', method: '', labName: '', reportCode: '', labReportedOn: '',cdFruitMgKgFresh:'',sampledAt:'',belowLoq:'' };
function loadDraft(record: DetailedMeasurement): LabDraft {
  const prior = getLabLinks(record.gardenId).find(row => row.measurementId === record.id);
  return Object.fromEntries(Object.keys(blankLab).map(key => [key, String(key==='totalCdMgKg'?prior?.cdTotalMgKg??prior?.totalCdMgKg??'':key==='availableCdUgKg'?prior?.cdLabileCaCl2UgKg??prior?.availableCdUgKg??'':prior?.[key as keyof LabLink] ?? '')])) as LabDraft;
}
export const ResearchLabForm: React.FC<{ record: DetailedMeasurement; garden?: Garden }> = ({ record, garden }) => {
  const [draft, setDraft] = useState<LabDraft>({ ...blankLab });
  const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [ready, setReady] = useState(false);
  useEffect(() => { try { setDraft(loadDraft(record)); setReady(true); } catch (e) { setError((e as Error).message); } }, [record.id, record.gardenId]);
  const set = (key: keyof LabDraft, value: string) => { setDraft(d => ({ ...d, [key]: value })); setNotice(''); };
  const numeric = [['totalCdMgKg', 'Cd tổng đất (mg/kg khô)'], ['availableCdUgKg', 'Cd chiết CaCl₂ 0,01 M (µg/kg khô)'], ['cdFruitMgKgFresh','Cd thịt quả (mg/kg tươi)'], ['referencePh', 'pH máy tham chiếu'], ['referenceEcDsM', 'EC máy tham chiếu (dS/m)']] as const;
  return <form className={card} onSubmit={e => {
    e.preventDefault(); setError(''); setNotice('');
    try {
      const opt = (key: keyof LabDraft) => draft[key].trim() || undefined;
      const val = (key: keyof LabDraft) => draft[key].trim() ? number(draft[key]) : undefined;
      saveLabLink(record, { bagCode: draft.bagCode.trim(), potCode: opt('potCode'), treatment: opt('treatment') as PotTreatment | undefined,
        experimentDay: val('experimentDay') as 0 | 7 | 14 | undefined, totalCdMgKg: val('totalCdMgKg'), availableCdUgKg: val('availableCdUgKg'),cdTotalMgKg:val('totalCdMgKg'),cdLabileCaCl2UgKg:val('availableCdUgKg'),cdFruitMgKgFresh:val('cdFruitMgKgFresh'),sampledAt:opt('sampledAt'),belowLoq:draft.belowLoq==='true',unit:'Cd tổng: mg/kg khô; Cd CaCl2: µg/kg khô; Cd quả: mg/kg tươi',
        referencePh: val('referencePh'), referenceEcDsM: val('referenceEcDsM'), method: opt('method') as LabMethod | undefined,
        labName: opt('labName'), reportCode: opt('reportCode'), labReportedOn: opt('labReportedOn') });
      setNotice('Đã lưu nhãn đối chiếu trên máy, giữ nguyên bản ghi đo gốc. Sao lưu hồ sơ vườn để mang theo nhãn này.');
    } catch (cause) { setError((cause as Error).message); }
  }}><h3 className="text-lg font-bold">Ghép nhãn phòng thí nghiệm · H2–H4</h3>
    <p className="text-sm">{record.locationName} · Đo {date(record.timestamp)} · pH {record.ph} / EC {record.ec} dS/m. Hãy chắc chắn túi đất lấy đúng vị trí và thời điểm của số đo này.</p>
    <label className="block font-semibold">Mã túi mẫu đất<input required maxLength={120} value={draft.bagCode} onChange={e => set('bagCode', e.target.value)} placeholder="PY-C03-G1" className={input} /></label>
    <fieldset className="space-y-3 rounded-xl border border-slate-300 p-3"><legend className="px-1 font-semibold">Thí nghiệm chậu H4 · để trống nếu đo ngoài vườn</legend>
      <label className="block">Mã chậu<input value={draft.potCode} maxLength={120} onChange={e => set('potCode', e.target.value)} className={input} placeholder="Ví dụ: V1-01" /></label>
      <label className="block">Nhóm nghiệm thức<select value={draft.treatment} onChange={e => set('treatment', e.target.value)} className={input}><option value="">Không thuộc thí nghiệm chậu</option>{TREATMENTS.map((v, i) => <option key={v} value={v}>{['ĐC · Đối chứng', 'V1 · CaCO₃ liều 1', 'V2 · CaCO₃ liều 2', 'M1 · Tăng EC mức 1', 'M2 · Tăng EC mức 2'][i]}</option>)}</select></label>
      <label className="block">Ngày theo dõi<select value={draft.experimentDay} onChange={e => set('experimentDay', e.target.value)} className={input}><option value="">Chưa chọn</option>{[0, 7, 14].map(day => <option key={day} value={day}>Ngày {day}</option>)}</select></label>
    </fieldset>
    <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">Chỉ nhập khi có phiếu thật. Ba loại Cd là kết quả riêng, không so trực tiếp với nhau. Để trống khi chưa có kết quả. Kết quả dưới giới hạn định lượng không nhập thành 0.</p>
    <label className="block">Ngày lấy mẫu<input type="date" value={draft.sampledAt} onChange={e=>set('sampledAt',e.target.value)} className={input}/></label>
    <label className="flex items-center gap-3"><input type="checkbox" checked={draft.belowLoq==='true'} onChange={e=>set('belowLoq',String(e.target.checked))}/>Phiếu có kết quả dưới giới hạn định lượng (chưa dùng để kết luận vượt ngưỡng)</label>
    <div className="grid gap-3 sm:grid-cols-2">{numeric.map(([key, label]) => <label key={key} className="block text-sm font-semibold">{label}<input inputMode="decimal" value={draft[key]} onChange={e => set(key, e.target.value)} className={input} placeholder="Chưa có kết quả" /></label>)}</div>
    <p className="text-sm text-slate-700">{ecNote}</p>
    <label className="block">Phương pháp định lượng Cd<select value={draft.method} onChange={e => set('method', e.target.value)} className={input}><option value="">Chưa ghi phương pháp</option><option value="ICP-MS">ICP-MS</option><option value="AAS_GRAPHITE">AAS lò graphite</option></select></label>
    {([['labName', 'Phòng thí nghiệm'], ['reportCode', 'Mã phiếu xét nghiệm']] as const).map(([key, label]) => <label key={key} className="block">{label}<input maxLength={300} value={draft[key]} onChange={e => set(key, e.target.value)} className={input} /></label>)}
    <label className="block">Ngày trả phiếu<input type="date" value={draft.labReportedOn} onChange={e => set('labReportedOn', e.target.value)} className={input} /></label>
    <button disabled={!ready || record.simulated} className={`${button} w-full bg-emerald-800 text-white`} type="submit">Lưu mã túi mẫu và nhãn đối chiếu</button>
    {notice && <p role="status" className="text-sm text-emerald-950">{notice}</p>}{error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
  </form>;
}
type PairDraft = Record<keyof CalibrationPair, string>;
const emptyPairs = (): PairDraft[] => Array.from({ length: 3 }, () => ({ sensorPh: '', referencePh: '', sensorEc: '', referenceEc: '' }));
function CalibrationStats({ pairs }: { pairs: CalibrationPair[] }) {
  const stats = (kind: 'Ph' | 'Ec') => pairedStats(pairs.map(p => ({ sensor: p[`sensor${kind}`], reference: p[`reference${kind}`] })));
  const p = stats('Ph'), e = stats('Ec');
  return <div className="space-y-2 text-sm">{([['pH', p], ['EC (dS/m)', e]] as const).map(([label, s]) => <p key={label}><b>{label}:</b> {s ? `n=${s.n} · bias ${s.bias.toFixed(3)} · MAE ${s.mae.toFixed(3)} · SD ${s.sd === null ? 'cần ≥2 cặp' : s.sd.toFixed(3)}` : 'Điền các cặp hợp lệ để tính.'}</p>)}
    {p && <p className={`rounded-xl border p-3 font-semibold ${p.allWithinPhTolerance ? 'border-emerald-700 bg-emerald-50 text-emerald-950' : 'border-amber-600 bg-amber-50 text-amber-950'}`}>{pairs.length < 3 ? 'Tạm tính, chưa đủ 3 lần lặp. ' : ''}{p.allWithinPhTolerance ? 'Các cặp đã nhập đều lệch pH không quá 0,3.' : 'Chưa đạt tại điểm này: có cặp lệch pH quá 0,3.'} Sai lệch lớn nhất: {p.maxAbsError.toFixed(3)}.</p>}
    <p>Sai số = CDGuard − máy tham chiếu; SD mẫu của sai số dùng n−1. Ba lần lặp tại một điểm không đủ để kết luận H1 cho toàn bộ thiết bị. EC chỉ thống kê sai số, chưa đặt ngưỡng đạt.</p>
  </div>;
}
const CalibrationForm: React.FC<{ garden: Garden; onSaved: () => void }> = ({ garden, onSaved }) => {
  const [pairs, setPairs] = useState(emptyPairs); const [point, setPoint] = useState(''); const [reference, setReference] = useState('');
  const [when, setWhen] = useState(localNow); const [notes, setNotes] = useState(''); const [error, setError] = useState(''); const [notice, setNotice] = useState('');
  const parsed = pairs.map(p => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, number(String(v))])) as unknown as CalibrationPair);
  return <form className={card} onSubmit={e => { e.preventDefault(); setError(''); setNotice(''); try {
    saveCalibration({ gardenId: garden.id, deviceId: garden.deviceId, pointCode: point.trim(), referenceInstrument: reference.trim(), measuredAt: new Date(when).getTime(), pairs: parsed, notes });
    setNotice('Đã lưu nhật ký đối chiếu. Công cụ không tự sửa giá trị cảm biến hoặc thay công thức CRS.'); onSaved();
  } catch (cause) { setError((cause as Error).message); } }}><h3 className="text-lg font-bold">Nhật ký hiệu chuẩn / đối chiếu · H1</h3>
    <p className="text-sm">Đo 3 lần lặp trên cùng một điểm hoặc mẫu chuẩn. Ghi số sau hiệu chuẩn để kiểm tra sai lệch; app không tự hiệu chuẩn phần cứng.</p>
    <label className="block">Mã điểm / mẫu chuẩn<input required maxLength={300} className={input} value={point} onChange={e => setPoint(e.target.value)} /></label>
    <label className="block">Máy tham chiếu / mã máy<input required maxLength={300} className={input} value={reference} onChange={e => setReference(e.target.value)} /></label>
    <label className="block">Thời điểm đối chiếu<input required type="datetime-local" className={input} value={when} onChange={e => setWhen(e.target.value)} /></label>
    <p className="text-sm text-slate-700">{ecNote}</p>
    {pairs.map((pair, i) => <fieldset key={i} className="grid gap-3 rounded-xl border border-slate-300 p-3 sm:grid-cols-2"><legend className="px-1 font-bold">Lần lặp {i + 1}</legend>{([['sensorPh', 'pH CDGuard'], ['referencePh', 'pH tham chiếu'], ['sensorEc', 'EC CDGuard (dS/m)'], ['referenceEc', 'EC tham chiếu (dS/m)']] as const).map(([key, label]) => <label key={key} className="text-sm">{label}<input required inputMode="decimal" value={pair[key]} onChange={e => setPairs(rows => rows.map((row, n) => n === i ? { ...row, [key]: e.target.value } : row))} className={input} /></label>)}</fieldset>)}
    <CalibrationStats pairs={parsed} />
    <label className="block">Ghi chú hiệu chuẩn<textarea maxLength={4000} value={notes} onChange={e => setNotes(e.target.value)} className={input} /></label>
    <button type="submit" className={`${button} w-full bg-emerald-800 text-white`}>Lưu đợt đối chiếu H1</button>
    {notice && <p role="status" className="text-sm text-emerald-950">{notice}</p>}{error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
  </form>;
}
export const ResearchPanel: React.FC<{ garden: Garden }> = ({ garden }) => {
  const [tab, setTab] = useState<'calibration' | 'lab' | 'export'>('calibration'); const [revision, setRevision] = useState(0);
  const [recordId, setRecordId] = useState(''); const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [csv, setCsv] = useState('');
  const [logs, setLogs] = useState<CalibrationLog[]>([]); const [labels, setLabels] = useState<LabLink[]>([]);
  useEffect(() => { const refresh = () => setRevision(v => v + 1); window.addEventListener('cdguard:research-changed', refresh); window.addEventListener('storage', refresh); return () => { window.removeEventListener('cdguard:research-changed', refresh); window.removeEventListener('storage', refresh); }; }, []);
  useEffect(() => { try { setLogs(getCalibrations(garden.id)); setLabels(getLabLinks(garden.id)); } catch (cause) { setError((cause as Error).message); } }, [garden.id, revision]);
  const records = roomStorageService.getMeasurements(garden.id).filter(r => !r.simulated && !/^demo[-_]/i.test(r.id));
  const selected = records.find(r => r.id === recordId);
  return <section className="space-y-4"><header className={card}><h2 className="text-xl font-bold">Hồ sơ nghiên cứu · Giai đoạn 2</h2><p>{garden.name}</p><p className="text-sm">Lưu trên thiết bị này; có trong gói sao lưu vườn. Nhãn xét nghiệm không tự gửi lên Firebase, không tự huấn luyện AI hay xác nhận giả thuyết.</p><p className="text-sm">CRS (Dự đoán độ linh động Cadimi) được tính riêng từ từng bản đo đủ nguồn; điểm đã lưu giữ nguyên. {CRS_RULE_VERSION} là quy tắc cộng điểm cũ, chỉ đối chiếu lịch sử; không thay số đo hoặc điểm gốc.</p></header>
    <div className="grid grid-cols-3 gap-2">{([['calibration', 'Đối chiếu H1'], ['lab', 'Ghép nhãn H2–H4'], ['export', 'Xuất đối chiếu']] as const).map(([key, label]) => <button type="button" key={key} aria-pressed={tab === key} className={`${button} px-2 text-sm ${tab === key ? 'bg-emerald-800 text-white' : 'bg-white'}`} onClick={() => setTab(key)}>{label}</button>)}</div>
    {tab === 'calibration' && <><CalibrationForm key={garden.id} garden={garden} onSaved={() => setRevision(v => v + 1)} /><section className={card}><h3 className="font-bold">Nhật ký đã lưu ({logs.length})</h3>{logs.slice(-10).reverse().map(log => <details key={log.id} className="rounded-xl border p-3"><summary className="min-h-11 cursor-pointer font-semibold">{log.pointCode} · {date(log.measuredAt)}</summary><p className="my-2 text-sm">{log.deviceId} / {log.referenceInstrument} · Ghi lúc {date(log.createdAt)}</p><CalibrationStats pairs={log.pairs} /><pre className="my-2 whitespace-pre-wrap text-sm">{log.pairs.map((p, i) => `${i + 1}. pH ${p.sensorPh} / ${p.referencePh}; EC ${p.sensorEc} / ${p.referenceEc} dS/m`).join('\n')}</pre><p>{log.notes}</p></details>)}{!logs.length && <p>Chưa lưu đợt đối chiếu nào.</p>}</section></>}
    {tab === 'lab' && <section className="space-y-3"><h3 className="font-bold">Chọn số đo để ghép túi mẫu</h3><label className="block">Bản ghi trên máy<select value={recordId} onChange={e => setRecordId(e.target.value)} className={input}><option value="">Chọn cây và thời điểm đo</option>{records.map(r => <option key={r.id} value={r.id}>{r.locationName} · {date(r.timestamp)}{r.corner ? ` · Góc ${r.corner}` : ''}</option>)}</select></label>{selected && <ResearchMeasurementDetails key={selected.id} record={selected} garden={garden} />}{!records.length && <p>Chưa có bản ghi đo trên thiết bị này để ghép. Hãy lưu số đo hoặc khôi phục hồ sơ vườn trước.</p>}</section>}
    {tab === 'export' && <section className={card}><h3 className="font-bold">CSV mở được bằng Excel · H1–H4</h3><p>{records.length} bản ghi đo · {labels.length} nhãn đối chiếu · {logs.length} nhật ký H1.</p><p className="text-sm">CSV H2–H4 gồm mã túi/chậu, nghiệm thức, ngày theo dõi, 3 giờ đo/lưu, cờ chất lượng, Cd với đơn vị riêng và pH/EC tham chiếu. Nhãn chỉ ghép khi trùng mã vườn, cây, bản ghi và giờ đo.</p><p className="text-sm">Các cột baseline_ph_lt_5_5 và internal_crs_ge_50 là quy tắc so sánh nội bộ, không phải nhãn Cd thật. Nhóm nghiên cứu phải quy định ngưỡng Cd cao và xử lý mẫu lặp trước khi chạy Spearman, ma trận nhầm lẫn hoặc Recall; không xem số đo có cờ nghi ngờ là mẫu hợp lệ tự động.</p>
      <button type="button" className={`${button} w-full`} onClick={() => { try { const text = researchCsv(records, labels); setCsv(text); downloadText(text, 'CDGuard-H2-H4-doi-chieu.csv', 'text/csv;charset=utf-8'); setNotice('Đã tạo CSV. Nếu máy chặn tải file, sao chép nội dung bên dưới.'); } catch (cause) { setError((cause as Error).message); } }}>Xuất số đo và nhãn H2–H4 (.csv)</button>
      <button type="button" className={`${button} w-full`} onClick={() => { const text = calibrationCsv(logs); setCsv(text); try { downloadText(text, 'CDGuard-H1-hieu-chuan.csv', 'text/csv;charset=utf-8'); setNotice('Đã tạo CSV H1.'); } catch { setNotice('Hãy sao chép CSV bên dưới nếu máy chặn tải file.'); } }}>Xuất các lần lặp H1 (.csv)</button>
      {csv && <><label className="block text-sm">Nội dung CSV dự phòng<textarea readOnly rows={5} value={csv} className={input} onFocus={e => e.currentTarget.select()} /></label><button type="button" className={button} onClick={async () => { try { await navigator.clipboard.writeText(csv); setNotice('Đã sao chép CSV.'); } catch { setNotice('Nhấn giữ nội dung CSV → Chọn tất cả → Sao chép.'); } }}>Sao chép CSV</button></>}
    </section>}
    {notice && <p role="status" className="text-sm text-emerald-950">{notice}</p>}{error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
  </section>;
}
