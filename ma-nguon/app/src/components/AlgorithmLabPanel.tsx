import React, { useEffect, useMemo, useState, type ReactNode } from 'react';
import type {Garden} from '../types';
import {roomStorageService} from '../services/roomStorageService';
import {fieldJournal} from '../services/fieldJournalService';
import {buildCrossModalSop,reviewFourCorners,SOP_LEAF_PROTOCOLS,SOP_SOURCES} from '../services/crossModalSop';
import {soilTextureLabel} from '../config/soilParams';

import { CD_MODEL, CRS_LIME_MODEL, crsFromPH, crsFromPhAndL, experimentalL, cdFromCRS } from '../utils/cdResearchModel';
import { phSensitivity } from '../utils/phSensitivity';
import { hampelFlag, medianAndMad } from '../utils/robustStatistics';
import { predictKnnCd, readKnnCandidate } from '../utils/cdKnnResearch';

const CALIBRATION = [CD_MODEL.phMin, CD_MODEL.phMax] as const;
const tabs = ['CRS và độ nhạy', 'Học thích nghi RLS', 'Suy luận Cam AI', 'Median/MAD và vùng rễ', 'Phác đồ thực tế', 'Đối chứng kNN'];
const inputClass = 'mt-1 min-h-11 w-full rounded-lg border border-emerald-200 bg-white px-3 text-emerald-950';
const buttonClass = 'min-h-11 rounded-lg border border-emerald-200 bg-white px-3 py-2 text-sm font-semibold text-emerald-950 hover:bg-emerald-50';
const fmt = (n: number, digits = 3) => n.toLocaleString('vi-VN', { maximumFractionDigits: digits });
const readNumber = (raw: string) => raw.trim() === '' ? NaN : Number(raw.trim().replace(',', '.'));
const inRange = (value: number, min: number, max: number) => Number.isFinite(value) && value >= min && value <= max;
const clip = (n: number) => Math.min(100, Math.max(0, n));
const baseCd = (p: number) => cdFromCRS(crsFromPH(p)!);

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block min-w-0 text-sm font-semibold text-emerald-950">{label}{children}</label>;
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return <div className="min-w-0 rounded-lg bg-emerald-50 p-3">
    <dt className="text-xs font-semibold text-emerald-900">{label}</dt>
    <dd className="mt-1 break-words font-semibold tabular-nums text-emerald-950">{value}</dd>
  </div>;
}

function Distribution({ values, bands }: { values: number[]; bands: { label: string; center: number; spread: number; color: string }[] }) {
  const min = Math.min(...values, ...bands.map(b => b.center - 3 * b.spread));
  const max = Math.max(...values, ...bands.map(b => b.center + 3 * b.spread));
  const scale = (n: number) => 24 + 312 * (n - min) / (max - min || 1);
  return <figure className="rounded-lg border border-emerald-100 p-2">
    <svg viewBox="0 0 360 150" role="img" aria-label="So sánh dải Mean/Std và Median/MAD với các điểm nhập thử" className="w-full">
      {bands.map((band, i) => <g key={band.label}>
        <text x="24" y={18 + i * 66} fontSize="12" fill="#334155">{band.label}</text>
        <line x1="24" x2="336" y1={38 + i * 66} y2={38 + i * 66} stroke="#cbd5e1" />
        <rect x={scale(band.center - 3 * band.spread)} y={26 + i * 66} width={Math.max(1, scale(band.center + 3 * band.spread) - scale(band.center - 3 * band.spread))} height="24" fill={band.color} opacity=".18" />
        <line x1={scale(band.center)} x2={scale(band.center)} y1={23 + i * 66} y2={53 + i * 66} stroke={band.color} strokeWidth="2" />
        {values.map((n, j) => <circle key={j} cx={scale(n)} cy={38 + i * 66 + (j % 3 - 1) * 4} r={j === values.length - 1 ? 4 : 2.5} fill={j === values.length - 1 ? '#b91c1c' : band.color} />)}
      </g>)}
      <text x="24" y="142" fontSize="11" fill="#475569">{fmt(min, 2)}</text>
      <text x="336" y="142" textAnchor="end" fontSize="11" fill="#475569">{fmt(max, 2)}</text>
    </svg>
    <figcaption className="text-xs text-slate-600">Dải tô màu: ±3 độ lệch. Vạch đứng: tâm. Điểm đỏ: giá trị cuối.</figcaption>
  </figure>;
}

function Numeric({ label, value, setValue }: { label: string; value: string; setValue: (s: string) => void }) {
  return <Field label={label}><input inputMode="decimal" value={value} onChange={e => setValue(e.target.value)} className={inputClass} /></Field>;
}

function CrsLab() {
  const [phText, setPh] = useState('5.9');
  const [limeText, setLime] = useState('0.06');
  const [u, setU] = useState(.1);
  const p = readNumber(phText), lime = readNumber(limeText);
  const phValid = inRange(p, 4.1, 8);
  const L = experimentalL(lime);
  const limeValid = L !== null;
  const sensitivity = phValid && L !== null ? phSensitivity(p, u, L) : null;
  const raw = phValid ? crsFromPH(p) : null;
  const limeCrs = L === null ? null : clip(100 * ((L + CRS_LIME_MODEL.limeOffset) / CRS_LIME_MODEL.limeOffset) ** -CRS_LIME_MODEL.limeExponent);
  const combinedRaw = phValid && L !== null ? crsFromPhAndL(p, L) : null;
  const combined = combinedRaw === null ? null : clip(combinedRaw);
  const average = raw !== null && limeCrs !== null && combined !== null ? (clip(raw) + limeCrs + combined) / 3 : null;
  const methods = [
    ['Chỉ pH · CRS v3', raw], ['Chỉ vôi', limeCrs],
    ['pH và vôi', combined], ['Trung bình 3 nhánh', average],
  ] as const;
  return <section className="space-y-3">
    <div className="grid grid-cols-2 gap-3">
      <Numeric label="pH giả lập (4,1–8,0)" value={phText} setValue={setPh} />
      <Numeric label="Vôi giả lập (g/20 g đất)" value={limeText} setValue={setLime} />
    </div>
    <input type="range" aria-label="Điều chỉnh pH" min="4.1" max="8" step=".01" value={phValid ? p : 5.9}
      onChange={e => setPh(e.target.value)} className="w-full accent-emerald-700" />
    <Field label="Sai số pH giả định u"><select className={inputClass} value={u} onChange={e => setU(Number(e.target.value))}>
      {[.05, .1, .2].map(n => <option key={n} value={n}>±{n.toLocaleString('vi-VN', { minimumFractionDigits: 2 })} pH</option>)}
    </select></Field>
    {!phValid && <p role="alert">Nhập pH từ 4,1 đến 8,0.</p>}
    {!limeValid && <p role="alert">Nhập lượng vôi từ 0 đến 0,96 g/20 g đất.</p>}
    <dl className="grid grid-cols-2 gap-2" aria-live="polite">
      {methods.map(([label, value]) => <div key={label}><Stat label={label} value={value === null ? '—' : <>
        {fmt(value, 2)} CRS{label.includes('v3') ? ' thô' : ''}<span className="block text-xs font-normal">{fmt(cdFromCRS(value))} µg/kg</span>
      </>} /></div>)}
    </dl>
    <p className="text-sm">Ba nhánh đối chứng dùng điểm cắt 0–100 theo workbook. Trung bình lấy cả điểm pH đã cắt. Trục vôi L = 125 × lượng nhập là giả định trong workbook, không phải liều dùng cho vườn.</p>
    {sensitivity?.dCrsDPh != null && <dl className="grid grid-cols-2 gap-2">
      <Stat label="R′(p) · điểm/pH" value={fmt(sensitivity.dCrsDPh)} />
      <Stat label="|R′/R| · mỗi pH" value={fmt(sensitivity.relativeSlope!)} />
      <Stat label="Cận dưới CRS thô" value={fmt(sensitivity.crsLower!)} />
      <Stat label="Cận trên CRS thô" value={sensitivity.unboundedHigh ? 'Không hữu hạn' : fmt(sensitivity.crsUpper!)} />
    </dl>}
    {phValid && (p - u < CALIBRATION[0] || p + u > CALIBRATION[1]) &&
      <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">Khoảng pH có phần nằm ngoài miền hiệu chỉnh 4,445–7,565.</p>}
    <p className="text-sm">Khoảng trên dùng CRS thô tại lượng vôi đã nhập và sai số pH giả định.</p>
  </section>;
}

type Vector = [number, number];
type Matrix = [Vector, Vector];
interface RlsState { count: number; theta: Vector; P: Matrix }
interface RlsStep { q: Vector; d: number; before: number; after: number; observed: number; residual: number }
const initialRls = (): RlsState => ({ count: 0, theta: [0, 0], P: [[1, 0], [0, 1]] });
const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1];
const vectorText = (v: Vector) => `[${v.map(x => fmt(x, 6)).join(' · ')}]`;

function RlsLab() {
  const [phText, setPh] = useState('5.9');
  const [cdText, setCd] = useState('0.9');
  const [state, setState] = useState(initialRls);
  const [step, setStep] = useState<RlsStep | null>(null);
  const [error, setError] = useState('');

  function update() {
    const p = readNumber(phText), observed = readNumber(cdText);
    if (!inRange(p, ...CALIBRATION) || !Number.isFinite(observed) || observed <= 0) {
      setError('Nhập pH trong miền 4,445–7,565 và Cd phòng lab lớn hơn 0.');
      return;
    }
    const x: Vector = [1, (p - 6.005) / 1.56];
    const base = baseCd(p);
    const predictedLog = dot(state.theta, x);
    const residual = Math.log(observed) - Math.log(base) - predictedLog;
    const q: Vector = [dot(state.P[0], x), dot(state.P[1], x)];
    const d = 1 + dot(x, q);
    const theta: Vector = [state.theta[0] + q[0] * residual / d, state.theta[1] + q[1] * residual / d];
    const P: Matrix = [
      [state.P[0][0] - q[0] ** 2 / d, state.P[0][1] - q[0] * q[1] / d],
      [state.P[1][0] - q[1] * q[0] / d, state.P[1][1] - q[1] ** 2 / d],
    ];
    const before = Math.exp(Math.log(base) + predictedLog);
    const after = Math.exp(Math.log(base) + dot(theta, x));
    if (![...theta, ...P.flat(), before, after, d].every(Number.isFinite)) {
      setError('Phép cập nhật vượt phạm vi số học. Hãy dùng giá trị Cd phù hợp để thử lại.');
      return;
    }
    setState({ count: state.count + 1, theta, P });
    setStep({ q, d, before, after, observed, residual });
    setError('');
  }

  return <section className="space-y-3">
    <p className="text-sm">Nhập một cặp giả lập để cập nhật phần dư log. λ = 1, θ khởi tạo bằng 0, P khởi tạo là ma trận đơn vị.</p>
    <div className="grid grid-cols-2 gap-3">
      <Numeric label="pH mẫu lab" value={phText} setValue={setPh} />
      <Numeric label="Cd mẫu lab (µg/kg)" value={cdText} setValue={setCd} />
    </div>
    <div className="flex flex-wrap gap-2">
      <button type="button" className="min-h-11 rounded-lg bg-emerald-800 px-3 py-2 font-semibold text-white" onClick={update}>Cập nhật đệ quy RLS</button>
      <button type="button" className={buttonClass} onClick={() => { setState(initialRls()); setStep(null); setError(''); }}>Đặt lại</button>
    </div>
    {error && <p role="alert">{error}</p>}
    <dl className="grid grid-cols-2 gap-2" aria-live="polite">
      <Stat label={`θ sau ${state.count} lần cập nhật`} value={vectorText(state.theta)} />
      <Stat label="P · hai hàng" value={state.P.map((row, i) => <span key={i} className="block">{vectorText(row)}</span>)} />
      {step && <>
        <Stat label="q = P trước × x" value={vectorText(step.q)} />
        <Stat label="d = 1 + xᵀq" value={fmt(step.d, 6)} />
        <Stat label="Phần dư log trước cập nhật" value={fmt(step.residual, 6)} />
        <Stat label="Cd dự báo trước → sau (µg/kg)" value={`${fmt(step.before, 6)} → ${fmt(step.after, 6)}`} />
        <Stat label="|Sai số| trên mẫu vừa nhập (µg/kg)" value={`${fmt(Math.abs(step.before - step.observed), 6)} → ${fmt(Math.abs(step.after - step.observed), 6)}`} />
      </>}
    </dl>
    <p className="text-sm">Sai số hiển thị được tính trên mẫu vừa cập nhật. Đánh giá mô hình cần mẫu ở vườn giữ riêng.</p>
  </section>;
}

const leafLabels = ['Đốm rong', 'Cháy lá', 'Thán thư', 'Lá khỏe theo bộ ảnh', 'Phomopsis', 'Rhizoctonia'];
const parseSequence = (s: string) => s.trim() ? s.trim().split(/[\s;]+/).map(readNumber) : [];

function LeafLab() {
  const [logits, setLogits] = useState('4.8; 1.2; 0.8; 0.5; 0; -0.4');
  const [temperature, setTemperature] = useState(.9);
  const values = parseSequence(logits);
  const valid = values.length === leafLabels.length && values.every(Number.isFinite);
  const max = valid ? Math.max(...values) : 0;
  const weights = valid ? values.map(v => Math.exp((v - max) / temperature)) : [];
  const sum = weights.reduce((a, b) => a + b, 0);
  const sorted = weights.map((v, i) => ({ score: v / sum, label: leafLabels[i] })).sort((a, b) => b.score - a.score);
  const margin = valid ? sorted[0].score - sorted[1].score : 0;
  const accepted = valid && sorted[0].score >= .55 && margin >= .15;
  return <section className="space-y-3">
    <p className="text-sm">Thứ tự logits theo đầu lá sầu riêng: {leafLabels.join(', ')}.</p>
    <div className="flex flex-wrap gap-2">
      <button type="button" className={buttonClass} onClick={() => setLogits('4.8; 1.2; 0.8; 0.5; 0; -0.4')}>Ví dụ nhãn rõ</button>
      <button type="button" className={buttonClass} onClick={() => setLogits('0; 4.2; 4.1; 0; 0; 0')}>Ví dụ hai nhãn sát nhau</button>
    </div>
    <Field label="Sáu logits, ngăn bằng dấu chấm phẩy hoặc khoảng trắng">
      <input value={logits} onChange={e => setLogits(e.target.value)} className={inputClass} />
    </Field>
    <Field label={`Nhiệt độ T = ${fmt(temperature, 2)}`}>
      <input type="range" min=".7" max="3" step=".05" value={temperature} onChange={e => setTemperature(Number(e.target.value))} className="block w-full accent-emerald-700" />
    </Field>
    {!valid && <p role="alert">Cần đúng sáu số hữu hạn.</p>}
    {valid && <div className="space-y-2" aria-live="polite">
      {sorted.slice(0, 3).map(({ label, score }) => <div key={label} className="space-y-1">
        <div className="flex justify-between gap-2 text-sm"><span>{label}</span><span>{fmt(100 * score, 2)}%</span></div>
        <progress aria-label={label} className="h-2 w-full accent-emerald-700" max={1} value={score} />
      </div>)}
      <dl className="grid grid-cols-2 gap-2">
        <Stat label="Biên s₁ − s₂ · ngưỡng 0,15" value={fmt(margin, 4)} />
        <Stat label="Cổng kép · s₁ ≥ 0,55" value={accepted ? 'Nhận nhãn' : 'Chưa đủ rõ'} />
      </dl>
    </div>}
    <p className="text-sm">Logits là dữ liệu nhập để minh họa cách hậu xử lý. Điểm softmax thể hiện phân bố trong sáu nhãn của mô hình.</p>
  </section>;
}

const phSeries = '5.8; 5.9; 5.7; 6.1; 6.0; 5.8; 5.9; 6.0; 5.7; 9.0';
const ecSeries = '0.5; 0.55; 0.48; 0.52; 0.56; 0.51; 0.53; 0.55; 0.49; 1.8';
const bandText = (center: number, spread: number) => `[${fmt(center - 3 * spread)}; ${fmt(center + 3 * spread)}]`;

function RobustLab() {
  const [metric, setMetric] = useState<'ph' | 'ec'>('ph');
  const [sequence, setSequence] = useState(phSeries);
  const [innerText, setInner] = useState('0.5');
  const [outerText, setOuter] = useState('1.5');
  const values = parseSequence(sequence);
  const valid = values.length >= 3 && values.length <= 200 && values.every(n => inRange(n, 0, metric === 'ph' ? 14 : 10));
  const mean = valid ? values.reduce((a, b) => a + b, 0) / values.length : 0;
  const std = valid ? Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length) : 0;
  const summary = medianAndMad(values.slice(0, -1));
  const center = summary.median ?? 0;
  const mad = summary.mad ?? 0;
  const last = values.at(-1) ?? 0;
  const hampel = hampelFlag(last, center, mad);
  const robust = hampel?.robustSigma ?? 0;
  const inner = readNumber(innerText), outer = readNumber(outerText);
  const area = Math.PI * (outer ** 2 - inner ** 2);
  const areaValid = inner >= 0 && outer > inner && Number.isFinite(area) && area > 0;
  return <section className="space-y-3">
    <div className="flex flex-wrap gap-2">
      <button type="button" className={buttonClass} aria-pressed={metric === 'ph'} onClick={() => { setMetric('ph'); setSequence(phSeries); }}>Ví dụ pH có điểm 9,0</button>
      <button type="button" className={buttonClass} aria-pressed={metric === 'ec'} onClick={() => { setMetric('ec'); setSequence(ecSeries); }}>Ví dụ EC (dS/m)</button>
    </div>
    <Field label={`Chuỗi ${metric === 'ph' ? 'pH' : 'EC (dS/m)'} gồm 3–200 số`}>
      <textarea value={sequence} onChange={e => setSequence(e.target.value)} rows={2} className={`${inputClass} py-2`} />
    </Field>
    {!valid && <p role="alert">Nhập số hợp lệ, ngăn bằng dấu chấm phẩy hoặc khoảng trắng.</p>}
    {valid && <>
      <Distribution values={values} bands={[
        { label: 'Mean ± 3 Std', center: mean, spread: std, color: '#0369a1' },
        { label: 'Median ± 3 × 1,4826 MAD', center, spread: robust, color: '#047857' },
      ]} />
      <dl className="grid grid-cols-2 gap-2" aria-live="polite">
        <Stat label="Mean · Std tổng thể" value={`${fmt(mean)} · ${fmt(std)}`} />
        <Stat label="Median · MAD" value={`${fmt(center)} · ${fmt(mad)}`} />
        <Stat label="Mean ± 3 Std" value={bandText(mean, std)} />
        <Stat label="Median ± 3 × 1,4826 MAD" value={mad > 0 ? bandText(center, robust) : 'MAD bằng 0'} />
      </dl>
      <p className="text-sm">Điểm cuối {fmt(last)} · Mean/Std {std === 0 ? 'không phân tách' : Math.abs(last - mean) > 3 * std ? 'gắn cờ' : 'trong dải'} · Median/MAD {!hampel ? 'không phân tách' : hampel.flagged ? 'gắn cờ' : 'trong dải'}.</p>
    </>}
    <p className="text-sm">Median/MAD lấy các điểm trước để kiểm tra điểm cuối. Mean/Std minh họa ảnh hưởng khi tính cả điểm cuối. F2 trên App lọc chất lượng, loại bản hiện tại và yêu cầu ít nhất 10 bản trong 60 ngày.</p>
    <h3 className="font-semibold text-emerald-950">Diện tích vành khăn vùng rễ</h3>
    <div className="grid grid-cols-2 gap-3">
      <Numeric label="Bán kính trong r₁ (m)" value={innerText} setValue={setInner} />
      <Numeric label="Bán kính ngoài r₂ (m)" value={outerText} setValue={setOuter} />
    </div>
    <dl aria-live="polite"><Stat label="A = π(r₂² − r₁²)" value={areaValid ? `${fmt(area)} m²` : 'Cần 0 ≤ r₁ < r₂ và diện tích hữu hạn'} /></dl>
  </section>;
}

const actualFieldRecord = (r: {simulated?:boolean;researchSource?:unknown;id:string;notes?:string}) =>
  !r.simulated&&!r.researchSource&&!/^demo[-_]/i.test(r.id)&&!/mô phỏng/i.test(r.notes||'');
const nice = (value:number|null|undefined,digits=2) => value===null||value===undefined||!Number.isFinite(value)?'Chưa có':fmt(value,digits);

function CrossModalSopLab({garden}:{garden:Garden}) {
  const trees=useMemo(()=>roomStorageService.getTreeLocations(garden.id),[garden.id]);
  const [treeId,setTreeId]=useState(trees[0]?.id??'');
  const [innerText,setInner]=useState('');
  const [outerText,setOuter]=useState('');
  const [leafChoice,setLeafChoice]=useState('latest');
  const [waterState,setWaterState]=useState<'unknown'|'standing'|'none'>('unknown');
  const [interventionDate,setInterventionDate]=useState('');
  const [notes,setNotes]=useState(()=>{try{return fieldJournal.listNotes(garden.id);}catch{return [] as ReturnType<typeof fieldJournal.listNotes>;}});
  const records=useMemo(()=>roomStorageService.getMeasurements(garden.id).filter(r=>r.gardenId===garden.id&&actualFieldRecord(r)),[garden.id]);
  useEffect(()=>{
    if(!trees.some(t=>t.id===treeId))setTreeId(trees[0]?.id??'');
  },[trees,treeId]);
  useEffect(()=>{
    const reload=()=>{try{setNotes(fieldJournal.listNotes(garden.id));}catch{setNotes([]);}};
    reload();return fieldJournal.subscribe(reload);
  },[garden.id]);
  const tree=trees.find(t=>t.id===treeId);
  const treeRecords=useMemo(()=>records.filter(r=>r.spotId===treeId).sort((a,b)=>b.timestamp-a.timestamp),[records,treeId]);
  const reading=treeRecords[0];
  useEffect(()=>{
    setLeafChoice('latest');setWaterState('unknown');setInterventionDate('');setInner('');
    setOuter(tree?.canopyWidth&&tree.canopyWidth>0?String(tree.canopyWidth/2):'');
  },[treeId]);
  const selectedClass=leafChoice==='latest'?undefined:leafChoice;
  const r1=readNumber(innerText),r2=readNumber(outerText);
  const radiiValid=Number.isFinite(r1)&&Number.isFinite(r2)&&r1>=0&&r2>r1;
  const plan=buildCrossModalSop(garden,reading,treeRecords,{notes,innerM:radiiValid?r1:undefined,outerM:radiiValid?r2:undefined,
    standingWater:waterState==='standing',demonstrationClassId:selectedClass,treeAge:tree?.treeAge});
  const visionClass=SOP_LEAF_PROTOCOLS.find(p=>p.classId===plan.vision.classId);
  const timestamp=interventionDate?new Date(interventionDate).getTime():NaN;
  const verification=reviewFourCorners(garden,treeId,records,Number.isFinite(timestamp)?timestamp:NaN);
  const sources=new Map(SOP_SOURCES.map(s=>[s.id,s]));

  return <section className="space-y-4" aria-label="Phác đồ thực tế đất và lá">
    <header className="rounded-2xl bg-emerald-900 p-4 text-white">
      <p className="text-xs font-bold uppercase tracking-wide text-emerald-100">N2 · Hệ thống hỗ trợ quyết định khép kín</p>
      <h3 className="mt-1 text-xl font-extrabold">Từ tín hiệu đất và lá đến kiểm chứng</h3>
      <p className="mt-2 text-sm">Sàng lọc theo dữ liệu thật của cây đang chọn → phác đồ có nguồn → tính vùng hình học → so lại bốn góc. Màn này chỉ đọc số liệu và không lưu giả định.</p>
    </header>
    {!trees.length?<p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-950">Vườn chưa có cây để chọn.</p>:<>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Cây trong vườn đang mở"><select className={inputClass} value={treeId} onChange={e=>setTreeId(e.target.value)}>
          {trees.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
        </select></Field>
        <div className="rounded-xl border border-emerald-100 p-3 text-sm"><b className="text-emerald-950">Sa cấu dùng chung vườn</b>
          <p className="mt-1">{soilTextureLabel(garden.soilTexture)} · áp dụng chung cho mọi cây.</p>
          {garden.soilTexture==='unknown'&&<p className="mt-1 text-amber-800">Chưa biết; xác định một lần trong hồ sơ vườn. Không chọn riêng cho cây này.</p>}
        </div>
        <Numeric label="Bán kính chừa quanh cổ rễ r₁ (m)" value={innerText} setValue={setInner}/>
        <Numeric label="Bán kính mép tán r₂ (m)" value={outerText} setValue={setOuter}/>
      </div>
      {tree?.canopyWidth&&<p className="-mt-2 text-xs text-slate-600">r₂ được điền từ độ rộng tán đã có trong hồ sơ cây; bạn có thể sửa giá trị tính cho lần xem này. Không ghi ngược vào hồ sơ.</p>}
      <div className="grid gap-2 sm:grid-cols-4">
        <Stat label="pH · lần đo gần nhất" value={nice(reading?.ph)}/>
        <Stat label="CRS hiện tại · v3" value={plan.crs===null?'Chưa tính':`${fmt(plan.crs,2)}/100`}/>
        <Stat label="EC · lần đo gần nhất" value={nice(reading?.ec)}/>
        <Stat label="Ẩm · lần đo gần nhất" value={reading?.moisture==null?'Chưa có':`${nice(reading.moisture)}%`}/>
      </div>
      <p className="text-xs text-slate-600">{reading?`Lần đo ${new Date(reading.timestamp).toLocaleString('vi-VN')} · ${reading.locationName} · ${plan.state==='ready'?'đủ điều kiện đọc cùng mô hình':'chưa đủ điều kiện theo miền/nguồn CRS'}`:'Chưa có lần đo thực đủ căn cứ cho cây này. Mọi gợi ý theo đất sẽ ở chế độ kiểm tra dữ liệu.'} CRS (Dự đoán độ linh động Cadimi) dùng để sàng lọc. Xác nhận nồng độ Cd cần xét nghiệm.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Ảnh lá · dùng kết quả gần nhất hoặc chọn nhánh minh họa"><select className={inputClass} value={leafChoice} onChange={e=>setLeafChoice(e.target.value)}>
          <option value="latest">Ảnh đã phân tích mới nhất của cây</option>
          {SOP_LEAF_PROTOCOLS.map(p=><option key={p.classId} value={p.classId}>{p.label} · nhánh tham khảo</option>)}
        </select></Field>
        <Field label="Nước đọng tại gốc"><select className={inputClass} value={waterState} onChange={e=>setWaterState(e.target.value as typeof waterState)}>
          <option value="unknown">Chưa xác nhận</option><option value="standing">Có nước đọng</option><option value="none">Không thấy nước đọng</option>
        </select></Field>
      </div>
      <p className="text-xs text-slate-600">{leafChoice==='latest'?visionClass?`Ảnh lưu gần nhất: ${visionClass.label}${plan.vision.recordedAt?` · ${new Date(plan.vision.recordedAt).toLocaleString('vi-VN')}`:''}.`: 'Cây chưa có ảnh lá đã phân tích; có thể chọn nhánh tham khảo để xem cách xử lý, không phải kết quả AI thực địa.': 'Nhãn đang chọn chỉ mở nhánh minh họa; không thay đổi kết quả ảnh đã lưu.'}</p>

      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3" aria-live="polite">
        <h4 className="font-extrabold text-emerald-950">Vùng hình học dưới tán</h4>
        {plan.areaM2===null?<p className="mt-1 text-sm">Nhập 0 ≤ r₁ &lt; r₂ để tính A = π(r₂² − r₁²).</p>:<p className="mt-1 text-2xl font-black text-emerald-900">A = {fmt(plan.areaM2,3)} m²</p>}
        <p className="mt-1 text-xs text-slate-700">r₁ là ranh chừa quanh cổ rễ; r₂ là bán kính tán xấp xỉ hình tròn. A mô tả vùng hình học, không đo phân bố rễ và không tự quy đổi thành lượng vôi/phân.</p>
      </div>

      <div className="space-y-3">
        {plan.steps.map((step,i)=><article key={step.title} className="rounded-xl border border-emerald-100 p-3">
          <h4 className="font-extrabold text-emerald-950">Bước {i+1} · {step.title}</h4>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{step.items.map((item,j)=><li key={j}>{item}</li>)}</ul>
          {!!step.sourceIds.length&&<details className="mt-2 text-sm"><summary className="min-h-11 cursor-pointer py-2 font-bold text-emerald-800">Nguồn tài liệu ({step.sourceIds.length})</summary>
            <ul className="space-y-2">{[...new Set(step.sourceIds)].map(id=>{const s=sources.get(id);return s?<li key={id}><a className="font-semibold underline" href={s.url} target="_blank" rel="noreferrer">[{id}] {s.title}</a><p className="mt-1 text-xs text-slate-600">{s.locator} · {s.scope}</p></li>:null;})}</ul>
          </details>}
        </article>)}
      </div>
      <details className="rounded-xl border border-amber-200 bg-amber-50 p-3">
        <summary className="min-h-11 cursor-pointer py-2 font-bold text-amber-950">Khung định mức có điều kiện trong tài liệu</summary>
        <ul className="mt-2 space-y-3 text-sm">{plan.referenceFrames.map(f=><li key={f.id} className="border-t border-amber-200 pt-2">
          <b>{f.label}: {f.minKg}–{f.maxKg} {f.unit}</b> · {f.material}<p className="mt-1">{f.condition}</p>
          <a className="underline" href={sources.get(f.sourceId)?.url} target="_blank" rel="noreferrer">Nguồn [{f.sourceId}] · {sources.get(f.sourceId)?.title}</a>
        </li>)}</ul>
        <p className="mt-3 text-xs text-amber-950">Không có hệ số đã thẩm định để đổi khung kg/cây thành liều theo A, tán hoặc lớp USDA. Đối chiếu tuổi, giai đoạn, loại vật liệu, pH, thoát nước và nhãn trước khi áp dụng; không dùng các khung trên cho ca úng/bệnh nếu khác điều kiện nguồn.</p>
      </details>

      <section className="space-y-3 rounded-xl border border-sky-200 bg-sky-50 p-3">
        <div><h4 className="font-extrabold text-sky-950">Kiểm chứng sau can thiệp · ngày 7–14</h4><p className="mt-1 text-sm">Chọn ngày đã xử lý. App chỉ ghép lần đo nền trong 24 giờ trước với lần đo sau tại đúng góc, cùng cây, máy, nguồn pH và độ sâu; không tạo số đo thiếu.</p></div>
        <Field label="Ngày đã can thiệp"><input type="datetime-local" value={interventionDate} onChange={e=>setInterventionDate(e.target.value)} className={inputClass}/></Field>
        <p className="text-sm">Ghép được {interventionDate?verification.coverage:0}/4 góc · {verification.modelVersion}. Chỉ tổng hợp trung bình khi đủ cả bốn cặp.</p>
        <div className="overflow-x-auto"><table className="w-full min-w-[520px] text-left text-xs"><thead><tr><th className="p-2">Góc</th><th className="p-2">pH trước → sau</th><th className="p-2">ΔpH</th><th className="p-2">ΔCRS</th><th className="p-2">Ngày</th></tr></thead>
          <tbody>{verification.rows.map(r=><tr key={r.corner} className="border-t border-sky-200"><td className="p-2">{r.corner}</td><td className="p-2">{nice(r.phBefore)} → {nice(r.phAfter)}</td><td className="p-2">{nice(r.deltaPh,3)}</td><td className="p-2">{nice(r.deltaCrs,3)}</td><td className="p-2">{nice(r.days,1)}</td></tr>)}</tbody>
        </table></div>
        {verification.coverage===4&&<div className="grid grid-cols-2 gap-2"><Stat label="Trung bình ΔpH (4 góc)" value={nice(verification.meanDeltaPh,3)}/><Stat label="Trung bình ΔCRS v3 (4 góc)" value={nice(verification.meanDeltaCrs,3)}/></div>}
        <p className="text-xs text-slate-700">{verification.note} Cửa sổ 7–14 ngày là lịch theo dõi của dự án, chưa phải hiệu quả hồi phục đã kiểm định.</p>
      </section>
    </>}
  </section>;
}

function KnnLab() {
  const [file, setFile] = useState<File | null>(null);
  const [query, setQuery] = useState('');
  const [outcome, setOutcome] = useState('');
  async function compare() {
    if (!file) return;
    setOutcome('');
    try {
      if (file.size > 5_000_000) throw new Error('Tệp vượt quá 5 MB.');
      const candidate = readKnnCandidate(JSON.parse(await file.text()));
      const value = predictKnnCd(candidate, query.split(';').map(readNumber));
      setOutcome(value === null ? 'Cần đủ bốn chỉ số hợp lệ, ngăn bằng dấu chấm phẩy.'
        : `kNN: ${fmt(value, 6)} mg/kg · ${candidate.rows.length} cặp · phương pháp chiết: ${candidate.method}.`);
    } catch (error) {
      setOutcome(error instanceof SyntaxError ? 'Tệp chưa phải JSON hợp lệ.'
        : error instanceof Error ? error.message : 'Không đọc được tệp.');
    }
  }
  return <section className="space-y-3">
    <h3 className="font-bold">Đối chứng kNN · nghiên cứu</h3>
    <p className="text-sm">Chọn tệp candidate-model.json do bộ đánh giá kNN tạo. Tệp chỉ được đọc trên máy này.</p>
    <Field label="Tệp mô hình kNN"><input type="file" accept=".json,application/json" className={inputClass}
      onChange={event => { setFile(event.target.files?.[0] ?? null); setOutcome(''); }} /></Field>
    <Field label="pH; EC (dS/m); ẩm (%); nhiệt (°C)">
      <input value={query} className={inputClass} onChange={event => { setQuery(event.target.value); setOutcome(''); }} />
    </Field>
    <button type="button" className={buttonClass} disabled={!file} onClick={() => void compare()}>Chạy đối chứng</button>
    <p role="status">{outcome || 'Chưa có kết quả đối chứng.'}</p>
    <p className="text-sm">Kết quả chỉ để đối chiếu phương pháp trong nghiên cứu. CRS của vườn dùng mô hình riêng.</p>
  </section>;
}

export function AlgorithmLabPanel({garden}:{garden:Garden}) {
  const [tab, setTab] = useState(0);
  return <section aria-label="Phòng thí nghiệm thuật toán" className="space-y-4 rounded-2xl border border-emerald-200 bg-white p-3 text-slate-800 sm:p-5">
    <header>
      <h2 className="text-xl font-bold text-emerald-950">Phòng thí nghiệm thuật toán</h2>
      <p className="mt-1 text-sm">Các mục thuật toán phục vụ nghiên cứu. Phác đồ thực tế đọc số liệu và ảnh đã lưu của cây.</p>
    </header>
    <nav aria-label="Chọn mô phỏng" className="grid grid-cols-2 gap-2">
      {tabs.map((label, i) => <button type="button" key={label} aria-pressed={tab === i} onClick={() => setTab(i)}
        className={`min-h-11 rounded-lg border px-2 py-2 text-sm font-semibold ${tab === i ? 'border-emerald-800 bg-emerald-800 text-white' : 'border-emerald-200 bg-white text-emerald-950'}`}>{label}</button>)}
    </nav>
    <div hidden={tab !== 0}><CrsLab /></div>
    <div hidden={tab !== 1}><RlsLab /></div>
    <div hidden={tab !== 2}><LeafLab /></div>
    <div hidden={tab !== 3}><RobustLab /></div>
    <div hidden={tab !== 4}><CrossModalSopLab garden={garden}/></div>
    <div hidden={tab !== 5}><KnnLab /></div>
  </section>;
}

export default AlgorithmLabPanel;
