import type {DetailedMeasurement} from '../services/roomStorageService';
import {GardenFieldSourcePanel} from '../components/GardenFieldSourcePanel';
import {TUAN_TUONG_GARDEN_ID} from '../services/gardenFieldData';
import { ALERT_CONFIG } from '../alerts/config';
import { MetricSummaryCard } from '../components/MetricSummaryCard';
import { ReadingQualityDetails, type PhQualityItem } from '../components/ReadingQualityDetails';
import { MetricReadingDetails } from '../components/MetricReadingDetails';
import { METRIC_VISUALS, metricReference, metricScale, phReference, type VisualMetric } from '../config/metricVisuals';
import { monitoringDay, inMonitoringWindow, monitoringCSV, monitoringTreeId, inMonitoringScope } from '../services/monitoringExport';
import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { Garden } from '../types';
import { NutrientEstimatesPanel } from '../components/NutrientEstimatesPanel';
import { FertilizerJournalPanel } from '../components/FertilizerJournalPanel';
import { fertilizerJournal } from '../services/fertilizerJournal';
import type { FertilizerLogItem } from '../services/roomStorageService';
import { buildMonitoringSeries, fertilizerMarkers, monitoringAdvice, summarizeMonitoringCRS, summarizeMonitoringNutrient } from '../services/gardenMonitoring';
import { GARDEN_C_ID } from '../data/gardenCSimulation';
import { PhIndexPanel, type PhIndexReading } from '../components/PhIndexPanel';
import { useMotionSettings } from '../services/motionSettings';
import { useDisplayMode, describePh, describeEc, displayText } from '../services/displayMode';
import { ResearchMeasurementDetails } from '../components/ResearchPanel';
import { SpeakSummaryButton } from '../components/SpeakSummaryButton';
import { isRecordedFieldMeasurement, type SoilRuleAnalysis } from '../services/soilRuleAnalysis';
import { analyzeReportMeasurements } from '../services/reportMeasurements';
import { ANALYSIS_STAGES, createAnalysisReport } from '../services/analysisReportService';
import {
  SpotMeasurement
} from '../services/demoDataService';
import { localStorageService } from '../services/localStorageService';
import { roomStorageService } from '../services/roomStorageService';
import { IS_DEMO_MODE } from '../services/demoMode';
import { CRS_RULE_VERSION, getCRSInfo, evaluateReadingQuality, SITE_CONTEXT_LABELS } from '../utils/crsCalculator';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine
} from 'recharts';
import {
  TrendingUp,
  Download,
  FileSpreadsheet,
  Copy,
  Check,
  Share2,
  Table,
  Trash2,
  List,
  Filter,
  Activity,
  PlusCircle,
  X,
  Sparkles,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';

interface TrendsTabProps {
  onOpenAlerts?: () => void;
  onReceiveSensorReading?: (treeId?: string) => void;
  garden: Garden;
  gardenHistoryReadings?: DetailedMeasurement[];
  gardens?: Garden[];
  onSelectGarden?: (gardenId: string) => void;
  onDeleteMeasurement?: (id: string) => void;
}

type MetricKey = 'crs' | 'ph' | 'ec' | 'moisture' | 'temp' | 'n' | 'p' | 'k';

interface MetricConfig {
  id: MetricKey;
  label: string;
  shortLabel: string;
  name: string;
  unit: string;
  color: string;
  domain: [number | 'auto', number | 'auto'];
  safeMin: number | null;
  safeMax: number | null;
  safeText: string;
  icon: string;
}

const METRICS_CONFIG: MetricConfig[] = [
  {
    id: 'ph',
    label: 'Độ chua (pH)',
    shortLabel: 'pH Đất',
    name: 'Độ Chua pH Đất',
    unit: 'pH',
    color: METRIC_VISUALS.ph.color,
    domain: [3, 9],
    safeMin: null,
    safeMax: null,
    safeText: 'Khoảng tham khảo đọc từ cấu hình có nguồn',
    icon: '🧪'
  },
  {
    id: 'ec',
    label: 'Độ dẫn điện (EC)',
    shortLabel: 'EC',
    name: 'Độ dẫn điện EC',
    unit: 'dS/m',
    color: METRIC_VISUALS.ec.color,
    domain: ['auto', 'auto'],
    safeMin: null,
    safeMax: null,
    safeText: 'Chưa phân mức độ mặn từ EC đất',
    icon: '🧂'
  },
  {
    id: 'crs',
    label: 'CRS cũ trong lịch sử',
    shortLabel: 'CRS cũ',
    name: 'CRS Cũ Trong Lịch Sử',
    unit: '/100',
    color: '#E53E3E',
    domain: [0, 100],
    safeMin: 0,
    safeMax: 19,
    safeText: 'CRS thấp: < 20 điểm',
    icon: '🛡️'
  },
  {
    id: 'moisture',
    label: 'Độ ẩm (%)',
    shortLabel: 'Độ Ẩm',
    name: 'Độ Ẩm Đất',
    unit: '%',
    color: METRIC_VISUALS.moisture.color,
    domain: [0, 100],
    safeMin: null,
    safeMax: null,
    safeText: 'Chỉ theo dõi',
    icon: '💧'
  },
  {
    id: 'temp',
    label: 'Nhiệt độ (°C)',
    shortLabel: 'Nhiệt Độ',
    name: 'Nhiệt Độ Đất',
    unit: '°C',
    color: METRIC_VISUALS.temp.color,
    domain: ['auto', 'auto'],
    safeMin: null,
    safeMax: null,
    safeText: 'Nhiệt độ đất, chưa gán ngưỡng sinh thái của không khí',
    icon: '🌡️'
  },
  ...(['n', 'p', 'k'] as const).map((key, index): MetricConfig => ({
    id: key, label: ['Đạm (N)', 'Lân (P)', 'Kali (K)'][index], shortLabel: key.toUpperCase(),
    name: ['Đạm N', 'Lân P', 'Kali K'][index], unit: '', color: METRIC_VISUALS[key].color,
    domain: [0, 'auto'], safeMin: null, safeMax: null, safeText: 'Chưa có ngưỡng có nguồn', icon: key.toUpperCase(),
  }))
];

export const TrendsTab: React.FC<TrendsTabProps> = ({
  onOpenAlerts,
  onReceiveSensorReading,
  garden,
  gardens = [],
  gardenHistoryReadings = [],
  onSelectGarden,
  onDeleteMeasurement
}) => {
  const motion = useMotionSettings();
  const uiMode = useDisplayMode();
  const [visibleRecords, setVisibleRecords] = useState(30);
  const [activeMetric, setActiveMetric] = useState<MetricKey>('ph');
  const [showQualityDetails, setShowQualityDetails] = useState(false);
  const [detailMetric, setDetailMetric] = useState<VisualMetric | null>(null);
  const closeQualityDetails = useCallback(() => setShowQualityDetails(false), []);
  const [displayMode, setDisplayMode] = useState<'cards' | 'table'>('cards');
  const [historyVersion, setHistoryVersion] = useState(0);
  const [fertilizerLogs, setFertilizerLogs] = useState<FertilizerLogItem[]>([]);
  const [fertilizerError, setFertilizerError] = useState('');
  useEffect(() => {
    const refresh = () => { try { setFertilizerLogs(fertilizerJournal.list(garden.id)); setFertilizerError(''); } catch (e) { setFertilizerError((e as Error).message); } };
    refresh(); return fertilizerJournal.subscribe(refresh);
  }, [garden.id]);

  // Date, Range, Location and Session Filters
  const [selectedDateFilter, setSelectedDateFilter] = useState<string>('all');
  const [selectedSessionFilter, setSelectedSessionFilter] = useState<'all' | 'Sáng' | 'Trưa' | 'Chiều'>('all');
  const [selectedSpotLocation, setSelectedSpotLocation] = useState<string>('all');
  const [selectedTreeId, setSelectedTreeId] = useState<string>('all');

  // Date Range Selection States
  const [datePreset, setDatePreset] = useState<'all' | '6h' | '12h' | '24h' | '1d' | '7d' | '16d' | 'custom'>('all');
  const [fromDate, setFromDate] = useState<string>('2026-08-16');
  const [toDate, setToDate] = useState<string>('2026-08-31');
  const [useCustomDateRange, setUseCustomDateRange] = useState<boolean>(false);
  const [showFilters, setShowFilters] = useState<boolean>(false);

  // AI Analysis Modal State
  const [showAiAnalysisModal, setShowAiAnalysisModal] = useState<boolean>(false);
  const [isAnalyzingAi, setIsAnalyzingAi] = useState<boolean>(false);
  const [analysisStage, setAnalysisStage] = useState(0);
  const [aiReportCopied, setAiReportCopied] = useState<boolean>(false);
  const [aiAnalysisText, setAiAnalysisText] = useState<string | null>(null);
  const [aiAnalysisNotice, setAiAnalysisNotice] = useState<string | null>(null);
  const [analysisSoil, setAnalysisSoil] = useState<SoilRuleAnalysis | null>(null);
  const [analysisReading, setAnalysisReading] = useState<PhIndexReading>();
  const analysisRequest = useRef(0);

  const dateScrollRef = useRef<HTMLDivElement>(null);
  const metricScrollRef = useRef<HTMLDivElement>(null);

  const scrollDates = (direction: 'left' | 'right') => {
    if (dateScrollRef.current) {
      const scrollAmount = direction === 'left' ? -150 : 150;
      dateScrollRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  const scrollMetrics = (direction: 'left' | 'right') => {
    if (metricScrollRef.current) {
      const scrollAmount = direction === 'left' ? -140 : 140;
      metricScrollRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  // Custom spot measurements & deleted items state with localStorage persistence
  const [customSpots, setCustomSpots] = useState<SpotMeasurement[]>(() => {
    return localStorageService.getCustomSpotMeasurements(garden.id);
  });
  const [deletedIds, setDeletedIds] = useState<Set<string>>(() => {
    return new Set(localStorageService.getDeletedSpotIds(garden.id));
  });
  const [copiedState, setCopiedState] = useState<'none' | 'excel' | 'sheets' | 'zalo'>('none');

  // Re-sync when garden changes
  useEffect(() => {
    setCustomSpots(localStorageService.getCustomSpotMeasurements(garden.id));
    setDeletedIds(new Set(localStorageService.getDeletedSpotIds(garden.id)));
  }, [garden.id, garden.ph, garden.ec, garden.moisture, garden.temperature, garden.lastUpdated]);

  // Always make the demo timeline available when this screen opens.
  useEffect(() => {
    if (garden.id === GARDEN_C_ID) {
      roomStorageService.seedGardenCMeasurements();
      setHistoryVersion(version => version + 1);
    }
    if (!IS_DEMO_MODE) return;
    roomStorageService.seedRecentDemoTimeline(garden.id);
    setHistoryVersion(version => version + 1);
  }, [garden.id]);

  useEffect(() => {
    setSelectedTreeId('all');
  }, [garden.id]);

  // Generate complete spot measurements (Custom user spots + Base pre-loaded spots)
  const allSpotReadings = useMemo(() => {
    const saved = roomStorageService.getMeasurements(garden.id);
    const ids = new Set(saved.map(reading=>reading.id));
    const recent = [...saved,...gardenHistoryReadings.filter(reading=>reading.gardenId===garden.id&&!ids.has(reading.id))];
    const stored = recent.map((reading): SpotMeasurement => ({
      gardenId: garden.id, savedAt: reading.savedAt, firebaseSavedAt: reading.firebaseSavedAt,
      id: reading.id, dayStr: reading.dayStr, timeStr: reading.timeStr,
      corner: reading.corner, siteContext: reading.siteContext, qualityFlags: evaluateReadingQuality(reading).qualityFlags,
      dateObj: new Date(reading.timestamp), timestamp: reading.timestamp,
      sessionName: reading.sessionName === 'Khác' ? 'Trưa' : reading.sessionName,
      spotId: reading.spotId,
      spotNumber: Number(reading.spotId.match(/C(\d+)/)?.[1] || 0),
      locationName: reading.locationName, ph: reading.ph, ec: reading.ec,
      moisture: reading.moisture, temperature: reading.temperature, crs: reading.crs,
      n: reading.n, p: reading.p, k: reading.k,
      nutrientSources: reading.nutrientSources, sensorNutrients: reading.sensorNutrients,
      indexVersion: reading.indexVersion, phIndex: reading.phIndex,
      crsVersion: reading.crsVersion,
      simulated: reading.simulated === true || /^demo[-_]/i.test(reading.id) || /mô phỏng/i.test(reading.notes || '')
        ? true : reading.simulated === false || !!reading.deviceId && reading.id.startsWith('sensor-') ? false : undefined,
      recordedInField: isRecordedFieldMeasurement(garden.id, reading.id), quality: reading.quality
    }));
    return [...customSpots, ...stored];
  }, [garden, customSpots, historyVersion, gardenHistoryReadings]);

  const availableLocations = useMemo(() =>
    Array.from(new Set(allSpotReadings.map(reading => reading.locationName))).sort(),
  [allSpotReadings]);

  const availableTrees = useMemo(() => roomStorageService.getTreeLocations(garden.id), [garden.id, allSpotReadings.length]);
  // Old demo records may store "Cây 1" while current tree IDs use "Cây 01".
  // Resolve both formats before filtering a chart or counting samples.
  const treeIdForReading = (reading: SpotMeasurement) => monitoringTreeId(reading, availableTrees);
  const treeSampleCounts = useMemo(() => allSpotReadings.reduce<Record<string, number>>((counts, reading) => {
    const treeId = treeIdForReading(reading);
    if (treeId) counts[treeId] = (counts[treeId] || 0) + 1;
    return counts;
  }, {}), [allSpotReadings, availableTrees]);
  const selectedTreeName = useMemo(() =>
    availableTrees.find(tree => tree.id === selectedTreeId)?.name || 'Toàn vườn',
  [availableTrees, selectedTreeId]);

  // Unique list of dates sorted chronologically
  const availableDates = useMemo(() => {
    const datesMap = new Map<string, number>();
    allSpotReadings.forEach((r) => {
      if (!datesMap.has(monitoringDay(r.timestamp)) || r.timestamp < datesMap.get(monitoringDay(r.timestamp))!) {
        datesMap.set(monitoringDay(r.timestamp), r.timestamp);
      }
    });
    return Array.from(datesMap.keys()).sort((a, b) => (datesMap.get(a) || 0) - (datesMap.get(b) || 0));
  }, [allSpotReadings]);

  // Filtered spot readings
  const filteredSpotReadings = useMemo(() => {
    return allSpotReadings.filter((r) => {
      if ((r.gardenId && r.gardenId !== garden.id) || deletedIds.has(r.id)) return false;

      // A tree is always filtered inside the garden currently selected above.
      if (!inMonitoringScope(r, garden.id, selectedTreeId, availableTrees)) return false;

      // Location match
      if (selectedSpotLocation !== 'all' && !r.locationName.includes(selectedSpotLocation)) {
        return false;
      }

      // Session match
      if (selectedSessionFilter !== 'all' && r.sessionName !== selectedSessionFilter) {
        return false;
      }

      // Hour presets are useful for live measurements made during the same day.
      const hoursByPreset: Partial<Record<typeof datePreset, number>> = { '6h': 6, '12h': 12, '24h': 24 };
      const selectedHours = hoursByPreset[datePreset];
      return inMonitoringWindow(r.timestamp, { now: Date.now(), hours: selectedHours,
        from: useCustomDateRange ? fromDate : undefined, to: useCustomDateRange ? toDate : undefined,
        day: useCustomDateRange ? undefined : selectedDateFilter });
    });
  }, [allSpotReadings, selectedDateFilter, selectedSessionFilter, selectedSpotLocation, selectedTreeId, availableTrees, useCustomDateRange, fromDate, toDate, deletedIds, datePreset, garden.id]);

  // Preserve source metadata and saved scores; current calculations are display-only.
  const modelReading = (row?: SpotMeasurement): PhIndexReading | undefined => !row ? undefined
    : roomStorageService.getMeasurements(garden.id).find(saved => saved.id === row.id)
      || {...row, gardenId: row.gardenId || garden.id, spotId: monitoringTreeId(row, availableTrees) || ''};
  const latestModelReading = modelReading([...filteredSpotReadings].sort((a,b)=>b.timestamp-a.timestamp)[0]);

  useEffect(() => { setVisibleRecords(30); }, [filteredSpotReadings]);
  const legacyCrsCount = filteredSpotReadings.filter(r => Number.isFinite(r.crs) && r.crsVersion !== CRS_RULE_VERSION).length;
  useEffect(() => {
    analysisRequest.current++;
    setShowAiAnalysisModal(false);
    setIsAnalyzingAi(false);
    return () => { analysisRequest.current++; };
  }, [garden.id, filteredSpotReadings]);

  const handleDeleteRecord = (id: string, name: string) => {
    if (gardenHistoryReadings.some(reading=>reading.id===id)) return;
    if (window.confirm(`Bạn có chắc chắn muốn xóa bản ghi đo này: "${name}"?`)) {
      setDeletedIds(prev => {
        const next = new Set(prev).add(id);
        localStorageService.addDeletedSpotId(garden.id, id);
        return next;
      });
      // If it's in custom spots, also remove from custom spots
      setCustomSpots(prev => {
        const next = prev.filter(s => s.id !== id);
        localStorageService.saveCustomSpotMeasurements(garden.id, next);
        return next;
      });
      if (onDeleteMeasurement) {
        onDeleteMeasurement(id);
      }
    }
  };

  // Summary Metrics Statistics for selected filter
  const stats = useMemo(() => {
    const average = (key: 'ph' | 'ec' | 'moisture' | 'temperature') => {
      const values = filteredSpotReadings.map(row => row[key]).filter(value => typeof value === 'number' && Number.isFinite(value)
        && (key === 'ph' ? value >= 0 && value <= 14 : key === 'moisture' ? value >= 0 && value <= 100
          : key === 'temperature' ? value >= -50 && value <= 100 : value >= 0));
      return values.length ? Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(3)) : null;
    };
    const crsSummary = summarizeMonitoringCRS(filteredSpotReadings);
    return { avgPh: average('ph'), avgEc: average('ec'), avgMoist: average('moisture'), avgTemp: average('temperature'),
      avgCrs: crsSummary.average, crsSampleCount: crsSummary.sampleCount };
  }, [filteredSpotReadings]);
  const nutrientStats = useMemo(() => ({
    n: summarizeMonitoringNutrient(filteredSpotReadings, 'n'),
    p: summarizeMonitoringNutrient(filteredSpotReadings, 'p'),
    k: summarizeMonitoringNutrient(filteredSpotReadings, 'k'),
  }), [filteredSpotReadings]);

  const referencePh = phReference(garden.crop);
  const visualScales = useMemo(() => Object.fromEntries((['ph', 'ec', 'moisture', 'temp', 'n', 'p', 'k'] as const).map(key => [key,
    metricScale(key, filteredSpotReadings.map(row => key === 'temp' ? row.temperature : row[key])),
  ])) as Record<VisualMetric, ReturnType<typeof metricScale>>, [filteredSpotReadings]);
  const phQualityRows = useMemo<PhQualityItem[]>(() => filteredSpotReadings.flatMap(reading => {
    const flags = evaluateReadingQuality(reading).qualityFlags.filter(flag => flag === 'BOUNDARY_PH_HIGH' || flag === 'BOUNDARY_PH_LOW');
    return flags.length ? [{ reading, flags }] : [];
  }).sort((a, b) => b.reading.timestamp - a.reading.timestamp), [filteredSpotReadings]);
  const phQualityWarning = phQualityRows.length > 0;

  const handleAiAnalysis = async () => {
    const request = ++analysisRequest.current;
    setShowAiAnalysisModal(true);
    setIsAnalyzingAi(true);
    setAiAnalysisText(null);
    setAiAnalysisNotice(null);
    setAnalysisStage(0);

    const {analysis: scopedSoil, reading} = analyzeReportMeasurements(garden, filteredSpotReadings, {
      treeId: selectedTreeId === 'all' ? undefined : selectedTreeId, sampleLimit: 240,
    });
    setAnalysisSoil(scopedSoil);
    setAnalysisReading(reading);
    const progress = window.setInterval(() => setAnalysisStage(stage => Math.min(stage + 1, ANALYSIS_STAGES.length - 1)), 500);
    try {
      const [report] = await Promise.all([
        createAnalysisReport(garden, scopedSoil),
        new Promise<void>(resolve => window.setTimeout(resolve, 1700)),
      ]);
      if (request !== analysisRequest.current) return;
      setAiAnalysisText(report.text);
      setAiAnalysisNotice(report.mode === 'online'
        ? 'Nhận xét từ AI trực tuyến, dựa trên số đo và tài liệu của phạm vi đã chọn.'
        : 'Phân tích tại chỗ từ số đo và tài liệu tiếng Việt; AI trực tuyến chưa khả dụng.');
    } catch {
      if (request === analysisRequest.current) setAiAnalysisNotice('Chưa tạo được báo cáo. Hãy kiểm tra số đo đã chọn và thử lại.');
    } finally {
      window.clearInterval(progress);
      if (request === analysisRequest.current) setIsAnalyzingAi(false);
    }
  };

  const rollingHours = datePreset === '6h' || datePreset === '12h' || datePreset === '24h';
  const hasOneReadingDay = filteredSpotReadings.length>0 && filteredSpotReadings.every(
    row=>monitoringDay(row.timestamp)===monitoringDay(filteredSpotReadings[0].timestamp));
  const isHourlyTimeline = rollingHours || hasOneReadingDay;
  const showReadingTimes = hasOneReadingDay && !rollingHours;

  // The x axis uses actual calendar time, including year, rather than reused day labels.
  const formattedChartData = useMemo(() => {
    return buildMonitoringSeries(filteredSpotReadings, isHourlyTimeline, showReadingTimes);
  }, [filteredSpotReadings, isHourlyTimeline, showReadingTimes]);
  const visibleFertilizers = useMemo(() => fertilizerMarkers(fertilizerLogs, garden.id, selectedTreeId,
    filteredSpotReadings.length ? Math.min(...filteredSpotReadings.map(row => row.timestamp)) : NaN,
    filteredSpotReadings.length ? Math.max(...filteredSpotReadings.map(row => row.timestamp)) : NaN), [fertilizerLogs, garden.id, selectedTreeId, filteredSpotReadings]);
  const careNotes = monitoringAdvice([...filteredSpotReadings].sort((a, b) => b.timestamp - a.timestamp)[0]);

  // Active single metric metadata
  const currentMetricConfig = useMemo(() => {
    return METRICS_CONFIG.find((m) => m.id === activeMetric) || METRICS_CONFIG[0];
  }, [activeMetric]);
  const activeNutrient = activeMetric === 'n' || activeMetric === 'p' || activeMetric === 'k' ? activeMetric : null;

  // Export functions
  const exportToExcelCSV = () => {
    const csvContent = monitoringCSV(filteredSpotReadings, garden.id);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const dateSuffix = selectedDateFilter === 'all' ? 'TatCaNgay' : selectedDateFilter.replace('/', '');
    link.setAttribute('download', `CDGuard_LichSuDo_${garden.name}_${dateSuffix}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    setCopiedState('excel');
    setTimeout(() => setCopiedState('none'), 2500);
  };

  return (
    <div className="cdg-trends mx-auto w-full max-w-4xl space-y-4 px-4 py-5 pb-24">
      <button type="button" className="cdg-primary-button w-full" onClick={onOpenAlerts}>Cảnh báo chăm sóc vườn →</button>

      <PhIndexPanel garden={garden} reading={latestModelReading} />
      {/* 1. HEADER & GARDEN SELECTOR */}
      <div className="rounded-2xl border border-emerald-200 bg-white p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 bg-emerald-100 text-[#176a4d] rounded-xl shrink-0">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-xl font-semibold leading-tight text-slate-900">
                Theo dõi vườn
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Chọn cây và thời gian cần xem.
              </p>
            </div>
          </div>

          {/* Garden and tree switchers: all data below follows both selections. */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
              <span className="text-sm font-semibold text-slate-700">Vườn:</span>
              <select
                value={garden.id}
                onChange={(e) => onSelectGarden && onSelectGarden(e.target.value)}
                className="max-w-[180px] bg-transparent text-sm font-semibold text-slate-900 focus:outline-none cursor-pointer"
              >
                {gardens.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.crop})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
              <span className="text-sm font-semibold text-slate-700">Cây:</span>
              <select
                value={selectedTreeId}
                onChange={(e) => setSelectedTreeId(e.target.value)}
                className="max-w-[150px] cursor-pointer bg-transparent text-sm font-semibold text-slate-900 focus:outline-none"
              >
                <option value="all">Toàn vườn</option>
                {availableTrees.map(tree => <option key={tree.id} value={tree.id}>{tree.name} ({treeSampleCounts[tree.id] || 0} mẫu)</option>)}
              </select>
            </div>
          </div>
        </div>

        {/* TOP QUICK EXPORT TOOLBAR */}
        <div className="flex items-center justify-between gap-2 flex-wrap pt-2 border-t border-slate-100">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-700">
            <FileSpreadsheet className="w-4 h-4 text-[#176a4d]" />
            <span>Xuất báo cáo ({filteredSpotReadings.length} mẫu):</span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => onReceiveSensorReading?.(selectedTreeId === 'all' ? undefined : selectedTreeId)}
              disabled={!onReceiveSensorReading}
              className="min-h-11 rounded-xl border border-emerald-200 bg-white px-3 py-2 text-sm font-semibold text-emerald-800 flex items-center gap-1.5 transition-colors hover:bg-emerald-50"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Nhận số đo cảm biến</span>
            </button>

            <button
              onClick={exportToExcelCSV}
              className="min-h-11 rounded-xl bg-emerald-700 px-3 py-2 text-sm font-semibold text-white flex items-center gap-1.5 transition-colors hover:bg-emerald-800"
              title="Tải toàn bộ số liệu đo thành file Excel (CSV tương thích)"
            >
              {copiedState === 'excel' ? <Check className="w-4 h-4 text-amber-300 stroke-[3]" /> : <Download className="w-4 h-4" />}
              <span>{copiedState === 'excel' ? 'Đã Tải File Excel!' : 'Tải File Excel'}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3"><h2 className="font-extrabold text-slate-900">Chỉ số trung bình</h2><span className="text-xs text-slate-500">Chạm thẻ → biểu đồ</span></div>
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Tổng hợp chỉ số trong phạm vi chọn">
        {([
          ['ph', stats.avgPh], ['ec', stats.avgEc], ['moisture', stats.avgMoist], ['temp', stats.avgTemp],
        ] as const).map(([id, value]) => <div key={id}><MetricSummaryCard metric={id} label={METRIC_VISUALS[id].label} value={value} unit={METRIC_VISUALS[id].unit} scale={visualScales[id]} reference={id === 'ph' ? referencePh : metricReference(id, garden.crop)} qualityWarning={id === 'ph' && phQualityWarning} onQualityDetails={id === 'ph' ? () => setShowQualityDetails(true) : undefined} onDetails={() => setDetailMetric(id)} selected={activeMetric === id} onClick={() => setActiveMetric(id)} /></div>)}
        {(['n', 'p', 'k'] as const).map(key => <div key={key}><MetricSummaryCard metric={key} label={METRIC_VISUALS[key].label} value={nutrientStats[key].average} unit="" scale={visualScales[key]} reference={metricReference(key, garden.crop)} count={nutrientStats[key].count} onDetails={() => setDetailMetric(key)} selected={activeMetric === key} onClick={() => setActiveMetric(key)} /></div>)}
        <button type="button" onClick={() => setActiveMetric('crs')} aria-pressed={activeMetric === 'crs'} className="min-w-0 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-center text-slate-900"><span className="block text-sm font-bold">CRS lịch sử</span><strong className="my-5 block text-3xl">{stats.avgCrs ?? '—'}{stats.avgCrs != null && <small className="ml-1 text-xs font-normal">/100</small>}</strong><span className="block text-xs text-slate-600">{stats.crsSampleCount} mẫu · cách tính cũ</span></button>
      </section>
      {detailMetric && <MetricReadingDetails metric={detailMetric} value={detailMetric === 'ph' ? stats.avgPh : detailMetric === 'ec' ? stats.avgEc : detailMetric === 'moisture' ? stats.avgMoist : detailMetric === 'temp' ? stats.avgTemp : nutrientStats[detailMetric].average} reference={detailMetric === 'ph' ? referencePh : metricReference(detailMetric, garden.crop)} scope={`${garden.name} · ${selectedTreeName}`} onClose={() => setDetailMetric(null)} onChart={() => { setActiveMetric(detailMetric); setDetailMetric(null); }} onAlerts={onOpenAlerts ? () => { setDetailMetric(null); onOpenAlerts(); } : undefined} />}
      {showQualityDetails && <ReadingQualityDetails rows={phQualityRows} total={filteredSpotReadings.length} average={stats.avgPh} scope={`${garden.name} · ${selectedTreeName}`} onClose={closeQualityDetails} />}
      <details className="rounded-2xl border border-slate-200 bg-white p-3 text-sm text-slate-600">
        <summary className="flex min-h-11 cursor-pointer items-center font-bold text-slate-900">Màu sắc & cách đọc</summary>
        <div className="mt-2 flex flex-wrap gap-2">{Object.entries(METRIC_VISUALS).map(([key, metric]) => <span key={key} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2 py-1"><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: metric.color }} />{key.toUpperCase()}</span>)}</div>
        <p className="mt-3">Màu tên và đường biểu đồ nhận diện chỉ số. Màu vòng kèm chữ ở giữa chỉ trạng thái: xanh trong mức tham khảo, đỏ vượt mức, cam dưới mức, tím kiểm tra mẫu, xám chưa đủ căn cứ hoặc thiếu dữ liệu. Vạch chấm chỉ giá trị trên thang, không phải phần trăm an toàn. “Khoảng đã đo” là nhỏ nhất–lớn nhất trong bộ lọc, không phải mức tốt/xấu.</p>
        {referencePh && <div className="mt-3 space-y-2"><p>pH tham khảo cho sầu riêng: {referencePh.min}–{referencePh.max}. Xanh: trong khoảng; đỏ: trên khoảng; cam: dưới khoảng; tím: có mẫu cần kiểm tra. Trung bình không đại diện cho mọi cây.</p>{referencePh.sources.map(source => <a key={source.id} href={source.url!} target="_blank" rel="noreferrer" className="block underline">Nguồn: {source.name}</a>)}</div>}
        <p className="mt-3">Độ ẩm đất (45–85%, tùy giai đoạn xiết nước/nuôi trái), nhiệt độ đất (22–32 °C), EC đất (0,2–1,5 dS/m) và khoảng ước lượng N/P/K tham chiếu theo tài liệu VietGAP/SOFRI/FAO, ĐH Cần Thơ và ma trận sầu riêng; bấm vào từng vòng tròn để xem lý do và nguồn. N/P/K đầu dò chỉ để theo dõi, không dùng tự tính liều phân.</p>
      </details>
      <details className="rounded-2xl border border-slate-200 bg-white p-3 text-sm text-slate-600">
        <summary className="flex min-h-11 cursor-pointer items-center font-bold text-slate-900">N / P / K · nguồn & lưu ý</summary>
        <p className="mt-2">{ALERT_CONFIG.labels.npk} Chưa xác định đơn vị từ gói đo; chưa gán mức thiếu/đủ/dư hay tự tính liều phân.</p>
        <div className="mt-3 space-y-2">{(['n', 'p', 'k'] as const).map(key => <p key={key}><strong style={{ color: METRIC_VISUALS[key].color }}>{key.toUpperCase()}</strong>: {nutrientStats[key].sensorCount} cảm biến · {nutrientStats[key].manualCount} nhập tay · {nutrientStats[key].unlabeledCount} chưa ghi nguồn</p>)}</div>
        <p className="mt-2">Dùng chung bộ lọc cây, vườn và thời gian; thiếu dữ liệu để trống, số 0 thật vẫn giữ. Không dùng N/P/K để tính CRS.</p>
      </details>

      {/* 3. HORIZONTALLY SWIPEABLE DATE & FILTER BAR WITH DAY PRESETS & AI ANALYSIS BUTTON */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">

        {/* Row 1: Quick Scope Presets & AI Analysis Button */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2.5 border-b border-slate-100">

          {/* Quick Preset Buttons */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 no-scrollbar">
            <span className="text-xs font-black text-slate-500 shrink-0 uppercase tracking-wider">
              Khoảng thời gian:
            </span>

            {([
              ['6h', '🕕 6 giờ'], ['12h', '🕛 12 giờ'], ['24h', '🗓️ 24 giờ'],
            ] as const).map(([preset, label]) => (
              <button
                key={preset}
                onClick={() => {
                  setDatePreset(preset);
                  setUseCustomDateRange(false);
                  setSelectedDateFilter('all');
                }}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-extrabold shrink-0 transition-all cursor-pointer ${
                  datePreset === preset && !useCustomDateRange
                    ? 'bg-emerald-800 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >{label}</button>
            ))}

            {/* 1 Day (Today 31/08) */}
            <button
              onClick={() => {
                setDatePreset('1d');
                setUseCustomDateRange(false);
                setSelectedDateFilter(availableDates[availableDates.length - 1] || 'all');
              }}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-extrabold shrink-0 transition-all cursor-pointer flex items-center gap-1 ${
                datePreset === '1d' && selectedDateFilter === (availableDates[availableDates.length - 1] || 'all') && !useCustomDateRange
                  ? 'bg-emerald-800 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <span>⚡ Lần đo gần nhất</span>
            </button>

            {/* 7 Days */}
            <button
              onClick={() => {
                setDatePreset('7d');
                setFromDate(new Date(Date.now() - 6 * 86400000).toLocaleDateString('sv-SE'));
                setToDate(new Date().toLocaleDateString('sv-SE'));
                setUseCustomDateRange(true);
                setSelectedDateFilter('all');
              }}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-extrabold shrink-0 transition-all cursor-pointer flex items-center gap-1 ${
                datePreset === '7d' && useCustomDateRange
                  ? 'bg-emerald-800 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <span>📅 7 Ngày gần nhất</span>
            </button>

            {/* All 16 Days (16 - 31/08) */}
            <button
              onClick={() => {
                setDatePreset('16d');
                setUseCustomDateRange(false);
                setSelectedDateFilter('all');
              }}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-extrabold shrink-0 transition-all cursor-pointer flex items-center gap-1 ${
                datePreset === '16d' && selectedDateFilter === 'all' && !useCustomDateRange
                  ? 'bg-emerald-800 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <span>📊 Toàn bộ dữ liệu</span>
            </button>

            {/* Custom Range Toggle */}
            <button
              onClick={() => {
                setDatePreset('custom');
                setShowFilters(true);
                setUseCustomDateRange(true);
              }}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-extrabold shrink-0 transition-all cursor-pointer flex items-center gap-1 ${
                datePreset === 'custom' && useCustomDateRange
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <span>🗓️ Khoảng ngày...</span>
            </button>
          </div>

          {/* MAIN AI ANALYSIS ACTION BUTTON */}
          <button
            onClick={() => void handleAiAnalysis()}
            className="min-h-11 shrink-0 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white flex items-center justify-center gap-2 transition-colors hover:bg-emerald-800"
          >
            <Sparkles className="w-4 h-4 text-amber-300 animate-pulse" />
            <span>Phân tích số đo ({filteredSpotReadings.length} mẫu)</span>
          </button>
        </div>

        {/* Row 2: Swipeable Date Selector Strip with Left/Right Buttons */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold text-slate-600">
              Hoặc chọn trực tiếp từng ngày ({availableDates.length} ngày đo):
            </span>
            <button
              onClick={() => setShowFilters(!showFilters)}
              className="flex items-center gap-1 text-[11px] font-extrabold text-[#176a4d] hover:underline"
            >
              <Filter className="w-3.5 h-3.5" />
              <span>{showFilters ? 'Ẩn bộ lọc nâng cao ▲' : 'Bộ lọc nâng cao (buổi/vị trí/khoảng ngày) ▼'}</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-50/80 p-1.5 rounded-2xl border border-slate-200">
            {/* Scroll Left Button */}
            <button
              type="button"
              onClick={() => scrollDates('left')}
              className="p-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 shadow-2xs border border-slate-200 shrink-0 active:scale-90 transition-all cursor-pointer"
              title="Cuộn xem ngày trước"
              aria-label="Cuộn sang trái"
            >
              <ChevronLeft className="w-4 h-4 text-emerald-800" />
            </button>

            {/* Scroll Container with Ref & Visible Scrollbar */}
            <div
              ref={dateScrollRef}
              className="flex items-center gap-2 overflow-x-auto pb-1.5 pt-1 px-1 touch-pan-x flex-1 scroll-smooth"
              style={{
                scrollbarWidth: 'thin',
                scrollbarColor: '#176a4d #E2E8F0'
              }}
            >
              {/* "Tất cả" chip */}
              <button
                onClick={() => {
                  setSelectedDateFilter('all');
                  setUseCustomDateRange(false);
                  setDatePreset('all');
                }}
                className={`shrink-0 px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer select-none ${
                  selectedDateFilter === 'all' && !useCustomDateRange
                    ? 'bg-[#176a4d] text-white shadow-sm ring-2 ring-emerald-600/30'
                    : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                Tất cả ({allSpotReadings.length} mẫu)
              </button>

              {/* All Available Dates (16/08, 17/08, ... 31/08) */}
              {availableDates.map((d) => {
                const isSelected = selectedDateFilter === d && !useCustomDateRange;
                return (
                  <button
                    key={d}
                    onClick={() => {
                      setSelectedDateFilter(d);
                      setUseCustomDateRange(false);
                      if (d === availableDates[availableDates.length - 1]) {
                        setDatePreset('1d');
                      } else {
                        setDatePreset('custom');
                      }
                    }}
                    className={`shrink-0 px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer select-none flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-[#176a4d] text-white shadow-sm ring-2 ring-emerald-600/30'
                        : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
                    }`}
                  >
                    <span>{d}</span>
                    {d === availableDates[availableDates.length - 1] && (
                      <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-black ${
                        isSelected ? 'bg-white text-emerald-800' : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                      }`}>
                        Gần nhất
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Scroll Right Button */}
            <button
              type="button"
              onClick={() => scrollDates('right')}
              className="p-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 shadow-2xs border border-slate-200 shrink-0 active:scale-90 transition-all cursor-pointer"
              title="Cuộn xem ngày tiếp theo"
              aria-label="Cuộn sang phải"
            >
              <ChevronRight className="w-4 h-4 text-emerald-800" />
            </button>
          </div>
        </div>

        {/* Expanded Filters Panel with Custom Date Range Pickers */}
        {showFilters && (
          <div className="pt-2.5 border-t border-slate-100 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              {/* Session Filter */}
              <div>
                <label className="block font-bold text-slate-600 mb-1">⏰ Chọn Buổi Đo:</label>
                <select
                  value={selectedSessionFilter}
                  onChange={(e) => setSelectedSessionFilter(e.target.value as any)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 font-bold text-slate-800"
                >
                  <option value="all">Tất cả 3 buổi (Sáng, Trưa, Chiều)</option>
                  <option value="Sáng">🌅 Buổi Sáng (~07:30)</option>
                  <option value="Trưa">☀️ Buổi Trưa (~12:00)</option>
                  <option value="Chiều">🌇 Buổi Chiều (~16:30)</option>
                </select>
              </div>

              {/* Location Spot Filter */}
              <div>
                <label className="block font-bold text-slate-600 mb-1">📍 Vị Trí / Cây Đo:</label>
                <select
                  value={selectedSpotLocation}
                  onChange={(e) => setSelectedSpotLocation(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 font-bold text-slate-800"
                >
                  <option value="all">Tất cả 10 vị trí / 5 cây đo</option>
                  {availableLocations.map((loc) => (
                    <option key={loc} value={loc}>
                      {loc}
                    </option>
                  ))}
                </select>
              </div>

              {/* Custom Date Range Picker */}
              <div>
                <label className="block font-bold text-slate-600 mb-1">📅 Khoảng Ngày Tùy Chọn:</label>
                <div className="flex items-center gap-1">
                  <input
                    type="date"
                    value={fromDate}
                    onChange={(e) => {
                      setFromDate(e.target.value);
                      setUseCustomDateRange(true);
                    }}
                    className="w-1/2 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1 text-[11px] font-mono font-bold"
                  />
                  <span className="text-slate-400 font-bold">-</span>
                  <input
                    type="date"
                    value={toDate}
                    onChange={(e) => {
                      setToDate(e.target.value);
                      setUseCustomDateRange(true);
                    }}
                    className="w-1/2 bg-slate-50 border border-slate-200 rounded-xl px-2 py-1 text-[11px] font-mono font-bold"
                  />
                </div>
              </div>
            </div>

            {/* Filter Actions */}
            <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
              <span className="text-slate-500 font-medium">
                Đang lọc: <strong className="text-slate-800">{filteredSpotReadings.length} mẫu</strong> trong phạm vi chọn.
              </span>
              <button
                onClick={() => {
                  setSelectedDateFilter('all');
                  setSelectedSessionFilter('all');
                  setSelectedSpotLocation('all');
                  setUseCustomDateRange(false);
                  setDatePreset('all');
                  setFromDate('2026-08-13');
                  setToDate('2026-08-16');
                }}
                className="text-amber-800 hover:underline font-extrabold px-2.5 py-1 bg-amber-50 rounded-lg border border-amber-200"
              >
                ✕ Xóa bộ lọc & Xem tất cả
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 4. MAIN INTUITIVE CHART CARD */}
      <div className="bg-white rounded-2xl p-3.5 shadow-xs border border-slate-200 space-y-3">
        {/* Metric Selector Tabs with Left/Right Scroll Controls & Full Touch Pan */}
        <div className="flex items-center gap-1.5 pb-2 border-b border-slate-100">
          {/* Scroll Left Button for Metrics */}
          <button
            type="button"
            onClick={() => scrollMetrics('left')}
            className="p-1.5 sm:hidden rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 shrink-0 active:scale-95 transition-all cursor-pointer"
            title="Xem chỉ số trước"
            aria-label="Cuộn sang trái"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>

          {/* Swipeable Container */}
          <div
            ref={metricScrollRef}
            className="flex items-center gap-1.5 overflow-x-auto pb-1 touch-pan-x flex-1 scroll-smooth"
            style={{
              scrollbarWidth: 'thin',
              scrollbarColor: '#CBD5E1 #F1F5F9'
            }}
          >
            {METRICS_CONFIG.map((m) => {
              const isSelected = activeMetric === m.id;
              return (
                <button
                  key={m.id}
                  onClick={() => setActiveMetric(m.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold shrink-0 border transition-all flex items-center gap-1.5 cursor-pointer select-none ${
                    isSelected
                      ? 'bg-slate-900 text-white border-slate-800 shadow-xs'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span className="text-sm">{m.icon}</span>
                  <span className="whitespace-nowrap">{m.shortLabel}</span>
                </button>
              );
            })}
          </div>

          {/* Scroll Right Button for Metrics */}
          <button
            type="button"
            onClick={() => scrollMetrics('right')}
            className="p-1.5 sm:hidden rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 shrink-0 active:scale-95 transition-all cursor-pointer"
            title="Xem chỉ số tiếp theo"
            aria-label="Cuộn sang phải"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Chart Header */}
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-1.5">
              <span>{currentMetricConfig.icon}</span>
              <span>Diễn Biến {currentMetricConfig.name} · {selectedTreeName}</span>
            </h3>
            <p className="text-[11px] text-slate-500 font-medium">
              {activeMetric === 'crs'
                ? `Chỉ vẽ điểm cùng cách tính${uiMode === 'research' ? ` (${CRS_RULE_VERSION})` : ''}; mẫu cũ khác cách tính được bỏ qua.`
                : isHourlyTimeline ? (rollingHours ? `Trung bình theo giờ: ${datePreset.replace('h', ' giờ')} gần nhất` : 'Số đo gốc theo thời điểm đo') : 'Trung bình theo ngày của phạm vi đang chọn; chỉ tổng hợp ngày có mẫu.'}
            </p>
          </div>
        </div>

        {/* Chart Rendering */}
        {activeNutrient && nutrientStats[activeNutrient].count === 0 ? <p role="status" className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">Chưa có số liệu {activeNutrient.toUpperCase()} trong bộ lọc này.</p> : <div className="h-56 sm:h-64 w-full pt-1">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={formattedChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="metricColor" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={currentMetricConfig.color} stopOpacity={0.35} />
                  <stop offset="95%" stopColor={currentMetricConfig.color} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
              <XAxis
                dataKey="timestamp"
                type="number"
                scale="time"
                domain={['dataMin', 'dataMax']}
                tickFormatter={(value: number) => new Date(value).toLocaleString('vi-VN', isHourlyTimeline ? { hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: '2-digit' })}
                tick={{ fontSize: 10, fill: '#64748b', fontWeight: 600 }}
                stroke="#e2e8f0"
                tickLine={false}
              />
              <YAxis
                domain={currentMetricConfig.domain}
                tick={{ fontSize: 10, fill: '#64748b', fontWeight: 600 }}
                stroke="#e2e8f0"
                tickLine={false}
              />

              {/* Highlight Safe Zone Thresholds */}
              {activeMetric === 'ph' && referencePh && <ReferenceLine y={referencePh.min} stroke="#047857" strokeDasharray="4 4" label={{ value: `pH ${referencePh.min}`, position: 'insideBottomRight', fill: '#047857', fontSize: 10 }} />}
              {activeMetric === 'ph' && referencePh && <ReferenceLine y={referencePh.max} stroke="#047857" strokeDasharray="4 4" label={{ value: `pH ${referencePh.max}`, position: 'insideTopRight', fill: '#047857', fontSize: 10 }} />}
              {activeMetric === 'crs' && <ReferenceLine
                y={currentMetricConfig.safeMin}
                stroke="#176a4d"
                strokeDasharray="3 3"
              />}
              {activeMetric === 'crs' && <ReferenceLine
                y={currentMetricConfig.safeMax}
                stroke="#176a4d"
                strokeDasharray="3 3"
              />}
              {!isHourlyTimeline && visibleFertilizers.map(marker => <ReferenceLine key={marker.timestamp} x={marker.timestamp} ifOverflow="extendDomain" stroke="#b45309" strokeDasharray="5 4" label={{ value: 'Bón phân', position: 'insideTopLeft', fill: '#92400e', fontSize: 10 }} />)}

              <Tooltip
                content={({ active, payload, label }) => {
                  if (!active || !payload || !payload.length) return null;
                  const val = payload[0].value as number;
                  return (
                    <div className="space-y-1 rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-900 shadow-lg font-sans">
                      <p className="border-b border-slate-200 pb-1 font-semibold text-slate-600">
                        {new Date(Number(label)).toLocaleString('vi-VN', isHourlyTimeline ? { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: '2-digit', year: 'numeric' })}
                      </p>
                      <p className="text-sm font-semibold text-emerald-800">
                        {currentMetricConfig.name}: {val} {currentMetricConfig.unit}
                        {activeMetric === 'crs' && ` (trung bình ${payload[0].payload.crsCount} mẫu ${uiMode === 'research' ? CRS_RULE_VERSION : 'cùng cách tính'})`}
                      </p>
                      {activeNutrient && <p className="text-xs text-slate-600">Giá trị theo bản ghi, tham khảo · trung bình {payload[0].payload.nutrientStats[activeNutrient].count} mẫu có số liệu; {payload[0].payload.nutrientStats[activeNutrient].manualCount} nhập tay, {payload[0].payload.nutrientStats[activeNutrient].unlabeledCount} chưa ghi nguồn. Mẫu thiếu bị bỏ qua.</p>}
                    </div>
                  );
                }}
              />

              <Area
                isAnimationActive={motion.level === 'full' && !motion.reduced}
                animationDuration={350}
                type="linear"
                dataKey={activeMetric}
                connectNulls={false}
                stroke={currentMetricConfig.color}
                strokeWidth={3}
                fillOpacity={1}
                fill="url(#metricColor)"
                dot={motion.level === 'light' || formattedChartData.length > 80 ? false : { r: 4, stroke: currentMetricConfig.color, strokeWidth: 2, fill: '#ffffff' }}
                activeDot={{ r: 6, stroke: '#ffffff', strokeWidth: 2, fill: currentMetricConfig.color }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>}
        {fertilizerError && <p role="alert" className="text-sm text-rose-800">{fertilizerError}</p>}
        {visibleFertilizers.length > 0 && <div className="space-y-1 text-sm text-amber-900"><p className="font-semibold">{isHourlyTimeline ? 'Nhật ký bón phân trong các ngày đang xem' : 'Đường nét đứt: ngày bón phân được ghi nhận'}</p>{visibleFertilizers.map(marker => <p key={marker.timestamp}>{marker.date}: {marker.entries.map(entry => `${entry.productName} (${entry.dosage})`).join('; ')}</p>)}<p className="text-xs">Nhật ký chỉ có ngày, chưa ghi giờ bón; không gán giờ bón lên biểu đồ giờ. Mốc bón không chứng minh nguyên nhân làm chỉ số thay đổi.</p></div>}
        {careNotes.map(note => <p key={note.id} className="rounded-xl bg-amber-50 p-3 text-sm">{note.text} <a href={note.source!} target="_blank" rel="noopener noreferrer" className="underline">Nguồn</a></p>)}
      </div>

      {/* 5. MEASUREMENT RECORDS SECTION: DISPLAY MODE TOGGLE */}
      <FertilizerJournalPanel gardenId={garden.id} />
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
        <div className="flex min-w-0 flex-col gap-3 border-b border-slate-100 pb-3">
          <div className="min-w-0">
            <h3 className="flex min-w-0 items-center gap-2 text-base font-bold text-slate-900 sm:text-lg">
              <Activity className="h-[18px] w-[18px] shrink-0 text-emerald-700" />
              <span>Các lần đo đã lưu</span>
            </h3>
            <p className="mt-1 break-words text-xs leading-relaxed text-slate-600 sm:text-sm">
              {filteredSpotReadings.length} mẫu đo · {selectedDateFilter === 'all' ? 'Tất cả ngày' : 'Ngày ' + selectedDateFilter}
            </p>
          </div>

          {/* Keep all three controls inside the phone width. */}
          <div className="grid w-full min-w-0 grid-cols-[minmax(0,0.9fr)_minmax(0,1.6fr)] gap-2">
            <button
              onClick={() => onReceiveSensorReading?.(selectedTreeId === 'all' ? undefined : selectedTreeId)}
              disabled={!onReceiveSensorReading}
              className="inline-flex min-h-11 min-w-0 items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-2 py-2 text-xs font-bold leading-tight text-white transition-colors hover:bg-emerald-800 sm:text-sm"
            >
              <PlusCircle className="h-4 w-4 shrink-0" />
              <span className="text-center">Nhận số đo</span>
            </button>

            <div className="grid min-w-0 grid-cols-2 gap-1 rounded-xl bg-emerald-50 p-1">
              <button
                onClick={() => setDisplayMode('cards')}
                aria-pressed={displayMode === 'cards'}
                className={`flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[11px] font-semibold leading-tight transition-all sm:flex-row sm:gap-1 sm:text-xs ${
                  displayMode === 'cards' ? 'bg-emerald-900 text-white shadow-sm' : 'text-slate-600'
                }`}
              >
                <List className="h-4 w-4 shrink-0" />
                <span className="text-center">Dạng thẻ</span>
              </button>
              <button
                onClick={() => setDisplayMode('table')}
                aria-pressed={displayMode === 'table'}
                className={`flex min-h-11 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[11px] font-semibold leading-tight transition-all sm:flex-row sm:gap-1 sm:text-xs ${
                  displayMode === 'table' ? 'bg-emerald-900 text-white shadow-sm' : 'text-slate-600'
                }`}
              >
                <Table className="h-4 w-4 shrink-0" />
                <span className="text-center">Dạng bảng</span>
              </button>
            </div>
          </div>
        </div>

        {legacyCrsCount > 0 && (
          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2">
            {legacyCrsCount} mẫu thiếu điểm hoặc dùng cách tính cũ{uiMode === 'research' ? ` (${CRS_RULE_VERSION})` : ''}. Điểm gốc được giữ nguyên; các mẫu này không dùng để so sánh điểm với bản mới.
          </p>
        )}

        {/* MODE A: MOBILE TIMELINE CARDS (KHÔNG CẦN KÉO NGANG, DỄ ĐỌC TRÊN ĐIỆN THOẠI) */}
        {displayMode === 'cards' ? (
          <div className="space-y-2">
            {filteredSpotReadings.slice(0, visibleRecords).map((r) => {
              const crsInfo = r.crs != null && Number.isFinite(r.crs) && r.crsVersion === CRS_RULE_VERSION
                ? getCRSInfo(r.crs, r.ph, r.ec, r.moisture, r.temperature) : null;
              const isCustom = r.id.startsWith('custom-spot');
              return (
                <div
                  key={r.id}
                  className={`min-w-0 rounded-2xl border p-3 shadow-sm transition-colors sm:flex sm:flex-row sm:items-center sm:justify-between sm:gap-2.5 ${
                    isCustom
                      ? 'border-emerald-200 bg-emerald-50/60'
                      : 'border-slate-200 bg-white hover:border-emerald-200 hover:bg-emerald-50/30'
                  }`}
                >
                  {/* Left: Time & Location */}
                  <div className="flex min-w-0 items-start gap-2.5">
                    <div className="min-w-[54px] shrink-0 rounded-xl bg-emerald-100 px-2 py-1.5 text-center text-xs font-bold text-emerald-900">
                      <div>{r.dayStr}</div>
                      <div className="text-[11px] font-medium text-emerald-800">{r.sessionName}</div>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm font-semibold text-slate-900">
                        <span className="min-w-0 break-words">📍 {r.locationName}</span>
                        <span className="text-xs font-medium text-slate-500">{r.timeStr}</span>
                        {isCustom && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                            <Sparkles className="h-3 w-3" />Mới thêm
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs font-medium text-slate-600">
                        Mẫu #{r.spotNumber} • {r.crs == null ? 'Chưa lưu điểm CRS' : crsInfo?.levelText || 'CRS cũ: chưa rõ ngưỡng phân loại'}
                      </div>
                      <p className="mt-1 text-xs text-slate-600">{r.corner ? `Góc ${r.corner}` : 'Chưa ghi góc'}{r.siteContext && ` · ${SITE_CONTEXT_LABELS[r.siteContext]}`}</p>
                      {evaluateReadingQuality(r).isSuspectReading && <p className="mt-1 text-xs font-semibold text-purple-900">⚠ Số đo có cờ nghi ngờ · kiểm tra đầu đo trước khi sử dụng.</p>}
                    </div>
                  </div>

                  {/* Middle: 4 Key Values Pills */}
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs">
                    <span className="rounded-lg bg-emerald-100 px-2 py-1 font-semibold text-emerald-900">
                      pH {r.ph}
                    </span>
                    <span className="rounded-lg bg-amber-100 px-2 py-1 font-semibold text-amber-900">
                      EC {r.ec}
                    </span>
                    <span className="rounded-lg bg-sky-100 px-2 py-1 font-semibold text-sky-900">
                      Ẩm {r.moisture}%
                    </span>
                    <span className={`rounded-lg px-2 py-1 font-semibold ${
                      crsInfo?.level === 'high_risk' ? 'bg-red-100 text-red-800'
                        : crsInfo?.level === 'warning' ? 'bg-orange-100 text-orange-800'
                          : crsInfo?.level === 'caution' ? 'bg-yellow-100 text-yellow-800'
                            : !crsInfo ? 'bg-slate-100 text-slate-700'
                            : 'bg-emerald-100 text-emerald-800'
                    }`}>
                      <PhIndexPanel garden={garden} reading={modelReading(r)} compact/>
                    </span>

                    <span className="rounded-lg bg-slate-100 px-2 py-1 font-semibold text-slate-900">Nhiệt {r.temperature}°C</span>
                    <NutrientEstimatesPanel reading={r} />
                    {/* Delete button */}
                    {uiMode === 'farmer' && <details className="cdg-disclosure w-full text-sm text-slate-900"><summary>Đọc số đo này</summary><p>pH {r.ph} — {describePh(r.ph)}. EC {r.ec} dS/m — {describeEc(r.ec)}. EC đầu dò đất chưa đủ để kết luận độ mặn.</p></details>}
                    {uiMode === 'research' && (() => { const stored = roomStorageService.getMeasurements(garden.id).find(row => row.id === r.id); return stored ? <ResearchMeasurementDetails key={stored.id} record={stored} garden={garden} /> : null; })()}
                    <button
                      disabled={gardenHistoryReadings.some(reading=>reading.id===r.id)} onClick={() => handleDeleteRecord(r.id, `${r.dayStr} ${r.timeStr} - ${r.locationName}`)}
                      className="ml-auto inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-700 sm:ml-0"
                      title="Xóa bản ghi đo nhầm này"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}

          </div>
        ) : (
          /* MODE B: STREAMLINED DATA TABLE */
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-700 font-extrabold border-b border-slate-200">
                  <th className="py-2.5 px-3">Ngày & Buổi</th>
                  <th className="py-2.5 px-2">Vị trí</th>
                  <th className="py-2.5 px-2 text-center">pH</th>
                  <th className="py-2.5 px-2 text-center">EC</th>
                  <th className="py-2.5 px-2 text-center">Độ ẩm</th>
                  <th className="py-2.5 px-2 text-center">Nhiệt độ</th>
                  {(['N', 'P', 'K'] as const).map(key => <th key={key} className="py-2.5 px-2 text-center">{key}</th>)}
                  <th className="py-2.5 px-2 text-center">CRS</th>
                  <th className="py-2.5 px-2 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-semibold text-slate-800">
                {filteredSpotReadings.slice(0, visibleRecords).map((r) => {
                  const crsLevel = r.crs != null && Number.isFinite(r.crs) && r.crsVersion === CRS_RULE_VERSION
                    ? getCRSInfo(r.crs, r.ph, r.ec, r.moisture, r.temperature).level : null;
                  const isCustom = r.id.startsWith('custom-spot');
                  return (
                    <tr key={r.id} className={`transition-colors ${isCustom ? 'bg-emerald-50/50 hover:bg-emerald-100/60' : 'hover:bg-emerald-50/50'}`}>
                      <td className="py-2 px-3 font-bold text-slate-900 whitespace-nowrap">
                        {r.dayStr} ({r.sessionName})
                        {isCustom && <span className="ml-1 px-1 py-0.2 bg-emerald-600 text-white rounded text-[9px] font-extrabold">Mới</span>}
                      </td>
                      <td className="py-2 px-2 font-bold text-slate-800 whitespace-nowrap">
                        📍 {r.locationName}
                      </td>
                      <td className="py-2 px-2 text-center font-black text-emerald-800">
                        {r.ph}
                      </td>
                      <td className="py-2 px-2 text-center font-black text-amber-800">
                        {r.ec}
                      </td>
                      <td className="py-2 px-2 text-center font-black text-blue-800">
                        {r.moisture}%
                      </td>
                      <td className="py-2 px-2 text-center">{r.temperature}°C</td>
                      {(['n', 'p', 'k'] as const).map(key => <td key={key} className="py-2 px-2 text-center"><span>{typeof r[key] === 'number' && Number.isFinite(r[key]) && r[key]! >= 0 ? r[key] : 'Chưa có số liệu'}</span>{r[key] != null && <small className="block text-[10px] font-normal text-slate-500">{r.nutrientSources?.[key] === 'manual' ? 'Nhập tay' : r.nutrientSources?.[key] === 'sensor' ? 'Cảm biến · tham khảo' : 'Chưa ghi nguồn'}</small>}</td>)}
                      <td className="py-2 px-2 text-center font-black">
                        <span className={`px-1.5 py-0.5 rounded text-[11px] ${
                          crsLevel === 'high_risk' ? 'bg-red-100 text-red-800'
                            : crsLevel === 'warning' ? 'bg-orange-100 text-orange-800'
                              : crsLevel === 'caution' ? 'bg-yellow-100 text-yellow-800'
                                : crsLevel === 'safe' ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-100 text-slate-700'
                        }`}>
                          <PhIndexPanel garden={garden} reading={modelReading(r)} compact/>
                        </span>
                      </td>
                      <td className="py-2 px-2 text-center">
                        <button
                          disabled={gardenHistoryReadings.some(reading=>reading.id===r.id)} onClick={() => handleDeleteRecord(r.id, `${r.dayStr} ${r.timeStr} - ${r.locationName}`)}
                          className="p-1 text-slate-400 hover:text-red-600 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {filteredSpotReadings.length > visibleRecords && <button type="button" onClick={() => setVisibleRecords(count => count + 30)} className="min-h-12 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-base font-semibold text-emerald-800">Xem thêm số đo ({filteredSpotReadings.length - visibleRecords})</button>}
      {garden.id===TUAN_TUONG_GARDEN_ID && selectedTreeId==='all' && selectedDateFilter==='all' && datePreset==='all' && <GardenFieldSourcePanel gardenId={garden.id}/>}

      {/* ======================================================== */}
      {/* 🧠 MODAL: BÁO CÁO PHÂN TÍCH AI CHUYÊN SÂU ĐỢT ĐO NÀY */}
      {/* ======================================================== */}
      {showAiAnalysisModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-hidden shadow-2xl border border-emerald-500/30 flex flex-col animate-in fade-in zoom-in duration-200">

            {/* Modal Header */}
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-white p-4 text-slate-900 sm:p-5">
              <div className="flex items-center gap-3">
                <div className="shrink-0 rounded-xl bg-emerald-100 p-2.5 text-emerald-800">
                  <Sparkles className="w-6 h-6 animate-pulse" />
                </div>
                <div>
                  <h3 className="font-black text-base sm:text-lg flex items-center gap-2">
                    Báo cáo phân tích đất
                  </h3>
                  <p className="text-sm text-slate-600">
                    {garden.name} • {analysisSoil?.sampleCount ?? 0} mẫu dùng trong kết quả / {filteredSpotReadings.length} bản ghi đang lọc
                  </p>
                </div>
              </div>

              <button
                onClick={() => setShowAiAnalysisModal(false)}
                className="rounded-xl bg-slate-100 p-2 text-slate-700 transition-colors hover:bg-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Content Body */}
            <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 text-slate-800 text-xs">

              {isAnalyzingAi ? (
                <div className="py-12 flex flex-col items-center justify-center space-y-3">
                  <div className="w-10 h-10 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin motion-reduce:animate-none"></div>
                  <p role="status" className="font-extrabold text-sm text-slate-700">{ANALYSIS_STAGES[analysisStage]}</p>
                  <p className="text-xs text-slate-500">{analysisSoil?.sampleCount ?? 0} mẫu cùng cách ghi nhận · {garden.name}</p>
                  <div className="flex gap-1.5" aria-hidden="true">{ANALYSIS_STAGES.map((_, index) => <span key={index} className={`h-1.5 w-7 rounded-full transition-colors duration-300 ${index <= analysisStage ? 'bg-emerald-600' : 'bg-slate-200'}`} />)}</div>
                </div>
              ) : (
                <>
                  <SpeakSummaryButton scope={`history-analysis:${garden.id}`} text={aiAnalysisText || analysisSoil?.summary || 'Chưa có số đo hợp lệ để đọc tóm tắt.'} />
                  {/* Scope Summary Banner */}
                  <div className="p-3.5 bg-emerald-50 rounded-2xl border border-emerald-200 flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <span className="font-extrabold text-emerald-900 text-xs block">
                        📅 Phạm vi phân tích:
                      </span>
                      <span className="text-[11px] text-emerald-700 font-medium">
                        {useCustomDateRange
                          ? `Từ ngày ${fromDate} đến ${toDate}`
                          : selectedDateFilter === 'all'
                            ? 'Toàn bộ dữ liệu trong bộ lọc'
                            : `Ngày ${selectedDateFilter}`}
                        {selectedSessionFilter !== 'all' && ` • Buổi ${selectedSessionFilter}`}
                        {selectedSpotLocation !== 'all' && ` • Vị trí ${selectedSpotLocation}`}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="px-2.5 py-1 bg-emerald-700 text-white rounded-lg font-black text-[11px]">
                        CRS của mẫu gần nhất dùng trong báo cáo<PhIndexPanel garden={garden} reading={analysisReading} compact/>
                      </span>
                    </div>
                  </div>

                  {analysisSoil && <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-3">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{analysisSoil.hasData
                        ? `Đã phân tích ${analysisSoil.sampleCount} mẫu ${analysisSoil.dataKind === 'chưa rõ nguồn' ? 'chưa gắn nhãn phương pháp đo' : analysisSoil.dataKind}`
                        : 'Chưa có mẫu hợp lệ trong phạm vi đã chọn'}</p>
                      {analysisSoil.latestMeasuredAt && <p className="mt-1 text-xs text-slate-600">Bản ghi gần nhất: {new Date(analysisSoil.latestMeasuredAt).toLocaleString('vi-VN')}</p>}
                    </div>
                    {analysisSoil.current && <div className="grid grid-cols-2 gap-2 text-xs">
                      <span className="rounded-lg bg-white p-2">pH <strong>{analysisSoil.current.ph.toFixed(2)}</strong></span>
                      <span className="rounded-lg bg-white p-2">EC <strong>{analysisSoil.current.ec.toFixed(3)} dS/m</strong></span>
                      <span className="rounded-lg bg-white p-2">Ẩm <strong>{analysisSoil.current.moisture.toFixed(1)}%</strong></span>
                      <span className="rounded-lg bg-white p-2">CRS tính hiện tại <strong>{analysisSoil.phIndex?.analysis?.crsDisplay != null
                        ? analysisSoil.phIndex.analysis.crsDisplay.toLocaleString('vi-VN', {maximumFractionDigits:2})
                        : 'Chưa tính được — xem lý do ở trên'}</strong></span>
                    </div>}
                    <p className="text-xs leading-relaxed text-slate-700">{analysisSoil.dataKind === 'mô phỏng'
                      ? 'Đây là dữ liệu app tạo để minh họa cách phân tích, không phản ánh tình trạng đất hiện tại. Hãy chọn số đo thật đã lưu để đánh giá vườn.'
                      : analysisSoil.dataKind === 'chưa rõ nguồn'
                        ? 'App đã tính các chỉ số từ bản ghi này, nhưng chưa biết cách tạo số đo. Chỉ xem đây là mô tả; đối chiếu nhật ký trước khi quyết định xử lý.'
                        : displayText(analysisSoil.summary, uiMode)}</p>
                    <p className="text-[11px] text-slate-600">Loại {analysisSoil.excludedCount || 0} bản ghi lỗi hoặc trùng. Chỉ gộp mẫu cùng cách ghi nhận; xu hướng của một cây cần điểm CRS cùng phiên bản.</p>
                    {analysisSoil.sourceCounts && <p className="text-[11px] text-slate-600">Trong bộ lọc: {analysisSoil.sourceCounts.measured} mẫu thiết bị, {analysisSoil.sourceCounts.recorded} ghi chép hiện trường, {analysisSoil.sourceCounts.simulated} mô phỏng, {analysisSoil.sourceCounts.unknown} chưa gắn nhãn phương pháp đo.</p>}
                  </div>}
                  {aiAnalysisText ? (
                    <div className="p-3.5 bg-violet-50 rounded-2xl border border-violet-200 space-y-2">
                      <h4 className="font-extrabold text-violet-950 flex items-center gap-1.5 text-xs">
                        <Sparkles className="w-4 h-4 text-violet-700" />
                        <span>Đối chiếu dữ liệu và hướng xử lý</span>
                      </h4>
                      <p className="text-xs text-violet-800">{aiAnalysisNotice}</p>
                      <p className="whitespace-pre-wrap text-xs text-violet-950 leading-relaxed font-medium">
                        {aiAnalysisText.split(/(https?:\/\/[^\s]+)/g).map((part, index) => /^https?:\/\//.test(part)
                          ? <a key={index} href={part} target="_blank" rel="noopener noreferrer" className="underline break-all">{part}</a> : part)}
                      </p>
                      <p className="text-[10px] text-violet-700">
                        CRS (Dự đoán độ linh động Cadimi) là chỉ số ước tính từ pH. Xác nhận nồng độ Cadimi cần xét nghiệm phù hợp.
                      </p>
                    </div>
                  ) : (
                    <p className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-[11px] text-slate-600">
                      {aiAnalysisNotice || 'Chưa có báo cáo cho phạm vi đã chọn.'}
                    </p>
                  )}

                </>
              )}

            </div>

            {/* Modal Footer Actions */}
            <div className="p-3.5 sm:p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <button
                onClick={() => setShowAiAnalysisModal(false)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-xl text-xs font-extrabold transition-all"
              >
                Đóng
              </button>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    const text = aiAnalysisText || `📋 BÁO CÁO PHÂN TÍCH DỰ PHÒNG ĐẤT TRỒNG\n🏡 Vườn: ${garden.name}\n📊 Số mẫu đo: ${filteredSpotReadings.length}\n🧪 pH TB: ${stats.avgPh ?? 'Chưa có số liệu'}\n🧂 EC TB: ${stats.avgEc ?? 'Chưa có số liệu'} dS/m\n💧 Độ ẩm TB: ${stats.avgMoist == null ? 'Chưa có số liệu' : `${stats.avgMoist}%`}\n🛡️ Điểm CRS trung bình ${CRS_RULE_VERSION}: ${stats.avgCrs ?? 'chưa có mẫu'}/100 trên ${stats.crsSampleCount} mẫu\nChưa có hướng xử lý đủ căn cứ; cần đối chiếu loại cây, phương pháp đo và tài liệu chuyên môn.`;
                    navigator.clipboard.writeText(text);
                    setAiReportCopied(true);
                    setTimeout(() => setAiReportCopied(false), 2500);
                  }}
                  className="px-4 py-2 bg-[#176a4d] hover:bg-emerald-700 text-white rounded-xl text-xs font-black shadow-md flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  {aiReportCopied ? <Check className="w-4 h-4 text-amber-300" /> : <Copy className="w-4 h-4" />}
                  <span>{aiReportCopied ? 'Đã sao chép báo cáo!' : 'Sao chép báo cáo'}</span>
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

    </div>
  );
};
