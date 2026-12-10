import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Garden, RemediationTask } from '../types';
import { SpeakSummaryButton } from '../components/SpeakSummaryButton';
import { describePh, describeEc } from '../services/displayMode';
import { getDefaultRemediationTasks } from '../services/demoDataService';
import { evaluateReadingQuality } from '../utils/crsCalculator';
import { localStorageService } from '../services/localStorageService';
import { roomStorageService, TreeLocation } from '../services/roomStorageService';
import { LimeCalculatorPanel } from '../components/LimeCalculatorPanel';
import { 
  ShieldAlert, 
  CheckSquare, 
  Square, 
  RefreshCw, 
  AlertTriangle, 
  Hammer, 
  CheckCircle2, 
  ChevronRight, 
  ChevronLeft,
  TreeDeciduous, 
  Info,
  Droplet,
  Zap,
  TestTube,
  Plus,
  X,
  Sprout,
  Leaf,
  Sparkles,
  Layers
} from 'lucide-react';

interface RemediationTabProps {
  garden: Garden;
  gardens?: Garden[];
  onSelectGarden?: (gardenId: string) => void;
}

export type SoilStatusLevel = 'safe' | 'warning' | 'danger';

export interface SoilEvaluation {
  level: SoilStatusLevel;
  badgeLabel: string;
  badgeBg: string;
  badgeText: string;
  headline: string;
  actionTitle: string;
  actionSubtitle: string;
  isTreatmentRequired: boolean; // true = cần xử lý sự cố, false = cải tạo bồi dưỡng đất tốt lên
}

export function evaluateSoilLevel(ph: number, ec: number, moisture: number): SoilEvaluation {
  if (evaluateReadingQuality({ ph, ec, moisture }).isSuspectReading) return {
    level: 'warning', badgeLabel: 'Kiểm tra lại đầu đo', badgeBg: 'bg-purple-50 border-purple-400', badgeText: 'text-purple-950',
    headline: 'Số đo chạm biên hoặc tiếp xúc đất chưa tốt', actionTitle: 'Lau đầu kim và đo lại trước khi xử lý',
    actionSubtitle: 'Điểm thấp vẫn có thể đi kèm số đo cần kiểm tra. Lau sạch 4 kim, kiểm tra độ ẩm và tiếp xúc đất; ghi chú nếu đã làm ẩm đất trước khi đo lại.', isTreatmentRequired: true,
  };
  // Danger triggers
  if (ph < 5.2 || ec > 2.0 || moisture > 80) {
    return {
      level: 'danger',
      badgeLabel: 'Cần kiểm tra số đo 🔴',
      badgeBg: 'bg-red-50 border-red-200',
      badgeText: 'text-red-700',
      headline: 'Một số số đo ngoài dải quy tắc nội bộ',
      actionTitle: 'Xác minh số đo và tình trạng thực tế',
      actionSubtitle: 'Đây là ngưỡng sàng lọc tham khảo, chưa hiệu chuẩn bằng xét nghiệm Cd hoặc theo từng loại cây. Kiểm tra lại đầu dò, mẫu đất và hiện trạng trước khi xử lý.',
      isTreatmentRequired: true
    };
  }
  
  // Warning triggers
  if (ph < 5.8 || ec > 1.2 || moisture > 75 || moisture < 50) {
    return {
      level: 'warning',
      badgeLabel: 'Cần theo dõi thêm 🟡',
      badgeBg: 'bg-amber-50 border-amber-200',
      badgeText: 'text-amber-800',
      headline: 'Số đo cần được đối chiếu thêm',
      actionTitle: 'Theo dõi điều kiện đất',
      actionSubtitle: 'Xác nhận lại cách đo và đối chiếu khuyến cáo cho đúng cây, loại đất. Chưa dùng CRS để quyết định bón vôi hay kết luận nguy cơ Cd.',
      isTreatmentRequired: true
    };
  }

  // Safe / Optimal triggers
  return {
    level: 'safe',
    badgeLabel: 'Trong dải CRS tham khảo 🟢',
    badgeBg: 'bg-emerald-50 border-emerald-200',
    badgeText: 'text-[#176a4d]',
    headline: 'Các số đo nằm trong dải CRS hiện tại',
    actionTitle: 'Tiếp tục theo dõi vườn',
    actionSubtitle: 'CRS thấp không chứng minh đất, rễ hoặc nông sản không có Cd. Chỉ số này chưa được kiểm chứng bằng mẫu xét nghiệm.',
    isTreatmentRequired: false
  };
}

export const RemediationTab: React.FC<RemediationTabProps> = ({ garden, gardens = [], onSelectGarden }) => {
  const [tasks, setTasks] = useState<RemediationTask[]>([]);
  const [selectedSpotId, setSelectedSpotId] = useState<string>('all'); // 'all' or tree spot id
  const [treeList, setTreeList] = useState<TreeLocation[]>([]);
  
  // Quick filter for trees: 'all' | 'safe' | 'warning' | 'danger'
  const [treeFilter, setTreeFilter] = useState<'all' | 'safe' | 'warning' | 'danger'>('all');

  // Modal to add new tree directly in this tab
  const [isAddTreeModalOpen, setIsAddTreeModalOpen] = useState(false);
  const [newTreeName, setNewTreeName] = useState('');
  const [newTreeVariety, setNewTreeVariety] = useState('Sầu riêng Ri6');
  const [newTreeLocation, setNewTreeLocation] = useState('Góc 1 (Đầu liếp - Trái)');
  const [newTreePh, setNewTreePh] = useState(6.2);
  const [newTreeEc, setNewTreeEc] = useState(0.25);
  const [newTreeMoisture, setNewTreeMoisture] = useState(68);

  // Lime & Organic calculator parameters
  const [showFaqGuide, setShowFaqGuide] = useState<boolean>(false);
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);

  // Ref for horizontal tree carousel scrolling
  const carouselRef = useRef<HTMLDivElement>(null);

  // Load trees for current garden
  const loadGardenTrees = () => {
    const list = roomStorageService.getTreeLocations(garden.id);
    setTreeList(list);
  };

  useEffect(() => {
    loadGardenTrees();
    if (garden.area) {
    }
    setSelectedSpotId('all');
  }, [garden.id, garden.area]);

  // Dynamic Garden Averages computed from all trees
  const gardenStats = useMemo(() => {
    if (!treeList || treeList.length === 0) {
      return {
        avgPh: garden.ph || 6.3,
        avgEc: garden.ec || 0.22,
        avgMoisture: garden.moisture || 70,
        avgTemp: garden.temperature || 28.0,
        minPh: garden.ph || 6.3,
        maxPh: garden.ph || 6.3,
        lowestTreeName: 'Chưa có',
        highestTreeName: 'Chưa có',
        totalTrees: 0
      };
    }

    const phs = treeList.map(t => t.lastPh ?? garden.ph ?? 6.3);
    const ecs = treeList.map(t => t.lastEc ?? garden.ec ?? 0.22);
    const moists = treeList.map(t => t.lastMoisture ?? garden.moisture ?? 70);
    const temps = treeList.map(t => t.lastTemp ?? garden.temperature ?? 28.0);

    const avgPh = phs.reduce((a, b) => a + b, 0) / phs.length;
    const avgEc = ecs.reduce((a, b) => a + b, 0) / ecs.length;
    const avgMoisture = moists.reduce((a, b) => a + b, 0) / moists.length;
    const avgTemp = temps.reduce((a, b) => a + b, 0) / temps.length;

    let lowestTree = treeList[0];
    let highestTree = treeList[0];
    treeList.forEach(t => {
      const p = t.lastPh ?? garden.ph ?? 6.3;
      if (p < (lowestTree.lastPh ?? garden.ph ?? 6.3)) lowestTree = t;
      if (p > (highestTree.lastPh ?? garden.ph ?? 6.3)) highestTree = t;
    });

    return {
      avgPh,
      avgEc,
      avgMoisture,
      avgTemp,
      minPh: Math.min(...phs),
      maxPh: Math.max(...phs),
      lowestTreeName: lowestTree?.name || 'Cây thấp nhất',
      highestTreeName: highestTree?.name || 'Cây cao nhất',
      totalTrees: treeList.length
    };
  }, [treeList, garden]);

  // Determine current active target measurement (whole garden or specific tree)
  const currentTree = useMemo(() => {
    return treeList.find((t) => t.id === selectedSpotId);
  }, [treeList, selectedSpotId]);

  const activePh = currentTree ? (currentTree.lastPh ?? garden.ph) : gardenStats.avgPh;
  const activeEc = currentTree ? (currentTree.lastEc ?? garden.ec) : gardenStats.avgEc;
  const activeMoisture = currentTree ? (currentTree.lastMoisture ?? garden.moisture) : gardenStats.avgMoisture;
  const activeTemp = currentTree ? (currentTree.lastTemp ?? garden.temperature) : gardenStats.avgTemp;
  const activeLocationName = currentTree ? currentTree.name : `Toàn bộ ${garden.name} (Trung bình ${gardenStats.totalTrees} cây)`;

  // Evaluate soil condition for current active target
  const currentEvaluation = useMemo(() => {
    return evaluateSoilLevel(activePh, activeEc, activeMoisture);
  }, [activePh, activeEc, activeMoisture]);


  // Generate tasks based on evaluated level and specific measurements
  const generateTailoredTasks = (level: SoilStatusLevel, ph: number, ec: number, moist: number, targetName: string): RemediationTask[] => {
    if (evaluateReadingQuality({ ph, ec, moisture: moist }).isSuspectReading) return [{ id: 'recheck-suspect-sensor', title: `Kiểm tra và đo lại tại ${targetName}`,
      period: 'immediate', costTier: 'low', completed: false, category: 'general', description: 'Lau sạch 4 kim, kiểm tra tiếp xúc đất và đo lại cùng vị trí. Chưa dùng số đo đang bị nghi ngờ để chọn phân, tưới hay xử lý.', impact: 'Xác minh số đo trước khi ra quyết định.' }];
    if (level === 'safe') {
      return [
        {
          id: 'safe-organic-humic',
          title: `Bồi đắp phân chuồng ủ hoai & Humic nuôi dưỡng đất tại ${targetName}`,
          period: 'short_term',
          costTier: 'medium',
          completed: false,
          category: 'general',
          description: `Các số đo pH ${ph.toFixed(1)} và EC ${ec.toFixed(2)} dS/m nằm trong dải CRS thấp. Điều này không xác nhận Cd; chăm sóc đất cần theo nhu cầu cây và kết quả phân tích phù hợp.`,
          impact: 'Nuôi dưỡng - Giúp tăng mật độ vi sinh vật có lợi và kích thích sinh trưởng rễ tự nhiên.'
        },
        {
          id: 'safe-grass-mulch',
          title: `Giữ thảm cỏ sinh học / rơm rạ mục che phủ bề mặt mo gốc`,
          period: 'immediate',
          costTier: 'low',
          completed: false,
          category: 'moisture',
          description: `Giữ lớp cỏ thực vật họ đậu hoặc rơm rạ mục cách cổ rễ 20cm để duy trì độ ẩm 60-70%, chống bức xạ nắng gắt làm nung nóng tầng rễ và chống xói mòn rửa trôi đất màu.`,
          impact: 'Bền vững - Ổn định nhiệt độ tầng rễ quanh ngưỡng lý tưởng 26°C - 28°C.'
        },
        {
          id: 'safe-trichoderma',
          title: `Tưới chế phẩm vi sinh Trichoderma & EM định kỳ 20 ngày/lần`,
          period: 'short_term',
          costTier: 'low',
          completed: false,
          category: 'general',
          description: `Bổ sung bào tử nấm đối kháng Trichoderma nhằm cạnh tranh tiêu diệt nấm Phytophthora gây thối rễ xì mủ, đồng thời hỗ trợ phân giải các khoáng chất lân khó tan trong đất.`,
          impact: 'Phòng ngừa - Tạo hàng rào sinh học bảo vệ rễ cây khỏe mạnh tự nhiên.'
        },
        {
          id: 'safe-water-monitor',
          title: `Kiểm tra độ mặn nguồn nước sông/mương trước mỗi cữ tưới`,
          period: 'long_term',
          costTier: 'low',
          completed: false,
          category: 'ec',
          description: `Chỉ bơm nước ngọt vào mương vườn khi độ mặn nước đo dưới 0.5‰ để bảo toàn vùng đất không bị nhiễm mặn bất ngờ trong mùa khô.`,
          impact: 'Bảo vệ - Duy trì ổn định độ phì nhiêu của vùng đất trong suốt vụ mùa.'
        }
      ];
    }

    if (level === 'warning') {
      return [
        {
          id: 'warn-ph-adjust',
          title: `Bón lót vôi nông nghiệp nâng nhẹ pH tại ${targetName}`,
          period: 'immediate',
          costTier: 'low',
          completed: false,
          category: 'ph',
          description: `pH hiện tại ${ph.toFixed(1)} nằm trong dải cần đối chiếu. Xác nhận bằng mẫu đất đại diện và khuyến cáo riêng cho loại cây trước khi quyết định có cần bón vôi hay không.`,
          impact: 'Kiểm tra - CRS không xác định nhu cầu hay liều lượng vôi.'
        },
        {
          id: 'warn-aeration',
          title: `Xới nhẹ tạo độ thông thoáng mo và kiểm tra độ ẩm`,
          period: 'immediate',
          costTier: 'low',
          completed: false,
          category: 'moisture',
          description: `Xới nhẹ bề mặt mo đất sâu 3-5cm ngoài mép tán lá để tăng lưu thông oxy cho đất, giúp rễ hô hấp tốt và tránh ứ đọng khí độc ngạt rễ.`,
          impact: 'Phục hồi - Cung cấp oxy hòa tan cho tầng rễ hô hấp.'
        },
        {
          id: 'warn-humic-boost',
          title: `Bổ sung Axit Humic + Fulvic kích thích bung rễ non`,
          period: 'short_term',
          costTier: 'medium',
          completed: false,
          category: 'general',
          description: `Tưới gốc chế phẩm Humic kết hợp vi lượng để giải tỏa áp lực cho rễ tơ và tăng khả năng trao đổi ion CEC của hạt keo đất.`,
          impact: 'Tăng cường - Phục hồi hệ thống lông hút của rễ.'
        },
        {
          id: 'warn-recheck',
          title: `Đo lại cảm biến sau 48 - 72 giờ`,
          period: 'short_term',
          costTier: 'low',
          completed: false,
          category: 'general',
          description: `Đo lặp cùng phương pháp, vị trí và độ sâu để xác nhận số đo pH/độ ẩm; không dùng lần đo này làm bằng chứng Cd đã giảm.`,
          impact: 'Kiểm tra chất lượng số đo.'
        }
      ];
    }

    // Danger level
    const dangerTasks: RemediationTask[] = [];
    if (ph < 5.2) {
      dangerTasks.push({
        id: 'danger-lime-shock',
        title: `Xác minh pH thấp (${ph.toFixed(1)}) tại ${targetName}`,
        period: 'immediate',
        costTier: 'medium',
        completed: false,
        category: 'ph',
        description: `Xác nhận pH bằng mẫu đại diện và kiểm tra đúng phương pháp. Chưa thể kết luận có Cd hoặc chọn liều vôi từ CRS; căn cứ vào phân tích đất và hướng dẫn phù hợp với cây.`,
        impact: 'Sàng lọc - Không khẳng định Cd hay hiệu quả xử lý.'
      });
    }

    if (ec > 2.0) {
      dangerTasks.push({
        id: 'danger-ec-flush',
        title: `Đối chiếu EC cao (${ec.toFixed(2)} dS/m)`,
        period: 'immediate',
        costTier: 'low',
        completed: false,
        category: 'ec',
        description: `Kiểm tra lại phép đo và xác định mẫu là đất hay nước tưới. EC không xác định riêng muối, phân bón hay Cd; chưa xả nước hoặc dừng phân chỉ dựa trên CRS.`,
        impact: 'Xác minh phương pháp đo và nguồn nước.'
      });
    }

    if (moist > 78) {
      dangerTasks.push({
        id: 'danger-drainage',
        title: `Kiểm tra độ ẩm và thoát nước (${moist.toFixed(0)}%)`,
        period: 'immediate',
        costTier: 'low',
        completed: false,
        category: 'moisture',
        description: `Đầu dò báo độ ẩm cao theo ngưỡng nội bộ. Đối chiếu với đất thực tế, vị trí đầu dò và tình trạng nước đọng; chỉ thay đổi thoát nước theo nhu cầu của cây và hiện trạng vườn.`,
        impact: 'Xác minh độ ẩm; chưa phải chẩn đoán bệnh rễ hoặc Cd.'
      });
    }

    dangerTasks.push({
      id: 'danger-detox',
      title: `Ghi nhận các yếu tố cần kiểm tra thêm`,
      period: 'short_term',
      costTier: 'medium',
      completed: false,
      category: 'general',
      description: `Lưu lại pH, EC, độ ẩm, phương pháp và vị trí lấy mẫu; kiểm tra riêng đất, nước tưới và vật tư đầu vào nếu đang đánh giá nguy cơ Cd. CRS không chọn biện pháp xử lý Cd.`,
      impact: 'Theo dõi - Chuẩn bị hồ sơ để đối chiếu khi có kết quả phân tích.'
    });

    return dangerTasks;
  };

  // Sync tasks when target changes
  useEffect(() => {
    const taskStorageKey = selectedSpotId !== 'all' ? `${garden.id}_${selectedSpotId}` : garden.id;
    const stored = localStorageService.getTasks(taskStorageKey);
    if (evaluateReadingQuality({ ph: activePh, ec: activeEc, moisture: activeMoisture }).isSuspectReading) {
      setTasks(generateTailoredTasks(currentEvaluation.level, activePh, activeEc, activeMoisture, activeLocationName));
      return; // Keep the previous saved plan intact until a valid measurement is available.
    }
    if (stored && stored.length > 0) {
      setTasks(stored);
    } else {
      const generated = generateTailoredTasks(
        currentEvaluation.level,
        activePh,
        activeEc,
        activeMoisture,
        activeLocationName
      );
      setTasks(generated);
      localStorageService.saveTasks(generated, taskStorageKey);
    }
  }, [garden.id, selectedSpotId, activePh, activeEc, activeMoisture, currentEvaluation.level, activeLocationName]);

  const toggleTask = (taskId: string) => {
    if (taskId === 'recheck-suspect-sensor') return; // This check clears by measuring again, not by overwriting the saved care plan.
    const taskStorageKey = selectedSpotId !== 'all' ? `${garden.id}_${selectedSpotId}` : garden.id;
    const updated = tasks.map(t => {
      if (t.id === taskId) {
        const nextCompleted = !t.completed;
        return {
          ...t,
          completed: nextCompleted,
          completedAt: nextCompleted ? new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) + ' hôm nay' : undefined
        };
      }
      return t;
    });
    setTasks(updated);
    localStorageService.saveTasks(updated, taskStorageKey);
  };

  const resetTasksToRecommended = () => {
    const taskStorageKey = selectedSpotId !== 'all' ? `${garden.id}_${selectedSpotId}` : garden.id;
    const generated = generateTailoredTasks(
      currentEvaluation.level,
      activePh,
      activeEc,
      activeMoisture,
      activeLocationName
    );
    setTasks(generated);
    localStorageService.saveTasks(generated, taskStorageKey);
  };

  // Horizontal scroll helpers
  const scrollCarousel = (direction: 'left' | 'right') => {
    if (!carouselRef.current) return;
    const scrollAmount = 260;
    carouselRef.current.scrollBy({
      left: direction === 'left' ? -scrollAmount : scrollAmount,
      behavior: 'smooth'
    });
  };

  // Filtered tree list according to selected filter
  const filteredTrees = useMemo(() => {
    if (treeFilter === 'all') return treeList;
    return treeList.filter(t => {
      const ph = t.lastPh ?? garden.ph;
      const ec = t.lastEc ?? garden.ec;
      const moist = t.lastMoisture ?? garden.moisture;
      const ev = evaluateSoilLevel(ph, ec, moist);
      return ev.level === treeFilter;
    });
  }, [treeList, treeFilter, garden.ph, garden.ec, garden.moisture]);

  // Statistics for badges
  const treeStats = useMemo(() => {
    let safeCount = 0;
    let warningCount = 0;
    let dangerCount = 0;

    treeList.forEach(t => {
      const ph = t.lastPh ?? garden.ph;
      const ec = t.lastEc ?? garden.ec;
      const moist = t.lastMoisture ?? garden.moisture;
      const ev = evaluateSoilLevel(ph, ec, moist);
      if (ev.level === 'safe') safeCount++;
      else if (ev.level === 'warning') warningCount++;
      else dangerCount++;
    });

    return { safeCount, warningCount, dangerCount, total: treeList.length };
  }, [treeList, garden.ph, garden.ec, garden.moisture]);

  // Add tree handler
  const handleAddNewTree = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTreeName.trim()) return;

    const newTreeId = `tree-${garden.id}-${Date.now()}`;
    const newTreeObj: TreeLocation = {
      id: newTreeId,
      gardenId: garden.id,
      spotNumber: treeList.length + 1,
      name: newTreeName.trim(),
      variety: newTreeVariety,
      treeAge: 10,
      height: 7.0,
      canopyWidth: 6.0,
      landmarkLocation: newTreeLocation,
      lastPh: newTreePh,
      lastEc: newTreeEc,
      lastMoisture: newTreeMoisture,
      lastTemp: 28.0,
      lastCrs: 25,
      lastMeasuredAt: Date.now(),
      notes: 'Thêm mới từ tab Xử Lý'
    };

    const allTrees = roomStorageService.getTreeLocations();
    const updatedAll = [...allTrees, newTreeObj];
    roomStorageService.saveTreeLocations(updatedAll);
    
    // Refresh local state & select new tree
    loadGardenTrees();
    setSelectedSpotId(newTreeId);
    setIsAddTreeModalOpen(false);
    setNewTreeName('');
  };

  return (
    <div className="cdg-remediation mx-auto w-full max-w-4xl space-y-3 overflow-x-hidden px-2 py-3 pb-24 sm:px-4 sm:py-5">
      <SpeakSummaryButton scope={`remediation:${garden.id}:${selectedSpotId}`} text={`${activeLocationName}. Độ chua pH ${activePh.toFixed(2)}, ${describePh(activePh)}. Chỉ số muối hòa tan EC ${activeEc.toFixed(2)} dS trên mét, ${describeEc(activeEc)}. Độ ẩm ${activeMoisture.toFixed(1)} phần trăm. ${currentEvaluation.actionTitle}. ${currentEvaluation.actionSubtitle}. Số đo cần được kiểm tra tại gốc trước khi xử lý. Chưa thể kết luận có cadimi từ các số này.`} />
      
      {/* 1. GARDEN SELECTOR & LOCATION HEADER */}
      <div className="space-y-3 rounded-2xl border border-[#dce8df] bg-white p-3 sm:p-5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-800">
            <Hammer className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold leading-tight text-slate-900">Hướng xử lý đất</h2>
            <p className="mt-0.5 truncate text-sm text-slate-600">{garden.name}</p>
          </div>
        </div>
        <div className="flex min-w-0 items-center gap-2">
          {gardens.length > 1 && onSelectGarden ? (
            <label className="min-w-0 flex-1">
              <span className="sr-only">Chọn vườn cần xem</span>
              <select value={garden.id} onChange={(e) => onSelectGarden(e.target.value)}
                className="h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-emerald-900 focus:border-emerald-600 focus:outline-none">
                {gardens.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </label>
          ) : <p className="min-w-0 flex-1 truncate text-sm text-slate-600">{garden.crop || 'Cây trồng'} · {garden.province}</p>}
          <button onClick={resetTasksToRecommended} aria-label="Cập nhật gợi ý theo số đo hiện có"
            className="flex h-11 shrink-0 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-emerald-800">
            <RefreshCw className="h-4 w-4" /><span className="hidden sm:inline">Cập nhật</span>
          </button>
        </div>

        {/* ========================================================= */}
        {/* 2. ENHANCED TREE SELECTOR WITH HORIZONTAL SLIDER BAR       */}
        {/* ========================================================= */}
        <div className="space-y-3">
          <div className="rounded-xl bg-[#f3f8f5] p-3">
            <p className="text-xs font-medium text-slate-600">Đang xem</p>
            <strong className="mt-0.5 block text-base font-semibold leading-snug text-emerald-900">
              {currentTree ? currentTree.name : 'Toàn vườn'}
            </strong>
            <span className={`mt-2 inline-flex rounded-lg border px-2.5 py-1 text-xs font-semibold ${currentEvaluation.badgeBg} ${currentEvaluation.badgeText}`}>
              {currentEvaluation.badgeLabel}
            </span>
          </div>

            {/* Quick Filter Pills + Add Tree Button */}
            <div className="flex w-full items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <button
                onClick={() => setTreeFilter('all')}
                  className={`min-h-11 shrink-0 rounded-xl px-3 py-2 text-sm font-semibold transition-colors ${
                    treeFilter === 'all' 
                    ? 'bg-emerald-800 text-white' 
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                Tất cả ({treeStats.total})
              </button>
              <button
                onClick={() => setTreeFilter('safe')}
                className={`min-h-11 shrink-0 rounded-xl px-3 py-2 text-sm font-semibold transition-colors flex items-center gap-1 ${
                  treeFilter === 'safe' 
                    ? 'bg-emerald-700 text-white' 
                    : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
                }`}
              >
                <span>CRS thấp</span>
                <span>({treeStats.safeCount})</span>
              </button>
              {treeStats.warningCount > 0 && (
                <button
                  onClick={() => setTreeFilter('warning')}
                  className={`min-h-11 shrink-0 rounded-xl px-3 py-2 text-sm font-semibold transition-colors flex items-center gap-1 ${
                    treeFilter === 'warning' 
                      ? 'bg-amber-500 text-slate-950 font-black' 
                      : 'bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200'
                  }`}
                >
                  <span>Theo dõi</span>
                  <span>({treeStats.warningCount})</span>
                </button>
              )}
              {treeStats.dangerCount > 0 && (
                <button
                  onClick={() => setTreeFilter('danger')}
                  className={`min-h-11 shrink-0 rounded-xl px-3 py-2 text-sm font-semibold transition-colors flex items-center gap-1 ${
                    treeFilter === 'danger' 
                      ? 'bg-red-600 text-white' 
                      : 'bg-red-50 text-red-700 hover:bg-red-100 border border-red-200'
                  }`}
                >
                  <span>Cần kiểm tra</span>
                  <span>({treeStats.dangerCount})</span>
                </button>
              )}

              <button
                onClick={() => setIsAddTreeModalOpen(true)}
                className="min-h-11 shrink-0 rounded-xl bg-emerald-700 px-3 py-2 text-sm font-semibold text-white flex items-center gap-1 transition-colors hover:bg-emerald-800"
                title="Thêm cây sầu riêng mới vào vườn này"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm cây</span>
              </button>
            </div>
          {/* Carousel Slider Wrapper with Left/Right arrows */}
          <div className="relative group">
            {/* Left Scroll Arrow */}
            <button
              onClick={() => scrollCarousel('left')}
              className="absolute -left-2 top-1/2 z-10 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-md sm:flex"
              aria-label="Cuộn sang trái"
              title="Cuộn sang trái"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            {/* Scrollable Track Container */}
            <div
              ref={carouselRef}
              className="flex items-stretch gap-2 overflow-x-auto py-1 scroll-smooth snap-x snap-mandatory select-none"
              style={{
                scrollbarWidth: 'thin',
                scrollbarColor: '#176a4d #e2e8f0'
              }}
            >
              {/* Option 1: Whole Garden */}
              <button
                onClick={() => setSelectedSpotId('all')}
                aria-pressed={selectedSpotId === 'all'}
                className={`min-w-[170px] sm:min-w-[220px] max-w-[220px] p-3 rounded-xl shrink-0 transition-colors text-left flex flex-col justify-between border snap-start ${
                  selectedSpotId === 'all'
                    ? 'bg-emerald-50 text-slate-900 border-emerald-600 shadow-sm'
                    : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="truncate text-sm font-semibold">Toàn vườn</span>
                  <span className="shrink-0 rounded-md bg-white/80 px-1.5 py-0.5 text-xs text-emerald-800">{gardenStats.totalTrees} cây</span>
                </div>
                <div className="mt-2 grid grid-cols-3 gap-1 text-xs text-slate-700">
                  <span>pH<br /><b>{gardenStats.avgPh.toFixed(1)}</b></span>
                  <span>EC<br /><b>{gardenStats.avgEc.toFixed(2)}</b></span>
                  <span>Ẩm<br /><b>{Math.round(gardenStats.avgMoisture)}%</b></span>
                </div>
              </button>

              {/* Individual Trees */}
              {filteredTrees.map((t) => {
                const isSel = t.id === selectedSpotId;
                const ph = t.lastPh ?? garden.ph;
                const ec = t.lastEc ?? garden.ec;
                const moist = t.lastMoisture ?? garden.moisture;
                const ev = evaluateSoilLevel(ph, ec, moist);

                return (
                  <button
                    key={t.id}
                    onClick={() => setSelectedSpotId(t.id)}
                    aria-pressed={isSel}
                    className={`min-w-[165px] sm:min-w-[200px] max-w-[200px] p-3 rounded-xl shrink-0 transition-colors text-left flex flex-col justify-between border snap-start ${
                      isSel
                        ? 'bg-emerald-50 text-slate-900 border-emerald-600 shadow-sm'
                        : 'bg-white hover:bg-slate-50 text-slate-800 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <TreeDeciduous className="h-4 w-4 shrink-0 text-emerald-700" />
                        <span className="truncate text-sm font-semibold">{t.name}</span>
                      </div>
                      <span className={`shrink-0 text-xs font-medium px-1.5 py-0.5 rounded-md ${
                        ev.level === 'safe'
                          ? 'bg-emerald-100 text-emerald-800'
                          : ev.level === 'warning'
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-red-100 text-red-800'
                      }`}>
                        {ev.level === 'safe' ? 'CRS thấp' : ev.level === 'warning' ? 'Theo dõi' : 'Kiểm tra'}
                      </span>
                    </div>

                    <div className="mt-2 grid grid-cols-3 gap-1 text-xs text-slate-600">
                      <span>pH<br /><b>{ph.toFixed(1)}</b></span>
                      <span>EC<br /><b>{ec.toFixed(2)}</b></span>
                      <span>Ẩm<br /><b>{Math.round(moist)}%</b></span>
                    </div>
                  </button>
                );
              })}

            </div>
            <p className="mt-1 text-xs text-slate-500">Chạm để chọn cây · vuốt ngang để xem thêm</p>

            {/* Right Scroll Arrow */}
            <button
              onClick={() => scrollCarousel('right')}
              className="absolute -right-2 top-1/2 z-10 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-md sm:flex"
              aria-label="Cuộn sang phải"
              title="Cuộn sang phải"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* 3. STEP 1 & 2: PHÂN TÍCH HIỆN TRẠNG & ĐÁNH GIÁ MỨC ĐỘ    */}
      {/* ========================================================= */}
      <div className={`space-y-4 rounded-2xl border bg-white p-3 sm:p-5 ${
        currentEvaluation.level === 'danger'
          ? 'border-red-200'
          : currentEvaluation.level === 'warning'
          ? 'border-amber-200'
          : 'border-emerald-200'
      }`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className={`p-2 rounded-xl ${
              currentEvaluation.level === 'danger'
                ? 'bg-red-100 text-red-700'
                : currentEvaluation.level === 'warning'
                ? 'bg-amber-100 text-amber-800'
                : 'bg-emerald-100 text-[#176a4d]'
            }`}>
              {currentEvaluation.level === 'safe' ? (
                <Sprout className="w-5 h-5" />
              ) : currentEvaluation.level === 'warning' ? (
                <AlertTriangle className="w-5 h-5" />
              ) : (
                <ShieldAlert className="w-5 h-5" />
              )}
            </div>
            <div>
              <span className="text-sm font-semibold text-slate-600">
                Số đo và đánh giá điều kiện đất
              </span>
              <h3 className="mt-1 text-lg font-semibold leading-snug text-slate-900">
                {currentEvaluation.headline}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <span className={`text-xs font-black px-3 py-1 rounded-full border ${currentEvaluation.badgeBg} ${currentEvaluation.badgeText}`}>
              {currentEvaluation.badgeLabel}
            </span>
            <span className="text-xs font-black px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
              CRS pH: chưa có số liệu
            </span>
          </div>
        </div>

        {/* 4 Sensor summary pills */}
        <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <span className="flex items-center gap-1 text-sm font-medium text-slate-600">
              <TestTube className="w-3.5 h-3.5 text-emerald-700" /> Độ chua pH
            </span>
            <p className="mt-1 text-xl font-semibold text-slate-900">
              {activePh.toFixed(2).replace('.', ',')}
            </p>
            <span className="text-xs leading-snug text-slate-600">
              {activePh < 5.5 ? 'Dưới mốc CRS 5,5' : 'Đối chiếu theo cây'}
            </span>
          </div>

          <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <span className="flex items-center gap-1 text-sm font-medium text-slate-600">
              <Zap className="w-3.5 h-3.5 text-emerald-700" /> Độ mặn EC
            </span>
            <p className="mt-1 text-xl font-semibold text-slate-900">
              {activeEc.toFixed(2).replace('.', ',')} <span className="text-xs font-normal">dS/m</span>
            </p>
            <span className="text-xs leading-snug text-slate-600">
              {activeEc > 2.5 ? 'Kiểm tra lại EC' : 'Theo dõi phép đo'}
            </span>
          </div>

          <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <span className="flex items-center gap-1 text-sm font-medium text-slate-600">
              <Droplet className="w-3.5 h-3.5 text-emerald-700" /> Độ ẩm đất
            </span>
            <p className="mt-1 text-xl font-semibold text-slate-900">
              {activeMoisture.toFixed(1).replace('.', ',')}%
            </p>
            <span className="text-xs leading-snug text-slate-600">
              {activeMoisture > 80 ? 'Kiểm tra nước đọng' : 'Đối chiếu thực địa'}
            </span>
          </div>

          <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <span className="flex items-center gap-1 text-sm font-medium text-slate-600">
              Nhiệt độ đất
            </span>
            <p className="mt-1 text-xl font-semibold text-slate-900">
              {activeTemp.toFixed(1).replace('.', ',')}°C
            </p>
            <span className="text-xs leading-snug text-slate-600">Theo dõi lúc đo</span>
          </div>
        </div>

        <p className={`rounded-xl p-3 font-bold ${currentEvaluation.level === 'danger' ? 'bg-red-800 text-white' : currentEvaluation.level === 'warning' ? 'bg-amber-100 text-amber-950' : 'bg-slate-100 text-slate-900'}`}>{currentEvaluation.actionTitle}</p>
        <p className="text-xs text-slate-600">Kiểm tra số đo trước khi xử lý · chưa tính liều vôi.</p>
        <details className="cdg-disclosure"><summary>Vì sao &amp; cách đối chiếu</summary>
        {/* Evaluation Explanation Banner */}
        <div className={`p-3.5 sm:p-4 rounded-2xl border flex items-start gap-3 text-xs leading-relaxed ${
          currentEvaluation.level === 'safe'
            ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
            : currentEvaluation.level === 'warning'
            ? 'bg-amber-50/70 border-amber-200 text-amber-950'
            : 'bg-red-50/70 border-red-200 text-red-950'
        }`}>
          {currentEvaluation.level === 'safe' ? (
            <Sparkles className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          ) : currentEvaluation.level === 'warning' ? (
            <Info className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          ) : (
            <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          )}
          <div className="space-y-1 flex-1">
            <p className="font-extrabold text-sm">
              {currentEvaluation.actionSubtitle}
            </p>
            <p className="font-medium opacity-90">
              {currentEvaluation.level === 'safe' ? (
                <span>
                  💡 <strong>Giới hạn CRS:</strong> Ở pH {activePh.toFixed(1)} và EC {activeEc.toFixed(2)} dS/m, điểm chỉ nằm trong dải thấp của quy tắc nội bộ. Chưa có xét nghiệm Cd nên không thể kết luận đất hoặc rễ an toàn về Cd. Không dùng CRS làm căn cứ tính liều vôi.
                </span>
              ) : currentEvaluation.level === 'warning' ? (
                <span>
                  <strong>Bước tiếp theo:</strong> Đo lại đúng vị trí và độ sâu, rồi đối chiếu tình trạng cây trước khi chọn cách xử lý.
                </span>
              ) : (
                <span>
                  <strong>Bước tiếp theo:</strong> Kiểm tra lại chỉ số và quan sát rễ, lá, nước tưới. Chỉ quyết định xử lý khi đã xác nhận hiện trạng.
                </span>
              )}
            </p>
          </div>
        </div>

        </details>

        {/* Educational note: Toàn Vườn vs Từng Cây & Thang đo */}
        <div className="pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setShowFaqGuide(!showFaqGuide)}
            className="w-full text-left text-xs font-bold text-emerald-800 hover:text-emerald-950 flex items-center justify-between py-1 px-2 rounded-xl hover:bg-emerald-50/80 transition-all cursor-pointer"
          >
            <span className="flex items-center gap-1.5">
              <span>❓</span>
              <span>Vì sao cần chọn đúng cây?</span>
            </span>
            <span className="text-xs text-emerald-700 font-bold">{showFaqGuide ? '▲ Thu gọn' : '▼ Xem chi tiết'}</span>
          </button>

          {showFaqGuide && (
            <div className="mt-2.5 p-3.5 bg-slate-50 border border-emerald-200 rounded-2xl text-xs space-y-2 text-slate-800 animate-in fade-in">
              <div className="flex items-start gap-2">
                <span className="text-base">1️⃣</span>
                <div>
                  <p className="font-black text-slate-900">"Toàn Vườn" là giá trị TRUNG BÌNH CỘNG của {gardenStats.totalTrees} cây đo được:</p>
                  <p className="text-slate-600 mt-0.5 leading-relaxed">
                    Chỉ số toàn vườn (pH TB {gardenStats.avgPh.toFixed(1)}, EC TB {gardenStats.avgEc.toFixed(2)}) phản ánh sức khỏe tổng thể của mảnh vườn, giúp bà con lên kế hoạch tưới nước và bón phân hữu cơ định kỳ chung.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2">
                <span className="text-base">2️⃣</span>
                <div>
                  <p className="font-black text-slate-900">Tại sao thang đo sinh lý chuẩn là pH 5.8 – 6.5?</p>
                  <p className="text-slate-600 mt-0.5 leading-relaxed">
                    Ngưỡng pH trong CRS là quy tắc sàng lọc nội bộ, không phải ngưỡng Cd hay khuyến cáo dùng chung cho mọi vườn. pH thấp không xác nhận Cd; cần đối chiếu loại đất, cây và phép đo trước khi chọn biện pháp.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2">
                <span className="text-base">3️⃣</span>
                <div>
                  <p className="font-black text-slate-900">Tại sao KHÔNG lấy cây thấp nhất làm đại diện cho cả vườn?</p>
                  <p className="text-slate-600 mt-0.5 leading-relaxed">
                    Độ phì đất quanh mỗi gốc cây là khác nhau (từ pH {gardenStats.minPh.toFixed(1)} đến {gardenStats.maxPh.toFixed(1)}). Nếu lấy cây thấp nhất ({gardenStats.lowestTreeName} - pH {gardenStats.minPh.toFixed(1)}) làm chuẩn rồi bón vôi đại trà toàn bộ vườn, những cây đang xanh tốt (pH 6.3 - 6.5) sẽ bị <strong>thừa vôi, kiềm hóa đất làm cháy rễ non</strong> và rất lãng phí chi phí.
                  </p>
                  <p className="text-emerald-900 font-bold mt-1 bg-emerald-100/60 p-2 rounded-xl border border-emerald-200">
                    👉 <strong>Nguyên tắc:</strong> Dùng "Toàn Vườn" để xem số liệu tổng hợp; xác minh cây/vị trí cụ thể trước khi xử lý. CRS không xác định cây nhiễm Cd.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ========================================================= */}
      {/* 4. STEP 3: ACTION PLAN - BỒI DƯỠNG vs XỬ LÝ KHẨN CẤP     */}
      {/* ========================================================= */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 px-1">
          <div>
            <h3 className="flex items-center gap-1.5 text-lg font-semibold text-slate-900">
              <Layers className="w-4 h-4 text-[#176a4d]" />
              Việc nên làm
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              {currentTree ? currentTree.name : 'Toàn vườn'} · Đã làm {tasks.filter(t => t.completed).length}/{tasks.length} việc
            </p>
          </div>

          <span className={`text-[11px] font-black px-2.5 py-0.5 rounded-full self-start sm:self-auto border ${currentEvaluation.badgeBg} ${currentEvaluation.badgeText}`}>
            {currentEvaluation.isTreatmentRequired ? 'Kiểm tra trước khi xử lý' : 'Tiếp tục chăm sóc'}
          </span>
        </div>

        <div className="space-y-2.5">
          {tasks.map((task, idx) => (
            <div key={task.id} className={`rounded-2xl border bg-white p-3 sm:p-4 ${task.completed ? 'border-emerald-300 bg-emerald-50' : 'border-slate-200'}`}>
              <div className="flex min-w-0 items-start gap-2">
                <button type="button" onClick={() => toggleTask(task.id)}
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-900 text-white"
                  aria-label={task.completed ? `Đánh dấu chưa xong: ${task.title}` : `Đánh dấu đã làm: ${task.title}`}
                  aria-pressed={task.completed}>
                  {task.completed ? <CheckSquare className="h-6 w-6" /> : <Square className="h-6 w-6 text-white" />}
                </button>
                <div className="min-w-0 flex-1">
                  <span className="text-xs font-semibold text-emerald-800">Việc {idx + 1}</span>
                  <h4 className={`mt-0.5 text-base font-semibold leading-snug ${task.completed ? 'text-slate-600 line-through' : 'text-slate-900'}`}>{task.title}</h4>
                </div>
              </div>
              <button type="button" onClick={() => setExpandedTaskId(id => id === task.id ? null : task.id)}
                aria-expanded={expandedTaskId === task.id}
                className="mt-2 min-h-11 w-full rounded-xl bg-slate-50 px-3 text-left text-sm font-semibold text-emerald-800">
                {expandedTaskId === task.id ? 'Thu gọn hướng dẫn' : 'Xem lý do và cách kiểm tra'}
              </button>
              {expandedTaskId === task.id && <div className="mt-3 space-y-3 border-t border-slate-200 pt-3 text-sm leading-relaxed text-slate-700">
                <p><strong>Vì sao cần xem:</strong> {task.description}</p>
                <p><strong>Mục đích:</strong> {task.impact}</p>
              </div>}
              {task.completed && (task as any).completedAt && <p className="mt-2 flex items-center gap-1 text-xs text-emerald-700"><CheckCircle2 className="h-4 w-4" />Đã đánh dấu lúc {(task as any).completedAt}</p>}
            </div>
          ))}
        </div>
      </div>

      {/* ========================================================= */}
      {/* 5. CALCULATOR: DƯỠNG CHẤT PHÁT TRIỂN vs VÔI KHẮC PHỤC     */}
      {/* ========================================================= */}
      <details className="cdg-disclosure"><summary>Ước tính vôi · công cụ tham khảo</summary><LimeCalculatorPanel garden={garden} /></details>

      <details className="cdg-disclosure"><summary>Chăm đất lâu dài</summary>
      {/* 6. STRATEGY FOR LONG-TERM SOIL REGENERATION & SUSTAINABILITY */}
      <div className="p-3 sm:p-4 bg-slate-50 border border-slate-200 rounded-2xl text-slate-900 text-sm space-y-2.5">
        <h4 className="font-black text-slate-900 flex items-center gap-2 text-sm sm:text-base">
          <Leaf className="w-5 h-5 text-emerald-600" />
          <span>Chăm đất lâu dài</span>
        </h4>
        <p className="text-slate-600 font-medium leading-relaxed">
          Các gợi ý chăm sóc đất dưới đây không chứng minh làm giảm Cd. Khi đánh giá Cd, cần quản lý nguồn nước và vật tư đầu vào, ghi nhận theo từng vườn và dựa trên kết quả phân tích phù hợp.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-1">
          <div className="p-2.5 bg-white rounded-xl border border-slate-200">
            <strong className="text-emerald-800 block mb-0.5">1. Bồi đắp chất hữu cơ liên tục:</strong>
            Mỗi năm bổ sung ít nhất 2 cữ phân chuồng hoai mục (bò, dê, gà ủ trichoderma) giúp tăng độ tơi xốp và giữ dinh dưỡng.
          </div>
          <div className="p-2.5 bg-white rounded-xl border border-slate-200">
            <strong className="text-emerald-800 block mb-0.5">2. Duy trì thảm cỏ giữ ẩm:</strong>
            Không dùng thuốc diệt cỏ làm trơ trọi đất. Giữ thảm cỏ xanh cao 10-15cm để rễ vi sinh phát triển và chống nứt nẻ mùa nắng.
          </div>
          <div className="p-2.5 bg-white rounded-xl border border-slate-200">
            <strong className="text-emerald-800 block mb-0.5">3. Quản lý nước mương khoa học:</strong>
            Mùa mưa xả cống tránh ngập úng đáy mo; mùa khô kiểm tra độ mặn trước khi mở cống lấy nước vào mương.
          </div>
          <div className="p-2.5 bg-white rounded-xl border border-slate-200">
            <strong className="text-emerald-800 block mb-0.5">4. Cân đối phân bón vô cơ:</strong>
            Hạn chế lạm dụng phân hóa học chứa gốc clo hoặc sunfat làm chai đất, ưu tiên phân bón lá hữu cơ vi lượng.
          </div>
        </div>
      </div>

      </details>

      {/* 7. MODAL: ADD TREE DIRECTLY */}
      {isAddTreeModalOpen && (
        <div
          onClick={() => setIsAddTreeModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-3xl sm:rounded-3xl p-4 sm:p-6 max-w-md w-full shadow-2xl border border-slate-200 space-y-4 max-h-[85vh] overflow-y-auto animate-in slide-in-from-bottom duration-200"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div className="flex items-center gap-2">
                <span className="p-2 bg-emerald-100 text-[#176a4d] rounded-xl font-black">
                  <Plus className="w-5 h-5 stroke-[3]" />
                </span>
                <div>
                  <h3 className="font-extrabold text-base sm:text-lg text-slate-900">
                    ➕ Thêm Cây Sầu Riêng Mới
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    Vườn {garden.name} • Cây #{treeList.length + 1}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsAddTreeModalOpen(false)}
                className="p-2 text-slate-500 hover:text-slate-900 rounded-full bg-slate-100 shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddNewTree} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Tên / Mã số cây *</label>
                <input
                  type="text"
                  required
                  placeholder={`Ví dụ: Cây Sầu #${treeList.length + 1}`}
                  value={newTreeName}
                  onChange={(e) => setNewTreeName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#176a4d]"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Giống cây</label>
                <select
                  value={newTreeVariety}
                  onChange={(e) => setNewTreeVariety(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#176a4d]"
                >
                  <option value="Sầu riêng Ri6">Sầu riêng Ri6</option>
                  <option value="Sầu riêng Monthong">Sầu riêng Monthong</option>
                  <option value="Sầu riêng Musang King">Sầu riêng Musang King</option>
                  <option value="Sầu riêng Black Thorn">Sầu riêng Black Thorn</option>
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Vị trí trong vườn</label>
                <input
                  type="text"
                  value={newTreeLocation}
                  onChange={(e) => setNewTreeLocation(e.target.value)}
                  placeholder="Ví dụ: Góc 1 (Đầu liếp - Trái)"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#176a4d]"
                />
              </div>

              {/* Initial Readings */}
              <div className="grid grid-cols-3 gap-2 pt-1">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Độ chua pH</label>
                  <input
                    type="number"
                    step="0.1"
                    min="3.0"
                    max="9.0"
                    value={newTreePh}
                    onChange={(e) => setNewTreePh(parseFloat(e.target.value) || 6.0)}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xl font-bold text-slate-900 text-center"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Độ mặn EC</label>
                  <input
                    type="number"
                    step="0.05"
                    min="0"
                    max="5.0"
                    value={newTreeEc}
                    onChange={(e) => setNewTreeEc(parseFloat(e.target.value) || 0.2)}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xl font-bold text-slate-900 text-center"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Độ ẩm %</label>
                  <input
                    type="number"
                    step="1"
                    min="10"
                    max="100"
                    value={newTreeMoisture}
                    onChange={(e) => setNewTreeMoisture(parseFloat(e.target.value) || 70)}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-xl font-bold text-slate-900 text-center"
                  />
                </div>
              </div>

              <div className="pt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddTreeModalOpen(false)}
                  className="flex-1 py-2.5 bg-slate-100 text-slate-700 font-bold rounded-xl hover:bg-slate-200 transition-all cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-[#176a4d] hover:bg-emerald-700 text-white font-bold rounded-xl shadow-xs transition-all cursor-pointer"
                >
                  Thêm Cây & Lưu
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
