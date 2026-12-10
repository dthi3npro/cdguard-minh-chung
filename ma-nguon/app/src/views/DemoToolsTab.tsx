import {GardenSoilProfile} from '../components/GardenSoilProfile';
import { MeasurementVideoGuideButton } from '../components/MeasurementVideoGuide';
import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { setDisplayMode, useDisplayMode, displayText } from '../services/displayMode';
const ResearchPanel = lazy(() => import('../components/ResearchPanel').then(m => ({ default: m.ResearchPanel })));
const GardenCLivePanel = lazy(() => import('../components/GardenCLivePanel').then(m=>({default:m.GardenCLivePanel})));
const AlgorithmLabPanel = lazy(() => import('../components/AlgorithmLabPanel'));
import QRCode from 'qrcode';
import { GardenBackupPanel } from '../components/GardenBackupPanel';
import { FertilizerCheckPanel } from '../components/FertilizerCheckPanel';
import { BookOpen, Camera, FileText, FlaskConical, Map, Printer, Search, ShieldCheck, WifiOff, Settings, CircleHelp } from 'lucide-react';
import { ENCYCLOPEDIA_V1, normalizeVietnamese } from '../data/encyclopedia-v1';
import { roomStorageService, TreeLocation } from '../services/roomStorageService';
import { Garden } from '../types';
import { refreshGardenAlerts, subscribeGardenAlerts } from '../services/gardenAlertService';
import { CRS_RULE_VERSION, evaluateReadingQuality } from '../utils/crsCalculator';
import type { TabType } from '../components/BottomNav';
import { pendingMeasurements } from '../services/measurementOutboxService';
import { getAnalysisMeasurements } from '../services/analysisMeasurements';
import { prepareReportMeasurements, reportCurrentCrs, type ReportMeasurement } from '../services/reportMeasurements';
import {MotionSettingsPanel} from '../components/MotionSettingsPanel';

type ToolTab = 'home' | 'map' | 'knowledge' | 'photo' | 'report' | 'settings' | 'fertilizer' | 'research' | 'algorithm-lab';
const LeafPhotoPanel = lazy(() => import('../components/LeafPhotoPanel').then(module => ({ default: module.LeafPhotoPanel })));

function hasCurrentTreeCrs(tree: TreeLocation): boolean {
  return Boolean(tree.lastMeasuredAt && Date.now() - tree.lastMeasuredAt <= 30 * 86400000
    && Number.isFinite(tree.lastCrs) && tree.lastCrsVersion === CRS_RULE_VERSION);
}

function treeHeatStyle(tree: TreeLocation): React.CSSProperties {
  if (suspectTree(tree)) return { backgroundColor: '#faf5ff', borderColor: '#a855f7' };
  if (!hasCurrentTreeCrs(tree)) return { backgroundColor: '#e2e8f0', borderColor: '#94a3b8' };
  const hue = 142 * (1 - Math.max(0, Math.min(100, tree.lastCrs!)) / 100);
  return { backgroundColor: `hsl(${hue} 68% 89%)`, borderColor: `hsl(${hue} 62% 48%)` };
}

function suspectTree(tree: TreeLocation): boolean {
  return evaluateReadingQuality({ ph: tree.lastPh ?? NaN, ec: tree.lastEc ?? NaN,
    moisture: tree.lastMoisture ?? NaN, qualityFlags: tree.lastQualityFlags }).isSuspectReading;
}

function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>'"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[char]!);
}

interface DemoToolsTabProps {
  garden: Garden;
  onOpenUsageGuide: () => void;
  onNavigate: (tab: TabType) => void;
  onOpenGardenC?:()=>void;
  onUpdateGarden?: (garden:Garden)=>void;
}

export const DemoToolsTab: React.FC<DemoToolsTabProps> = ({ garden, onOpenUsageGuide, onNavigate,onUpdateGarden,onOpenGardenC }) => {
  const [active, setActive] = useState<ToolTab>('home');
  const [alertLayer, setAlertLayer] = useState(false);
  const displayMode = useDisplayMode();
  const [largeText, setLargeText] = useState(() => localStorage.getItem('cdguard-text-size') === 'large');
  const loadTrees = () => {
    const records = roomStorageService.getMeasurements(garden.id).filter(record => !record.simulated && !/^demo[-_]/i.test(record.id) && !/mô phỏng/i.test(record.notes || ''));
    return roomStorageService.getTreeLocations(garden.id).map(tree => {
      const record = records.find(item => item.gardenId === garden.id && item.spotId === tree.id);
      return { ...tree, lastPh: record?.ph, lastEc: record?.ec, lastMoisture: record?.moisture, lastTemp: record?.temperature,
        lastQualityFlags: record ? evaluateReadingQuality(record).qualityFlags : undefined,
        lastMeasuredAt: record?.timestamp, lastCrs: record?.crs, lastCrsVersion: record?.crsVersion };
    });
  };
  const [trees, setTrees] = useState<TreeLocation[]>(loadTrees);
  const [alertLevels,setAlertLevels]=useState(new globalThis.Map<string,string>());
  useEffect(()=>{
    const reload=()=>{
      const levels=new globalThis.Map<string,string>();
      if(active==='map'&&alertLayer) try {
        for(const a of refreshGardenAlerts(garden).alerts) if(a.status==='mo'&&a.scope.treeId) {
          const prior=levels.get(a.scope.treeId);
          if(!prior||a.level==='canh_bao'||a.level==='chu_y'&&prior==='info')levels.set(a.scope.treeId,a.level);
        }
      }catch{levels.set('__error','Không đọc được cảnh báo trên máy.');}
      setAlertLevels(levels);
    };
    reload();return subscribeGardenAlerts(reload);
  },[garden,trees,active,alertLayer]);
  const [selectedTree, setSelectedTree] = useState<TreeLocation | null>(null);
  const [query, setQuery] = useState('');
  const [selectedEntryId, setSelectedEntryId] = useState(ENCYCLOPEDIA_V1[0].id);
  const [reportHtml, setReportHtml] = useState('');
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState('');
  const reportFrameRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    setTrees(loadTrees());
    setSelectedTree(null);
    return roomStorageService.subscribeTreeLocations(() => setTrees(loadTrees()));
  }, [garden.id]);


  const measurements = roomStorageService.getMeasurements(garden.id);
  const localReportCount = measurements.filter(record => record.gardenId === garden.id
    && !record.simulated && !/^demo[-_]/i.test(record.id) && !/mô phỏng/i.test(record.notes || '')).length;
  let pending: { gardenId: string }[] = [];
  try { pending = pendingMeasurements().filter(item => item.gardenId === garden.id); } catch { /* SyncNotice displays storage errors. */ }
  const mapTrees = useMemo(() => [...trees].sort((a, b) => (a.row ?? Infinity) - (b.row ?? Infinity)
    || (a.col ?? Infinity) - (b.col ?? Infinity) || a.spotNumber - b.spotNumber), [trees]);
  const hasCompleteTreeLayout = mapTrees.length > 0 && mapTrees.every(tree => Number.isInteger(tree.row) && Number.isInteger(tree.col));
  const mapColumns = hasCompleteTreeLayout ? Math.max(...mapTrees.map(tree => tree.col!)) : 3;
  const filteredEntries = useMemo(() => {
    const normalized = normalizeVietnamese(query.trim());
    if (!normalized) return ENCYCLOPEDIA_V1;
    return ENCYCLOPEDIA_V1.filter(item => normalizeVietnamese(`${item.name} ${item.group} ${item.symptoms} ${item.keywords.join(' ')}`).includes(normalized));
  }, [query]);
  const selectedEntry = filteredEntries.find(item => item.id === selectedEntryId) || filteredEntries[0];

  useEffect(() => {
    if (filteredEntries.length > 0 && !filteredEntries.some(item => item.id === selectedEntryId)) {
      setSelectedEntryId(filteredEntries[0].id);
    }
  }, [filteredEntries, selectedEntryId]);

  const exportReport = async () => {
    if (reportLoading) return;
    setReportLoading(true);
    setReportError('');
    try {
    const reportDate = new Date();
    const snapshot = await getAnalysisMeasurements(garden);
    const periodRecords = prepareReportMeasurements(snapshot, reportDate.getTime());
    const knownTreeIds = new Set(trees.map(tree => tree.id));
    const missingTreeIds = [...new Set(periodRecords.map(record => record.spotId))].filter(id => !knownTreeIds.has(id));
    const reportTreeList: TreeLocation[] = [...trees, ...missingTreeIds.map((id, index) => ({
      id, gardenId: garden.id, spotNumber: trees.length + index + 1, name: `Mã cây ${id}`,
      variety: '', treeAge: 0, height: 0, canopyWidth: 0,
    }))];
    const firebaseCount = periodRecords.filter(record => record.origin === 'Firebase').length;
    const localCount = periodRecords.filter(record => record.origin === 'Thiết bị này').length;
    const unknownCount = periodRecords.filter(record => record.simulated === undefined).length;
    const sourceSummary = `Nguồn trong báo cáo: ${firebaseCount} mẫu Firebase, ${localCount} mẫu chỉ có trên thiết bị${unknownCount ? `, ${unknownCount} mẫu chưa rõ nguồn đo/mô phỏng` : ''}. `
      + (snapshot.cloudStatus === 'connected' ? 'Đã đọc hai nhánh số đo Firebase.'
        : snapshot.cloudStatus === 'partial' ? 'Chỉ đọc được một nhánh Firebase; báo cáo có thể thiếu mẫu.'
          : 'Chưa đọc được Firebase; báo cáo dựa trên số đo đã lưu trên thiết bị này.')
      + (pending.length ? ` Còn ${pending.length} bản ghi chờ đồng bộ.` : '')
      + (missingTreeIds.length ? ` ${missingTreeIds.length} mã cây có số đo nhưng chưa có hồ sơ trên thiết bị này; báo cáo hiển thị mã cây.` : '');
    const periodStart = periodRecords.length ? Math.min(...periodRecords.map(record => record.timestamp)) : undefined;
    const periodEnd = periodRecords.length ? Math.max(...periodRecords.map(record => record.timestamp)) : undefined;
    const measurementDays = new Set(periodRecords.map(record => new Date(record.timestamp).toLocaleDateString('vi-VN'))).size;
    const describeRound = (samples: ReportMeasurement[]) => {
      const mean = (key: 'ph' | 'ec' | 'moisture' | 'temperature') => samples.reduce((sum, sample) => sum + sample[key], 0) / samples.length;
      const ph = mean('ph'), ec = mean('ec'), moisture = mean('moisture'), temperature = mean('temperature');
      return { ph, ec, moisture, temperature, crs: null,
        start: samples[0].timestamp, end: samples[samples.length - 1].timestamp, count: samples.length,
        origins: [...new Set(samples.map(sample => sample.origin))] };
    };
    const reportTrees = reportTreeList.map(tree => {
      const history = periodRecords.filter(record => record.spotId === tree.id).sort((a, b) => a.timestamp - b.timestamp);
      const rounds: ReportMeasurement[][] = [];
      history.forEach(record => {
        const round = rounds[rounds.length - 1];
        const anchor = round?.[0];
        const sameSession = anchor && new Date(anchor.timestamp).toDateString() === new Date(record.timestamp).toDateString()
          && record.timestamp - anchor.timestamp <= 60 * 60 * 1000;
        if (sameSession) round.push(record); else rounds.push([record]);
      });
      const firstRound = rounds[0]?.length ? describeRound(rounds[0]) : undefined;
      const latestRound = rounds.at(-1)?.length ? describeRound(rounds.at(-1)!) : undefined;
      const lastRecord = history.at(-1);
      const source = lastRecord && snapshot.observations.find(row => row.id === lastRecord.id && row.treeId === tree.id && row.timestamp === lastRecord.timestamp);
      const currentCrs = reportCurrentCrs(garden, source);
      return { ...tree, currentCrs, lastPh: latestRound?.ph, lastEc: latestRound?.ec, lastMoisture: latestRound?.moisture,
        lastTemp: latestRound?.temperature, lastCrs: latestRound?.crs,
        lastCrsVersion: latestRound ? 'ph-pending-1' : undefined,
        firstRound, latestRound, roundCount: rounds.length, sampleCount: history.length,
        lastMeasuredAt: latestRound?.end };
    });
    const measuredTrees = reportTrees.filter(tree => tree.lastMeasuredAt !== undefined);
    const avg = (key: 'lastPh' | 'lastEc' | 'lastMoisture' | 'lastTemp') => {
      const values = measuredTrees.map(tree => tree[key]).filter((value): value is number => Number.isFinite(value));
      return values.length ? (values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(2) : '—';
    };
    const staleDays = 7;
    const ageDays = (timestamp: number) => Math.max(0, Math.floor((reportDate.getTime() - timestamp) / 86400000));
    const formatDateTime = (timestamp?: number) => timestamp === undefined ? 'Chưa có số đo'
      : new Date(timestamp).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
    const oldestAge = measuredTrees.reduce((max, tree) => Math.max(max, tree.lastMeasuredAt === undefined ? 0 : ageDays(tree.lastMeasuredAt)), 0);
    const reportRange = periodStart === undefined || periodEnd === undefined ? 'Chưa có mẫu đo'
      : `${new Date(periodStart).toLocaleDateString('vi-VN')} – ${new Date(periodEnd).toLocaleDateString('vi-VN')}`;
    const gardenSummary = !measuredTrees.length ? `${sourceSummary} Vườn chưa có số đo hiện trường để lập nhận xét.`
      : `${sourceSummary} Kỳ dữ liệu ${reportRange}: ${periodRecords.length} mẫu thuộc ${measurementDays} ngày đo, có dữ liệu cho ${measuredTrees.length}/${reportTreeList.length} cây. Trung bình cụm đo gần nhất từng cây: pH ${avg('lastPh')}, EC ${avg('lastEc')} dS/m, ẩm ${avg('lastMoisture')}%. CRS tính hiện tại tính riêng từ bản đo gần nhất từng cây đủ nguồn, không tính từ trung bình cụm hoặc trung bình vườn. Điểm đã lưu giữ nguyên.${oldestAge > staleDays ? ' Có mẫu đã quá 7 ngày, nên đo lại trước khi quyết định xử lý.' : ''}`;
    const shareUrl = `${window.location.origin}${window.location.pathname}?demoGarden=${encodeURIComponent(garden.id)}`;
    const qr = await QRCode.toDataURL(shareUrl, { width: 180, margin: 1, color: { dark: '#124a34', light: '#ffffff' } });
    const rows = reportTrees.map(tree => {
      const first = tree.firstRound, latest = tree.latestRound;
      if (!first || !latest) return `<tr><td><b>${escapeHtml(tree.name)}</b><br>${escapeHtml(tree.variety || garden.crop)}</td><td colspan="6">Chưa có số đo được lưu trong kỳ báo cáo</td><td>Chưa thể nhận xét</td></tr>`;
      const age = ageDays(latest.end);
      const action = age > staleDays
        ? `Đợt gần nhất đã ${age} ngày: đo lại ở các vị trí tương tự. Xem kết quả tính hiện tại của bản đo riêng bên cạnh.`
        : 'Theo dõi thay đổi số đo; Cd dự đoán theo mô hình không thay xét nghiệm.';
      const movement = (start: number, end: number, digits: number) => `${start.toFixed(digits)} → ${end.toFixed(digits)} <small>(Δ ${end - start >= 0 ? '+' : ''}${(end - start).toFixed(digits)})</small>`;
      const period = first.start === latest.end ? formatDateTime(first.start)
        : `${new Date(first.start).toLocaleDateString('vi-VN')} – ${new Date(latest.end).toLocaleDateString('vi-VN')}`;
      return `<tr><td><b>${escapeHtml(tree.name)}</b><br>${escapeHtml(tree.variety || garden.crop)}</td><td>${escapeHtml(period)}<br>${tree.sampleCount} mẫu · ${tree.roundCount} cụm đo</td><td>${movement(first.ph, latest.ph, 2)}</td><td>${movement(first.ec, latest.ec, 3)}</td><td>${movement(first.moisture, latest.moisture, 1)}%</td><td>${escapeHtml(tree.currentCrs.current)}<br>${escapeHtml(tree.currentCrs.saved)}<br><small>Bản đo riêng: pH ${tree.currentCrs.ph ?? '—'} · ${formatDateTime(tree.currentCrs.timestamp)}</small><br><small>TB cụm: pH ${latest.ph.toFixed(2)} · EC ${latest.ec.toFixed(3)} · ẩm ${latest.moisture.toFixed(1)}% · nhiệt ${latest.temperature.toFixed(1)}°C</small></td><td>${latest.count} mẫu<br><small>${escapeHtml(latest.origins.join('; '))}</small></td><td>${escapeHtml(action)}</td></tr>`;
    }).join('');
    setReportHtml(displayText(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Báo cáo ${escapeHtml(garden.name)}</title><style>body{font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;color:#173c2d;max-width:1100px;margin:28px auto;padding:0 20px;line-height:1.45}h1{color:#12623f;margin-bottom:6px}h2{margin:22px 0 8px}.muted{color:#53665a}.grid{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin:16px 0}.card{border:1px solid #b7d8c5;border-radius:10px;padding:10px}.summary{background:#edf7f0;border-left:4px solid #278356;padding:14px;border-radius:8px}.note{background:#fff7df;border:1px solid #e6b94c;padding:12px;border-radius:10px;margin:16px 0}table{border-collapse:collapse;width:100%;margin-top:10px;font-size:12px}th,td{border:1px solid #ccd8d0;padding:7px;text-align:left;vertical-align:top}th{background:#eff5ef}.qr{display:flex;align-items:center;gap:16px;margin-top:24px}@media(max-width:700px){.grid{grid-template-columns:repeat(2,1fr)}.table-wrap{overflow-x:auto}table{min-width:1050px}}@media print{@page{size:A4 landscape;margin:12mm}body{max-width:none;margin:0;padding:0;font-size:9pt}.table-wrap{overflow:visible}table{font-size:8pt}thead{display:table-header-group}tr{break-inside:avoid}.qr{break-inside:avoid}}</style></head><body><h1>CDGuard – Báo cáo theo dõi đất vườn</h1><p><b>Vườn:</b> ${escapeHtml(garden.name)} · <b>Cây trồng:</b> ${escapeHtml(garden.crop || 'Chưa khai báo')}</p><p class="muted"><b>Ngày xuất báo cáo:</b> ${formatDateTime(reportDate.getTime())}<br><b>Kỳ dữ liệu đo:</b> ${escapeHtml(reportRange)} · <b>Ngày đo gần nhất:</b> ${formatDateTime(periodEnd)}</p><div class="grid"><div class="card">Cây có số đo<br><b>${measuredTrees.length}/${reportTreeList.length}</b></div><div class="card">Tổng số mẫu<br><b>${periodRecords.length} mẫu / ${measurementDays} ngày đo</b></div><div class="card">pH TB cụm gần nhất<br><b>${avg('lastPh')}</b></div><div class="card">EC TB · ẩm TB<br><b>${avg('lastEc')} dS/m · ${avg('lastMoisture')}%</b></div><div class="card">CRS tính hiện tại<br><b>Xem từng cây</b></div></div><h2>Nhận xét chung về vườn</h2><p class="summary">${escapeHtml(gardenSummary)}</p><p><b>Các phép đo đã ghi nhận:</b> pH, EC, độ ẩm và nhiệt độ đất. Kết quả từng cây trong bảng so sánh trung bình cụm đo đầu và cụm đo gần nhất (các mẫu cùng ngày, trong 60 phút); dấu Δ là mức thay đổi giữa hai đợt.</p><div class="note"><b>Đọc đúng kết quả:</b> CRS tính khi xem từ bản đo gần nhất từng cây đủ nguồn, chỉ dùng pH thực đo; vôi và sa cấu lưu bổ sung, không tham gia công thức. Điểm đã lưu hiển thị riêng, không ghi ngược; không tính CRS từ số đo trung bình cụm hoặc vườn. EC, độ ẩm, nhiệt độ và N/P/K chỉ dùng theo dõi. Báo cáo này không đo Cadmium; muốn xác nhận cần gửi mẫu đất/nông sản đến phòng thử nghiệm phù hợp.</div><h2>Chi tiết theo cây · thời gian đo và thay đổi</h2><div class="table-wrap"><table><thead><tr><th>Cây / giống</th><th>Từ ngày – đến ngày<br>số mẫu / số cụm đo</th><th>pH<br>đầu → gần nhất</th><th>EC (dS/m)<br>đầu → gần nhất</th><th>Độ ẩm (%)<br>đầu → gần nhất</th><th>CRS bản đo gần nhất<br>tính hiện tại / đã lưu</th><th>Số mẫu cụm gần nhất / nguồn</th><th>Nhận xét / việc nên làm</th></tr></thead><tbody>${rows}</tbody></table></div><div class="qr"><img src="${qr}" width="120" height="120"><p>Mã QR mở CDGuard.<br><small>Ngày xuất báo cáo được tách riêng với khoảng thời gian lấy số liệu.</small></p></div></body></html>`, displayMode));
    } catch {
      setReportError('Chưa lập được báo cáo. Hãy kiểm tra dữ liệu và thử lại.');
    } finally {
      setReportLoading(false);
    }
  };

  const tabs: { id: ToolTab; label: string; icon: React.ElementType }[] = [
    { id: 'map', label: 'Bản đồ cây', icon: Map },
    { id: 'knowledge', label: 'Tra cứu', icon: BookOpen },
    { id: 'photo', label: 'Chụp ảnh', icon: Camera },
    { id: 'report', label: 'Báo cáo', icon: FileText },
    { id: 'fertilizer', label: 'Kiểm tra phân bón', icon: ShieldCheck },
    { id: 'settings', label: 'Cài đặt', icon: Settings },
    ...(displayMode === 'research' ? [
      { id: 'research' as const, label: 'Nghiên cứu H1–H4', icon: FileText },
      { id: 'algorithm-lab' as const, label: 'Phòng thí nghiệm thuật toán', icon: FlaskConical },
    ] : []),
  ];

  return <div className={`cdg-utilities space-y-3 p-3 pb-4 ${active==='home'?'is-home':''}`}>
    <h2 className="text-2xl font-extrabold text-emerald-950">Tiện ích</h2>
    {active === 'home' ? <div className="cdg-more-list">
      <button type="button" onClick={()=>onNavigate('trends')}><FileText size={20}/>Xu hướng & lịch sử</button>
      <button type="button" onClick={()=>onNavigate('alerts')}><ShieldCheck size={20}/>Cảnh báo</button>
      <button type="button" onClick={()=>onNavigate('device' as TabType)}><WifiOff size={20}/>Thiết bị</button>
      <button type="button" onClick={()=>setActive('research')}><FlaskConical size={20}/>Nghiên cứu</button>
      <button type="button" onClick={onOpenUsageGuide}><CircleHelp size={20}/>Hướng dẫn sử dụng</button>
      <button type="button" onClick={()=>setActive('photo')}><Camera size={20}/>Nhận diện lá</button>
      <details className="cdg-disclosure"><summary>Công cụ khác</summary><MeasurementVideoGuideButton label="Video cách đo" className="cdg-secondary-button"/>{tabs.filter(tab=>tab.id!=='photo'&&tab.id!=='research').map(tab=><button type="button" key={tab.id} onClick={()=>setActive(tab.id)}><tab.icon size={20}/>{tab.label}</button>)}{onOpenGardenC&&<button type="button" onClick={onOpenGardenC}><FlaskConical size={20}/>Vườn C minh họa</button>}</details>
    </div> : <button className="cdg-secondary-button" onClick={()=>setActive('home')}>← Tiện ích</button>}
    {active !== 'home' && <nav className="flex gap-2 overflow-x-auto pb-2">
      {tabs.map(tab => <button key={tab.id} data-guide={`tool-${tab.id}`} onClick={() => setActive(tab.id)} className={`min-h-12 shrink-0 rounded-xl px-3 py-2 text-sm font-semibold ${active === tab.id ? 'bg-emerald-700 text-white' : 'bg-white text-slate-700'}`}>
        <tab.icon className="mx-auto mb-1 h-4 w-4" />{tab.label}
      </button>)}
    </nav>}

    {active === 'settings' && <fieldset className="space-y-3 rounded-xl border border-emerald-700 p-3"><legend className="px-1 text-lg font-bold">Chế độ hiển thị</legend><div className="grid grid-cols-2 gap-2">{([['farmer', 'Nông dân ĐBSCL'], ['research', 'Nghiên cứu']] as const).map(([mode, name]) => <button type="button" key={mode} aria-pressed={displayMode === mode} className={`min-h-14 rounded-xl border border-emerald-700 p-3 font-semibold ${displayMode === mode ? 'bg-emerald-900 text-white' : 'bg-white text-emerald-950'}`} onClick={() => setDisplayMode(mode)}>{name}</button>)}</div><p className="text-sm text-slate-800">{displayMode === 'farmer' ? 'Chữ rõ, thao tác gọn.' : 'Đầy đủ dữ liệu và công cụ H1–H4.'}</p>{displayMode === 'research' && <button type="button" onClick={() => setActive('research')} className="min-h-12 w-full rounded-xl bg-emerald-900 p-3 font-semibold text-white">Mở hiệu chuẩn và ghép nhãn H1–H4</button>}</fieldset>}
    {(active === 'settings' || active === 'report') && <GardenBackupPanel key={garden.id} garden={garden} />}
    {active === 'fertilizer' && <FertilizerCheckPanel key={garden.id} garden={garden} />}
    {active === 'research' && <Suspense fallback={<p role="status">Đang mở hồ sơ nghiên cứu…</p>}><ResearchPanel key={garden.id} garden={garden} /></Suspense>}
    {active === 'algorithm-lab' && displayMode === 'research' && <Suspense fallback={<p role="status">Đang mở mô phỏng…</p>}><AlgorithmLabPanel key={garden.id} garden={garden} />{garden.id==='demo-vuon-c'&&<details className="cdg-disclosure"><summary>Chạy lại kịch bản minh họa 7 ngày</summary><GardenCLivePanel/></details>}</Suspense>}
    {active === 'settings' && <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">

      {onUpdateGarden&&<GardenSoilProfile garden={garden} onSaved={onUpdateGarden}/>}
      <MotionSettingsPanel/>
      <div className="flex items-center justify-between gap-3 rounded-xl bg-[#f1f5e8] p-3"><div><b>Cỡ chữ lớn</b><p className="mt-1 text-sm text-slate-600">Dễ đọc hơn khi đi vườn.</p></div><button type="button" role="switch" aria-checked={largeText} aria-label="Bật cỡ chữ lớn" className="min-h-12 min-w-16 rounded-xl border border-emerald-300 bg-white font-semibold text-emerald-800" onClick={() => { const next = !largeText; setLargeText(next); document.documentElement.dataset.textSize = next ? 'large' : 'normal'; localStorage.setItem('cdguard-text-size', next ? 'large' : 'normal'); }}>{largeText ? 'Bật' : 'Tắt'}</button></div>
      <div className="rounded-xl border border-slate-200 p-3"><b>Dùng khi mất mạng</b><p className="mt-1 text-sm text-slate-600">Vườn, số đo đã lưu và nhật ký trên thiết bị vẫn xem được. Số đo chờ lưu lên hệ thống: {pending.length}. Ảnh lá cần tải bộ nhận dạng trước lần sử dụng đầu tiên.</p></div>
    </section>}

    {active === 'map' && <section className="space-y-3 rounded-2xl border bg-white p-4 shadow-sm">
      <div><h3 className="font-black text-slate-900">Bản đồ CRS (Dự đoán độ linh động Cadimi) · điểm cũ theo cây</h3><p className="text-xs text-slate-500">{garden.name} · Chạm để xem số đo và điểm CRS cũ còn lưu; Phân tích nghiên cứu mới xem riêng trong Quản lý CRS.</p></div>
      <div className="space-y-1"><div className="h-3 rounded-full" style={{ background: 'linear-gradient(90deg, hsl(142 68% 89%), hsl(85 68% 89%), hsl(48 68% 89%), hsl(24 68% 89%), hsl(0 68% 89%))' }} /><div className="flex justify-between text-[10px] text-slate-600"><span>0 · thấp</span><span>CRS cũ {displayMode === 'research' ? CRS_RULE_VERSION : ''}</span><span>cao · 100</span></div></div>
      <p className="text-[10px] text-slate-500">Tím: số đo cần kiểm tra lại đầu đo. Xám: chưa có điểm cũ trong 30 ngày hoặc CRS mới chưa có số liệu. Các điểm trên bản đồ là điểm lịch sử. Xem phiên bản tính đi kèm khi đối chiếu.</p>
      <div className="overflow-x-auto"><div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${mapColumns}, minmax(5.2rem, 1fr))`, minWidth: hasCompleteTreeLayout && mapColumns > 3 ? `${mapColumns * 5.5}rem` : undefined }}>
        <label className="col-span-full flex min-h-12 items-center gap-3"><input type="checkbox" checked={alertLayer} onChange={e=>setAlertLayer(e.target.checked)}/>Lớp cảnh báo chăm sóc</label>
        {alertLayer && <p className="col-span-full text-sm">Đỏ: cảnh báo · Hổ phách: chú ý · Xám: chưa có cảnh báo, chưa kết luận an toàn.{alertLevels.get('__error')}</p>}
        {mapTrees.map(tree => <button key={tree.id} onClick={() => setSelectedTree(tree)} style={{ ...(alertLayer && !suspectTree(tree) ? {backgroundColor: alertLevels.get(tree.id) === 'canh_bao' ? '#fef2f2' : alertLevels.get(tree.id) === 'chu_y' ? '#fffbeb' : '#f1f5f9', borderColor: alertLevels.get(tree.id) === 'canh_bao' ? '#ef4444' : alertLevels.get(tree.id) === 'chu_y' ? '#d97706' : '#94a3b8'} : treeHeatStyle(tree)), ...(hasCompleteTreeLayout ? { gridRowStart: tree.row, gridColumnStart: tree.col } : {}) }} className="rounded-xl border-2 p-2 text-left text-slate-900">
          <b className="block truncate text-xs">{tree.name}</b><span className="text-[11px]">{suspectTree(tree) ? '⚠ Kiểm tra đầu đo' : alertLayer ? ({canh_bao:'Cảnh báo',chu_y:'Chú ý',info:'Thông tin'}[alertLevels.get(tree.id)||''] || 'Chưa có cảnh báo') : `CRS ${hasCurrentTreeCrs(tree) ? Math.round(tree.lastCrs!) : '—'}`}</span>
          {hasCompleteTreeLayout && <span className="block text-[9px] text-slate-600">Liếp {tree.row} · vị trí {tree.col}</span>}
        </button>)}
      </div></div>
      {hasCompleteTreeLayout && <p className="text-[10px] text-slate-500">Sơ đồ theo hàng/cột đã lưu của vườn.</p>}
      {!hasCompleteTreeLayout && mapTrees.length > 0 && <p className="text-[10px] text-slate-500">Một số cây chưa có hàng/cột; đang xếp theo danh sách, chưa thể hiện đúng vị trí thực địa.</p>}
      {trees.length === 0 && <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">Vườn chưa có cây. Hãy thêm cây trong mục Quản lý vườn.</p>}
      {selectedTree && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs"><b>{selectedTree.name}</b>{suspectTree(selectedTree) && <p className="mt-2 font-semibold text-purple-900">⚠ Cần kiểm tra lại số đo và đầu kim; CRS thấp không xác nhận số đo hợp lệ.</p>}<div className="mt-2 grid grid-cols-4 gap-1 text-center"><span>pH<br/><b>{selectedTree.lastPh ?? '—'}</b></span><span>EC<br/><b>{selectedTree.lastEc ?? '—'}</b></span><span>Ẩm<br/><b>{selectedTree.lastMoisture ?? '—'}%</b></span><span>CRS<br/><b>{selectedTree.lastCrs ?? '—'}</b><small className="block">{selectedTree.lastCrsVersion || 'chưa rõ'}</small></span></div></div>}
    </section>}

    {active === 'knowledge' && <section className="space-y-3 rounded-2xl border bg-white p-4 shadow-sm">
      <h3 className="font-black text-slate-900">Bách khoa sầu riêng ngoại tuyến</h3>
      <label className="flex items-center gap-2 rounded-xl border px-3 py-2"><Search className="h-4 w-4"/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Tìm không dấu: thoi re, xi mu…" className="w-full outline-none text-sm"/></label>
      <div className="grid max-h-48 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">{filteredEntries.map(entry => <button key={entry.id} onClick={() => setSelectedEntryId(entry.id)} className={`rounded-xl border p-2 text-left text-xs ${selectedEntryId === entry.id ? 'border-emerald-600 bg-emerald-50' : 'border-slate-200'}`}><b>{entry.name}</b><span className="block text-[10px] text-slate-500">{entry.group}</span></button>)}</div>
      {filteredEntries.length === 0 && <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">Không tìm thấy mục phù hợp. Thử từ khóa ngắn hơn.</p>}
      {selectedEntry && <article className="space-y-2 rounded-xl bg-slate-50 p-3 text-xs"><h4 className="font-black text-emerald-900">{selectedEntry.name}</h4><p><b>Dấu hiệu:</b> {selectedEntry.symptoms}</p><p><b>Điều kiện thuận lợi:</b> {selectedEntry.favorableConditions}</p><div><b>Việc nên làm:</b><ul className="ml-4 mt-1 list-disc">{selectedEntry.generalActions.map(action => <li key={action}>{action}</li>)}</ul></div><a href={selectedEntry.sourceUrl} target="_blank" rel="noreferrer" className="font-bold text-emerald-700 underline">Nguồn: {selectedEntry.sourceName}</a></article>}
    </section>}

    {active === 'photo' && <LeafPhotoPanel gardenId={garden.id} gardenCrop={garden.crop}/>}

    {active === 'report' && <section className="space-y-3 rounded-2xl border bg-white p-4 shadow-sm">
      <h3 className="font-black text-slate-900">Báo cáo vườn</h3>
      <div className="grid grid-cols-2 gap-2 text-xs"><div className="rounded-xl bg-emerald-50 p-3"><ShieldCheck className="mb-1 h-5 w-5 text-emerald-700"/><b>{localReportCount} số đo</b><span className="block text-slate-600">không mô phỏng trên thiết bị</span></div><div className="rounded-xl bg-amber-50 p-3"><WifiOff className="mb-1 h-5 w-5 text-amber-700"/><b>{pending.length} chưa đồng bộ</b><span className="block text-slate-600">giữ lại khi mất mạng</span></div></div>
      <details className="cdg-disclosure text-sm text-slate-600"><summary>Báo cáo lấy dữ liệu ở đâu?</summary><p>Ghép bản lưu trên máy với số đo của vườn trên hệ thống. Báo cáo ghi rõ nguồn, thời gian đo và phần chưa đọc được.</p></details>
      <button disabled={reportLoading} onClick={() => void exportReport()} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 py-3 font-black text-white disabled:opacity-60"><Printer className="h-4 w-4"/>{reportLoading ? 'Đang lấy số đo và lập báo cáo…' : 'Tạo báo cáo PDF'}</button>
      {reportError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{reportError}</p>}
      <p className="text-[11px] text-slate-500">Trong màn báo cáo, chọn “In / Lưu thành PDF”. QR hiện tại mở bản demo; link chia sẻ riêng 30 ngày cần máy chủ ở phiên bản sau.</p>
    </section>}

    {reportHtml && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-3">
      <section className="flex h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b p-3"><b>Báo cáo CDGuard</b><button onClick={() => setReportHtml('')} className="rounded-lg bg-slate-100 px-3 py-1 text-sm font-bold">Đóng</button></div>
        <iframe ref={reportFrameRef} title="Báo cáo CDGuard" srcDoc={reportHtml} className="min-h-0 flex-1 bg-white" />
        <div className="grid grid-cols-2 gap-2 border-t p-3"><button onClick={() => setReportHtml('')} className="rounded-xl bg-slate-100 py-2 font-bold">Quay lại</button><button onClick={() => reportFrameRef.current?.contentWindow?.print()} className="rounded-xl bg-emerald-700 py-2 font-black text-white">In / Lưu PDF</button></div>
      </section>
    </div>}
  </div>;
};


