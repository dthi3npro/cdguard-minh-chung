import { gardenStorage } from '../services/gardenAccount';
import {tuanTuongGroupForTree,tuanTuongTreeSummary} from '../services/tuanTuongTrees';
import {TUAN_TUONG_GARDEN_ID} from '../services/gardenFieldData';
import {GardenFieldSourcePanel} from '../components/GardenFieldSourcePanel';
import {GardenSoilProfile} from '../components/GardenSoilProfile';
import {researchRecordLabel} from '../services/fptResearchGarden';
import {gardenGridUrl,workspaceUrl} from '../services/treeWorkspace';
import {GardenGrid} from '../components/GardenGrid';
import {TreeProfileForm,type TreePosition} from '../components/TreeProfileForm';
import {TreeDetailView} from './TreeDetailView';
import React, { useEffect, useMemo, useState } from 'react';
import { FertilizerJournalPanel } from '../components/FertilizerJournalPanel';
import { NutrientEstimatesPanel } from '../components/NutrientEstimatesPanel';
import { ALERT_CONFIG } from '../alerts/config';
import type { CareStage } from '../alerts/types';
import { PhIndexPanel } from '../components/PhIndexPanel';
import { gardenSoilLabel } from '../config/soilParams';
import { limingElapsed, limingSummary } from '../services/gardenLiming';
import { ArrowLeft, CalendarDays, Camera, Check, CheckCircle2, ChevronRight, ClipboardList, Download, History, Leaf, List, Map, MapPin, Pencil, Plus, QrCode, Search, Sprout, Trash2 } from 'lucide-react';
import QRCode from 'qrcode';
import { CareEntryForm } from '../components/CareEntryForm';
import { createTreeSnapshotUrl } from '../services/treeSnapshot';
import { downloadGardenBackup } from '../services/gardenBackup';
import { Garden } from '../types';
import { DetailedMeasurement, roomStorageService, TreeLocation } from '../services/roomStorageService';
import { FieldCase, FieldNote, FieldTask, fieldJournal } from '../services/fieldJournalService';
import { GardenTreeLegend } from '../components/GardenTreeLegend';
import {effectiveTreeGarden} from '../services/treeCareContext';
import { gardenTreeStatus } from '../config/gardenTreeVisuals';
import {gardenZones,treePositionCode,placeUnlocatedTrees} from '../services/gardenLayout';
import {phiYenReview} from '../data/phiYenReadings';
import { isRecordedFieldMeasurement } from '../services/soilRuleAnalysis';

interface FieldGardenTabProps {
  garden: Garden;
  initialTreeId?: string;
  onMeasure: (treeId: string) => void;
  onPhoto: (treeId: string) => void;
  onHistory: () => void;
  onUpdateGarden?: (garden:Garden)=>void;
  onChooseGarden?:()=>void;
  onManageGardens: () => void;
}

const date = (value: number) => !value?'Chưa có ngày đo':new Date(value).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const taskDetail = (task: FieldTask) => task.recommendationKey?.startsWith('evidence-')
  ? task.detail?.split(/(https:\/\/[^\s]+)/g).map((part,i) => part.startsWith('https://')
    ? <a key={i} href={part} target="_blank" rel="noreferrer" className="font-semibold text-emerald-800 underline">Mở nguồn ↗</a>
    : part)
  : task.detail;
const actual = (record: DetailedMeasurement) => !record.simulated && !/^demo[-_]/i.test(record.id) && !/mô phỏng/i.test(record.notes || '');
const recordSourceLabel = (record: DetailedMeasurement, gardenId: string) => record.synthetic ? 'Dữ liệu minh họa · lưu trên thiết bị' : record.researchSource ? `${record.researchSource.sourceFile} · nhóm ${record.researchSource.groupId} / ${record.researchSource.replicate} · dữ liệu thí nghiệm` : record.importedFromBackup ? 'Khôi phục từ file sao lưu · chưa đối chiếu bản lưu trực tuyến' : !actual(record)
  ? 'Mẫu mô phỏng · lưu trên thiết bị'
  : isRecordedFieldMeasurement(gardenId, record.id) ? 'Ghi chép hiện trường · lưu trên thiết bị'
    : record.manuallyAssigned
      ? record.syncedToCloud ? 'Đã lưu trên hệ thống · cây do người dùng xác nhận' : 'Đã lưu trên thiết bị · cây do người dùng xác nhận, chưa lưu lên hệ thống'
      : record.syncedToCloud ? 'Đã lưu trên hệ thống' : 'Đã lưu trên thiết bị · Chưa lưu lên hệ thống';
const inputClass = 'w-full min-h-12 rounded-xl border border-slate-300 bg-white px-3 py-3 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600';
const secondary = 'min-h-12 rounded-xl border border-slate-200 bg-white px-4 py-3 font-semibold text-slate-700 inline-flex items-center justify-center gap-2 disabled:opacity-40';
const primary = 'min-h-12 rounded-xl bg-emerald-800 px-4 py-3 font-bold text-white inline-flex items-center justify-center gap-2 disabled:opacity-40';

// The legacy storage reader swallows errors; never mistake an unreadable store for an empty garden.
function assertReadableStore(keys: string[]) {
  try {
    keys.forEach(key => { const raw = gardenStorage.getItem(key); if (raw && !Array.isArray(JSON.parse(raw))) throw new Error('format'); });
  } catch { throw new Error('Không đọc được hồ sơ cây trên thiết bị. Dữ liệu cũ vẫn được giữ; hãy kiểm tra quyền lưu trữ trước khi chỉnh sửa.'); }
}



export const FieldGardenTab: React.FC<FieldGardenTabProps> = ({ garden, initialTreeId, onMeasure, onPhoto, onHistory, onManageGardens, onUpdateGarden, onChooseGarden }) => {
  const [trees, setTrees] = useState<TreeLocation[]>([]);
  const [rawMeasurements, setRawMeasurements] = useState<DetailedMeasurement[]>([]);
  const measurements = useMemo(()=>rawMeasurements.filter(item=>!phiYenReview(item).excluded),[rawMeasurements]);
  const [tasks, setTasks] = useState<FieldTask[]>([]);
  const [notes, setNotes] = useState<FieldNote[]>([]);
  const [cases, setCases] = useState<FieldCase[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(initialTreeId || null);
  const [mode, setMode] = useState<'list' | 'map'>(()=>{if(garden.researchDataset)return 'list';try{return localStorage.getItem('cdguard:garden-view')==='list'?'list':'map';}catch{return 'map';}});
  useEffect(()=>{try{localStorage.setItem('cdguard:garden-view',mode);}catch{/* Keep this session usable. */}},[mode]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'unmeasured' | 'followup'>('all');
  const [editor, setEditor] = useState<TreeLocation | 'new' | null>(null);
  const [addPosition,setAddPosition]=useState<TreePosition|undefined>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const reload = () => {
    try {
      assertReadableStore(['room_tree_locations', 'room_measurements']);
      setTrees(roomStorageService.getTreeLocations(garden.id));
      setRawMeasurements(roomStorageService.getRawMeasurements(garden.id).filter(item => item.gardenId === garden.id && actual(item)));
      setTasks(fieldJournal.listTasks(garden.id)); setNotes(fieldJournal.listNotes(garden.id)); setCases(fieldJournal.listCases(garden.id));
    }
    catch (e) { setError((e as Error).message); }
  };

  useEffect(() => {
    reload();
    const unsubTrees = roomStorageService.subscribeTreeLocations(reload);
    const unsubJournal = fieldJournal.subscribe(reload);
    const onStorage = (e: StorageEvent) => { if (e.key === 'room_measurements' || e.key === null) reload(); };
    window.addEventListener('storage', onStorage); window.addEventListener('focus', reload);
    window.addEventListener('cdguard:measurements-changed',reload);
    return () => { unsubTrees(); unsubJournal(); window.removeEventListener('storage', onStorage); window.removeEventListener('focus', reload);window.removeEventListener('cdguard:measurements-changed',reload); };
  }, [garden.id]);

  useEffect(() => { setSelectedId(initialTreeId || null); setSearch(''); setFilter('all'); setError(''); setNotice(''); setEditor(null); }, [garden.id, initialTreeId]);

  const openTree = (id:string) => {
    setSelectedId(id);
    window.history.pushState(null,'',workspaceUrl(new URL(window.location.href),garden.id,id,'summary'));
  };
  const closeTree = () => {
    setSelectedId(null);
    window.history.pushState(null,'',gardenGridUrl(new URL(window.location.href),garden.id));
  };
  useEffect(()=>{
    const restore=()=>{
      const params=new URLSearchParams(window.location.search);
      const id=params.get('garden')===garden.id?params.get('tree'):null;
      setSelectedId(id&&roomStorageService.getTreeLocations(garden.id).some(tree=>tree.id===id)?id:null);
      setEditor(null);
    };
    window.addEventListener('popstate',restore);
    return()=>window.removeEventListener('popstate',restore);
  },[garden.id]);

  const latest = useMemo(() => {
    const result = new globalThis.Map<string, DetailedMeasurement>();
    rawMeasurements.forEach(record => { if (!result.has(record.spotId)) result.set(record.spotId, record); });
    return result;
  }, [rawMeasurements]);
  const pendingTrees = new Set(tasks.filter(task => task.status === 'todo' && task.treeId).map(task => task.treeId));
  const visibleTrees = placeUnlocatedTrees<TreeLocation>(garden,trees).filter(tree => (!search.trim() || `${tree.name} ${tree.variety} ${tree.spotNumber}`.toLocaleLowerCase('vi').includes(search.toLocaleLowerCase('vi').trim()))
    && (filter === 'all' || (filter === 'unmeasured' ? !latest.has(tree.id)&&!tuanTuongGroupForTree(garden.id,tree.id) : pendingTrees.has(tree.id))));
  const selected = trees.find(tree => tree.id === selectedId);


  const exportJournal = () => {
    try {
      downloadGardenBackup(garden);
      setNotice('Đã tạo bản sao nhật ký và số đo của vườn này.');
    } catch (e) { setError((e as Error).message); }
  };

  if(selected && !editor) return <React.Fragment key={selected.id}><TreeProfile tree={selected} garden={garden} onUpdateGarden={onUpdateGarden} measurements={measurements.filter(record => record.spotId === selected.id)} tasks={tasks.filter(task => task.treeId === selected.id)} notes={notes.filter(note => note.treeId === selected.id)} cases={cases.filter(item => item.treeId === selected.id)} onClose={closeTree} onEdit={() => setEditor(selected)} onMeasure={() => { setSelectedId(null); onMeasure(selected.id); }} onPhoto={() => { setSelectedId(null); onPhoto(selected.id); }} /></React.Fragment>;

  return <div className="cdg-field-garden mx-auto max-w-4xl space-y-3 p-3 pb-4 text-base text-slate-800">
    <section className="cdg-field-garden-heading">{garden.researchDataset&&<p className="rounded-xl bg-amber-50 p-3 text-sm font-bold">{garden.researchDataset.label} · Không phải cây lấy mẫu thực địa · 8 nhóm A/B</p>}
      <div className="flex items-center justify-between gap-3"><p className="text-sm font-bold uppercase tracking-widest text-emerald-700">Hồ sơ vườn</p><button type="button" data-guide="change-garden" onClick={onChooseGarden||onManageGardens} className="min-h-11 inline-flex items-center gap-1 text-sm font-semibold text-emerald-800">Đổi vườn<ChevronRight size={16} /></button></div>
      <h1 className="mt-1 text-[28px] font-bold leading-tight tracking-tight text-slate-900">{garden.name}</h1>
      <p className="mt-2 flex items-start gap-1.5 text-slate-500"><MapPin size={18} className="mt-1 shrink-0" /><span>{[garden.ward, garden.district, garden.province].filter(Boolean).join(', ') || 'Chưa cập nhật địa chỉ'}</span></p>
      <div className="cdg-field-counts mt-3 grid grid-cols-3 divide-x divide-emerald-100 rounded-2xl bg-emerald-50 py-2">
        {[[garden.researchDataset?'Cây đại diện':'Cây trong vườn', trees.length], [garden.researchDataset?'Có pH nguồn':'Có số đo', trees.filter(tree => latest.has(tree.id)||tuanTuongGroupForTree(garden.id,tree.id)).length], ['Việc cần làm', tasks.filter(task => task.status === 'todo').length]].map(([label, count]) => <div className="px-2 text-center" key={label}><p className="text-2xl font-bold text-emerald-950">{count}</p><p className="mt-1 text-xs font-medium text-emerald-800">{label}</p></div>)}
      </div>
    </section>
    {onUpdateGarden&&<GardenSoilProfile garden={garden} onSaved={onUpdateGarden} step/>}
    <button type="button" onClick={onManageGardens} className="min-h-11 w-full rounded-xl border border-emerald-800 px-3 text-sm font-bold text-emerald-900">Cấu hình vườn &amp; sơ đồ</button>
    {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-800">{error}<button className="ml-2 underline" onClick={() => { setError(''); reload(); }}>Thử lại</button></div>}
    {notice && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-emerald-900">{notice}</p>}
    <GardenFieldSourcePanel gardenId={garden.id}/>
    {garden.id===TUAN_TUONG_GARDEN_ID&&trees.length>0&&!trees.some(tree=>tuanTuongGroupForTree(garden.id,tree.id))&&<p className="rounded-xl bg-amber-50 p-3 text-sm">Vườn đã có hồ sơ cây. Chưa tự ghép số đo gốc vào các cây này vì chưa xác nhận cây tương ứng; mở “số đo gốc của vườn” để xem từng nhóm.</p>}
    <section className="space-y-3" data-guide="garden-trees">
      <div className="flex items-center justify-between gap-2"><h2 className="text-xl font-bold text-slate-900">Chọn cây</h2><button type="button" aria-label="Thêm cây" onClick={() => {setAddPosition(undefined);setEditor('new');}} className="flex min-h-12 min-w-12 items-center justify-center rounded-xl bg-emerald-800 text-white"><Plus size={23} /></button></div>
      <div className="relative"><Search className="absolute left-3 top-3.5 text-slate-400" size={20} /><input aria-label="Tìm cây" type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Tìm theo tên hoặc mã cây" className={`${inputClass} pl-10`} /></div>

      <div className="flex flex-wrap gap-2">{([['all', 'Tất cả'], ['unmeasured', 'Chưa đo'], ['followup', 'Có việc hẹn']] as const).map(([key, label]) => <button key={key} type="button" onClick={() => setFilter(key)} aria-pressed={filter === key} className={`min-h-11 rounded-full px-4 text-sm font-semibold ${filter === key ? 'bg-emerald-900 text-white' : 'border border-slate-200 bg-white text-slate-600'}`}>{label}</button>)}</div>
      <div className="cdg-garden-view-switch" role="group" aria-label="Chế độ xem cây" hidden={!!garden.researchDataset}><button type="button" aria-pressed={mode==='map'} onClick={()=>setMode('map')}><Map size={18}/>Sơ đồ</button><button type="button" aria-pressed={mode==='list'} onClick={()=>setMode('list')}><List size={18}/>Danh sách</button></div>
      {garden.researchDataset?<p className="text-xs">CRS minh họa: xanh 0–&lt;25, vàng 25–&lt;50, cam 50–&lt;75, đỏ 75–100. Chưa phải ngưỡng an toàn.</p>:<GardenTreeLegend/>}
      {!garden.researchDataset&&mode==='map'?<GardenGrid garden={garden} trees={trees} records={rawMeasurements} visibleTreeIds={new Set(visibleTrees.map(t=>t.id))} onSelect={openTree} onAdd={position=>{setAddPosition(position);setEditor('new');}} onUpdate={onUpdateGarden}/>:visibleTrees.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center"><Sprout className="mx-auto text-emerald-600" size={36} /><h3 className="mt-3 text-lg font-bold">{trees.length ? 'Không tìm thấy cây phù hợp' : 'Bắt đầu từ cây đầu tiên'}</h3><p className="mt-2 text-slate-500">{trees.length ? 'Thử tên khác hoặc chọn bộ lọc Tất cả.' : 'Thêm tên cây và vị trí. Số đo sẽ xuất hiện sau khi bạn đo và lưu.'}</p>{!trees.length && <button type="button" className={`${primary} mt-5`} onClick={() => {setAddPosition(undefined);setEditor('new');}}><Plus size={20} />Thêm cây</button>}</div>
      : <div className="cdg-garden-tree-list" aria-label="Danh sách cây">{visibleTrees.map(tree => {
        const record = latest.get(tree.id), sourceSummary=!record?tuanTuongTreeSummary(garden.id,tree.id):null, sourceGroup=tuanTuongGroupForTree(garden.id,tree.id), status = gardenTreeStatus(record,effectiveTreeGarden(garden,tree),sourceSummary?.crs);
        const position = tree.row&&tree.col?treePositionCode(tree.row,tree.col,garden.zones?.length?gardenZones(garden,trees).find(z=>z.id===tree.zoneId):undefined):'Chưa xếp ô';
        return <button key={tree.id} type="button" onClick={()=>openTree(tree.id)} aria-label={`${tree.name}, ${position}, ${status.label}`} className="cdg-garden-tree-row" style={{borderLeftColor:status.color}}>
          <span className="cdg-garden-tree-avatar" style={{color:status.color,background:status.tint}}><Sprout size={25}/></span>
          <span className="min-w-0 flex-1"><span className="flex items-center gap-2"><strong className="truncate text-base">{tree.name}</strong><small className="ml-auto shrink-0 text-slate-500">{position}</small><ChevronRight size={16}/></span>
            <span className="cdg-garden-tree-status" ><i style={{background:status.color}}/>{status.label}</span>{sourceSummary?.ph!=null&&<span className="block text-xs">pH {sourceSummary.ph.toLocaleString('vi-VN',{maximumFractionDigits:2})}</span>}
            {record?<><span className="cdg-garden-tree-metrics"><span>pH <b>{Number.isFinite(record.ph)?record.ph.toLocaleString('vi-VN',{maximumFractionDigits:2}):'—'}</b></span><span>EC <b>{Number.isFinite(record.ec)?record.ec.toFixed(2):'—'}</b><small> dS/m</small></span><span>Ẩm <b>{Number.isFinite(record.moisture)?record.moisture.toFixed(0):'—'}%</b></span></span><small className="mt-1 block text-slate-500">{researchRecordLabel(record)}</small></>:<small className="mt-1 block text-slate-500">{sourceGroup?'4 dòng nguồn · chưa xác nhận ngày giờ':'Chạm để mở hồ sơ và đo'}</small>}
            {pendingTrees.has(tree.id)&&<small className="mt-1 flex items-center gap-1 text-amber-800"><CalendarDays size={13}/>Có việc hẹn</small>}
          </span>
        </button>;
      })}</div>}

    </section>
    <PhIndexPanel garden={garden} reading={measurements[0]} />
    <div className="grid grid-cols-2 gap-3"><button type="button" onClick={onHistory} className={secondary}><History size={19} />Theo dõi vườn</button><button type="button" onClick={exportJournal} className={secondary}><Download size={19} />Tải bản sao</button></div>
    <FertilizerJournalPanel gardenId={garden.id} />
    <p className="text-center text-xs leading-relaxed text-slate-500">Hồ sơ lưu trên máy · sao lưu trước khi xóa dữ liệu trình duyệt.</p>
    {editor && <TreeProfileForm position={addPosition} garden={garden} tree={editor === 'new' ? undefined : editor} onClose={() => setEditor(null)} onSaved={id => { setEditor(null); openTree(id); reload(); }} />}
  </div>;
};

function TreeProfile({ garden, tree, measurements, tasks, notes, cases, onClose, onEdit, onMeasure, onPhoto, onUpdateGarden }: { onUpdateGarden?:(garden:Garden)=>void; garden: Garden; tree: TreeLocation; measurements: DetailedMeasurement[]; tasks: FieldTask[]; notes: FieldNote[]; cases: FieldCase[]; onClose: () => void; onEdit: () => void; onMeasure: () => void; onPhoto: () => void }) {
  const [panel, setPanel] = useState<'timeline' | 'task' | 'note' | 'case' | 'qr'>('timeline');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [qr, setQr] = useState('');
  const [followupFor, setFollowupFor] = useState('');
  const [beforeId, setBeforeId] = useState(measurements[1]?.id || '');
  const [afterId, setAfterId] = useState(measurements[0]?.id || '');
  const latest = measurements[0];
  const before = measurements.find(record => record.id === beforeId);
  const after = measurements.find(record => record.id === afterId);
  const comparisonReady = before && after && before.timestamp < after.timestamp;
  const [qrLink, setQrLink] = useState('');
  useEffect(() => { if (panel !== 'qr') return; try { setQrLink(createTreeSnapshotUrl(garden, tree, measurements.find(actual))); } catch (cause) { setError((cause as Error).message); } }, [panel, garden.id, tree.id, measurements]);
  useEffect(() => { let active = true; if (panel === 'qr' && qrLink) QRCode.toDataURL(qrLink, { width: 320, margin: 2, color: { dark: '#065f46', light: '#ffffff' } }).then(value => { if (active) setQr(value); }).catch(() => { if (active) setError('Chưa tạo được mã QR. Bạn vẫn có thể sao chép liên kết cây.'); }); return () => { active = false; }; }, [panel, qrLink]);
  const attempt = (work: () => void, success: string) => { setError(''); try { work(); setNotice(success); setPanel('timeline'); } catch (e) { setError((e as Error).message); } };
  const events = [
    ...measurements.map(record => ({ id: `reading-${record.id}`, at: record.timestamp, title: actual(record) ? 'Đã lưu số đo' : 'Mẫu mô phỏng', detail: `pH ${record.ph.toLocaleString('vi-VN',{maximumFractionDigits:2})} · EC ${(Number.isFinite(record.ec)?record.ec.toFixed(2):'—')} dS/m · Ẩm ${(Number.isFinite(record.moisture)?record.moisture.toFixed(0):'—')}% · ${(Number.isFinite(record.temperature)?record.temperature.toFixed(1):'—')}°C`, kind: 'reading', photo: undefined, status: recordSourceLabel(record, garden.id), note: undefined as FieldNote | undefined })),
    ...notes.map(note => ({ id: `note-${note.id}`, at: note.createdAt, title: note.kind === 'photo' ? 'Ảnh theo dõi cây' : 'Ghi chú thực địa', detail: note.text + (note.structured ? `\nVấn đề: ${note.structured.problem || 'Chưa ghi'}\nBiện pháp: ${note.structured.treatment || 'Chưa ghi'}\nKết quả: ${note.structured.outcome || 'Chưa ghi'}` : ''), kind: 'note', photo: note.photo, status: 'Lưu trên thiết bị', note })),
    ...tasks.filter(task => task.status === 'done').map(task => ({ id: `task-${task.id}`, at: task.completedAt || task.createdAt, title: 'Đã làm: ' + task.title, detail: task.detail || 'Chủ vườn đã đánh dấu hoàn thành.', kind: 'task', photo: undefined, status: 'Lưu trên thiết bị', note: undefined as FieldNote | undefined })),
    ...cases.map(item => ({ id: `case-${item.id}`, at: item.createdAt, title: 'Ca xử lý: ' + item.problem, detail: `Đã làm: ${item.treatment}\nQuan sát: ${item.outcome}\nĐối chiếu: ${item.evidenceReference}\nChủ vườn tự ghi nhận · Chưa thẩm định`, kind: 'case', photo: undefined, status: 'Lưu trên thiết bị', note: undefined as FieldNote | undefined })),
  ].sort((a, b) => b.at - a.at);

  return <TreeDetailView garden={garden} tree={tree} measurements={measurements} onEdit={onEdit} onMeasure={onMeasure} onBack={onClose} onUpdateGarden={onUpdateGarden} journal={<details className="cdg-disclosure mt-5"><summary>Nhật ký, ảnh, việc hẹn & QR</summary>
    <div className="space-y-5">
      <button type="button" onClick={onPhoto} className="min-h-12 rounded-xl bg-purple-800 px-4 py-3 font-bold text-white inline-flex items-center justify-center gap-2"><Camera size={20}/>Chụp ảnh cây</button>
      {error && <p role="alert" className="text-rose-800">{error}</p>}{notice && <p role="status">{notice}</p>}
      {tasks.some(task => task.status === 'todo') && <section className="space-y-3"><h3 className="text-lg font-bold">Việc cần làm</h3>{tasks.filter(task => task.status === 'todo').map(task => <div key={task.id} className="rounded-2xl border border-amber-200 bg-amber-50 p-4"><p className="font-bold text-slate-900">{task.title}</p>{task.detail && <p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-slate-600">{taskDetail(task)}</p>}<p className="mt-2 text-sm text-amber-900">{task.dueAt ? `Hẹn ${date(task.dueAt)}` : 'Chưa đặt ngày hẹn'}{task.source === 'ai' ? ' · Từ trợ lý' : ''}</p><button type="button" className={`${secondary} mt-3 w-full`} onClick={() => attempt(() => { fieldJournal.completeTask(task.id); setFollowupFor(task.title); }, 'Đã ghi nhận hoàn thành. Có thể hẹn kiểm tra lại ở bên dưới.')}><CheckCircle2 size={20} />Đánh dấu đã làm</button></div>)}</section>}
      {followupFor && <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4"><p className="font-bold">Theo dõi sau xử lý</p><p className="mt-1 text-sm text-emerald-900">Đặt lịch đo hoặc chụp lại sau “{followupFor}”.</p><button type="button" className={`${primary} mt-3 w-full`} onClick={() => setPanel('task')}><CalendarDays size={18} />Hẹn kiểm tra lại</button></div>}
      <div className="grid grid-cols-2 gap-2">{([['task', 'Thêm việc', ClipboardList], ['note', 'Ghi chú', Pencil], ['case', 'Ghi ca xử lý', Leaf], ['qr', 'Mã QR cây', QrCode]] as const).map(([key, label, Icon]) => <button type="button" key={key} className={`${secondary} ${panel === key ? 'border-emerald-500 bg-emerald-50 text-emerald-900' : ''}`} onClick={() => { setPanel(key); setError(''); setNotice(''); }}><Icon size={18} />{label}</button>)}</div>
      {panel !== 'timeline' && <button type="button" className="flex min-h-11 items-center gap-2 font-semibold text-emerald-800" onClick={() => setPanel('timeline')}><ArrowLeft size={18} />Trở về nhật ký</button>}
      {panel === 'task' && <form className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4" onSubmit={e => { e.preventDefault(); const form = new FormData(e.currentTarget); attempt(() => { fieldJournal.addTask({ gardenId: garden.id, treeId: tree.id, title: String(form.get('title')), detail: String(form.get('detail')), dueAt: form.get('due') ? new Date(String(form.get('due'))).getTime() : undefined, source: 'manual' }); setFollowupFor(''); }, 'Đã lưu việc cần làm trên thiết bị.'); }}><h3 className="text-lg font-bold">{followupFor ? 'Hẹn kiểm tra lại' : 'Việc cần làm mới'}</h3><label className="block space-y-2"><span>Tên công việc</span><input name="title" required maxLength={300} defaultValue={followupFor ? `Kiểm tra lại: ${followupFor}` : ''} placeholder="Ví dụ: đo lại sau mưa" className={inputClass} /></label><label className="block space-y-2"><span>Ngày, giờ hẹn</span><input name="due" type="datetime-local" className={inputClass} /></label><label className="block space-y-2"><span>Cần quan sát / làm gì?</span><textarea name="detail" rows={3} maxLength={4000} className={inputClass} /></label><p className="text-sm text-slate-500">Lịch hẹn hiện trong app; chưa gửi thông báo khi app đóng.</p><button type="submit" className={`${primary} w-full`}>Lưu công việc</button></form>}
      {panel === 'note' && <CareEntryForm key={`note-${tree.id}`} mode="note" gardenId={garden.id} treeId={tree.id} latest={latest} onSaved={message => { setNotice(message); setPanel('timeline'); }} />}
      {panel === 'qr' && <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 text-center"><h3 className="text-lg font-bold">Mở đúng hồ sơ {tree.name}</h3>{qr && <img src={qr} alt={`Mã QR của ${tree.name}`} className="mx-auto w-full max-w-[280px]" />}<p className="text-sm leading-relaxed text-slate-500">QR chia sẻ thẻ chỉ đọc gồm tên, giống, hàng/vị trí và số đo gần nhất lúc tạo mã. Điện thoại khác mở được ngay, không cần có sẵn hồ sơ vườn. Chỉ chia sẻ khi bạn đồng ý công khai các thông tin này.</p><div className="flex flex-wrap justify-center gap-2">{qr && <a download={`QR-${tree.spotNumber}.png`} href={qr} className={secondary}><Download size={18} />Tải mã QR</a>}<button type="button" className={secondary} onClick={async () => { try { await navigator.clipboard.writeText(qrLink); setNotice('Đã sao chép liên kết cây.'); } catch { setError('Không thể tự sao chép. Nhấn giữ liên kết bên dưới để sao chép.'); } }}>Sao chép link</button></div><input aria-label="Liên kết cây" readOnly value={qrLink} onFocus={e => e.currentTarget.select()} className={`${inputClass} text-sm`} /></div>}
      {(panel === 'timeline' || panel === 'case') && measurements.length >= 2 && <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4"><h3 className="text-lg font-bold">So sánh trước – sau</h3><label className="block space-y-1 text-sm text-slate-600">Bản ghi trước<select className={inputClass} value={beforeId} onChange={e => setBeforeId(e.target.value)}><option value="">Chọn bản ghi</option>{measurements.map(record => <option key={record.id} value={record.id}>{researchRecordLabel(record)}</option>)}</select></label><label className="block space-y-1 text-sm text-slate-600">Bản ghi sau<select className={inputClass} value={afterId} onChange={e => setAfterId(e.target.value)}><option value="">Chọn bản ghi</option>{measurements.map(record => <option key={record.id} value={record.id}>{researchRecordLabel(record)}</option>)}</select></label>{comparisonReady ? <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="border-b text-left text-slate-500"><th className="py-2">Chỉ số</th><th>Trước</th><th>Sau</th><th>Thay đổi</th></tr></thead><tbody>{([['pH', 'ph', 1], ['EC (dS/m)', 'ec', 2], ['Ẩm (%)', 'moisture', 0], ['Nhiệt (°C)', 'temperature', 1]] as const).map(([label, key, digits]) => <tr key={key} className="border-b border-slate-100"><td className="py-3 font-medium">{label}</td><td>{before[key].toFixed(digits)}</td><td>{after[key].toFixed(digits)}</td><td className="font-semibold">{after[key] - before[key] > 0 ? '+' : ''}{(after[key] - before[key]).toFixed(digits)}</td></tr>)}</tbody></table></div> : <p className="text-sm text-amber-800">Chọn hai lần đo khác nhau, bản ghi trước có thời gian sớm hơn.</p>}<p className="text-sm leading-relaxed text-slate-500">Chênh lệch quan sát giữa hai lần đo; chưa chứng minh tác dụng của một biện pháp. Nên đối chiếu cùng vị trí, độ sâu và điều kiện đo.</p></section>}
      {panel === 'case' && <CareEntryForm key={`case-${tree.id}`} mode="case" gardenId={garden.id} treeId={tree.id} latest={latest} beforeReadingId={comparisonReady ? beforeId : undefined} afterReadingId={comparisonReady ? afterId : undefined} onSaved={message => { setNotice(message); setPanel('timeline'); }} />}
      {panel === 'timeline' && <section><div className="mb-4 flex items-center justify-between"><h3 className="text-lg font-bold">Nhật ký của cây</h3><span className="text-sm text-slate-500">{events.length} hoạt động</span></div>{events.length ? <ol className="space-y-4">{events.map(event => <li key={event.id} className="relative border-l-2 border-emerald-100 pl-5"><span className="absolute -left-[6px] top-1.5 h-2.5 w-2 rounded-full bg-emerald-700" /><p className="text-xs font-medium text-slate-500">{date(event.at)}</p><h4 className="mt-1 font-bold text-slate-900">{event.title}</h4><p className="mt-2 whitespace-pre-line break-words text-sm leading-relaxed text-slate-600">{event.detail}</p>{event.photo && <img src={event.photo} alt={`Ảnh cây ngày ${date(event.at)}`} loading="lazy" className="mt-3 max-h-72 w-full rounded-xl object-contain bg-white" />}<div className="mt-2 flex items-center justify-between gap-2"><span className="text-xs text-slate-500">{event.status}</span>{event.note && <button type="button" aria-label="Xóa ghi chú này" onClick={() => { if (window.confirm('Xóa ghi chú này trên thiết bị?')) attempt(() => fieldJournal.removeNote(event.note!.id, garden.id, tree.id), 'Đã xóa ghi chú.'); }} className="flex min-h-11 min-w-11 items-center justify-center text-slate-400"><Trash2 size={16} /></button>}</div></li>)}</ol> : <p className="rounded-xl bg-white p-4 text-slate-500">Nhật ký sẽ ghi lại số đo, ảnh, ghi chú và công việc đã hoàn thành của cây này.</p>}</section>}
    </div>
  </details>}/>;
}
