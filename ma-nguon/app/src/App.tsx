import { canSignIn, ENTRY_ONLY, gardenStorage, hasProjectGardens, isEntryAccount, projectGardenId, selectGardenAccount } from './services/gardenAccount';
import {removedGardenIds,removeGardenFromList,restoreRemovedGarden} from './services/gardenRemoval';
import {DeleteGardenDialog} from './components/DeleteGardenDialog';
import {gardenSoilTextureAfterUpdate} from './config/soilParams';
import {GardenWorkspaceView} from './views/GardenWorkspaceView';
import {gardenGridUrl} from './services/treeWorkspace';
import React, { lazy, Suspense, useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Garden, UserProfile, AppSettings, SyncStatusState } from './types';
import { localStorageService } from './services/localStorageService';
import { subscribeToGardenRealtime, getCurrentGoogleUser, logoutFirebase } from './services/firebaseService';
import { DEFAULT_GARDEN } from './services/demoDataService';
import { roomStorageService, type DetailedMeasurement } from './services/roomStorageService';
import { ensureTuanTuongSourceTrees } from './services/tuanTuongTrees';

import { LoginView } from './views/LoginView';
import { OnboardingView } from './views/OnboardingView';
import { Header } from './components/Header';
import {DssSheet} from './components/DssSheet';
import { BottomNav, TabType } from './components/BottomNav';
import { TodayTab } from './views/TodayTab';
import { IncomingReadingNotice } from './components/IncomingReadingNotice';
import { enqueueIncomingReading, registerHistoricalIncomingReadings } from './services/incomingSensorReading';
import { FieldGardenTab } from './views/FieldGardenTab';
import { SyncNotice } from './components/SyncNotice';
import { syncMeasurementOutbox } from './services/measurementOutboxService';
import { retryPendingTreeMeasurements } from './services/treeMeasurementService';
import { useAppTools } from './services/useAppTools';
import { useChatViewport } from './services/useChatViewport';
import { DemoToolsTab } from './views/DemoToolsTab';
import { FeatureBoundary } from './components/FeatureBoundary';

import { ConsultationHistoryModal } from './components/ConsultationHistoryModal';
import { Toast } from './components/Toast';
import { RealtimeReadingModal } from './components/RealtimeReadingModal';
import { LegacyRealtimeReadingModal } from './components/LegacyRealtimeReadingModal';
import { TreeSnapshotCard } from './components/TreeSnapshotCard';
import { readTreeSnapshot } from './services/treeSnapshot';
import { recoverGardenImport } from './services/gardenBackup';
import { useDisplayMode } from './services/displayMode';
import { UsageGuideModal } from './components/UsageGuideModal';
import { GuidedTour } from './components/GuidedTour';
import { chatGuideTour, CHAT_GUIDE_FINISHED, type ChatGuideTopic } from './tutorial/chatGuide';
import { moduleChatScope, readModuleChat, saveModuleChat } from './services/moduleChatHistory';
import { FirstUseGuide, FIRST_USE_GUIDE_KEY } from './components/FirstUseGuide';
import { TutorialShell } from './components/TutorialShell';
import { completeTutorial } from './tutorial/tutorialState';
import {TUAN_TUONG_GARDEN,NGUYEN_KHOI_ID,NGUYEN_KHOI_ESTIMATED_AREA,projectGardenSelection,visibleProjectGardens} from './services/gardenFieldData';
import {GARDEN_C} from './data/gardenCSimulation';
import { GardenChooser } from './views/GardenChooser';
import {seedQuickGardenTrees} from './services/quickGardenSetup';
import { placeUnlocatedTrees } from './services/gardenLayout';
import {completeStarterGarden,completeStarterTree} from './data/starterOrchardProfiles';

const NGUYEN_KHOI_GARDEN: Garden = {
  ...TUAN_TUONG_GARDEN, id: NGUYEN_KHOI_ID, name: 'Vườn Nguyên Khôi',
  fieldDataset: undefined, area: NGUYEN_KHOI_ESTIMATED_AREA,
};
const TodayDssView=lazy(()=>import('./views/TodayDssView').then(m=>({default:m.TodayTab})));
const GardenCSimulation = lazy(() => import('./components/GardenCSimulation'));
const GardenAlertsTab = lazy(() => import('./views/GardenAlertsTab').then(module => ({ default: module.GardenAlertsTab })));
const TrendsTab = lazy(() => import('./views/TrendsTab').then(module => ({ default: module.TrendsTab })));
const RemediationTab = lazy(() => import('./views/RemediationTab').then(module => ({ default: module.RemediationTab })));
const AIAnalysisTab = lazy(() => import('./views/AIAnalysisTab').then(module => ({ default: module.AIAnalysisTab })));
const GardensManagementTab = lazy(() => import('./views/GardensManagementTab').then(module => ({ default: module.GardensManagementTab })));
const DeviceTab = lazy(() => import('./views/DeviceTab').then(module => ({ default: module.DeviceTab })));
const LiveSurveyModal = lazy(() => import('./components/LiveSurveyModal').then(module => ({ default: module.LiveSurveyModal })));
const LeafPhotoPanel = lazy(() => import('./components/LeafPhotoPanel').then(module => ({ default: module.LeafPhotoPanel })));
const featureLoading = <p role="status" className="p-5 text-base text-slate-600">Đang mở chức năng…</p>;

export default function App() {
  // Snapshot guests do not mount auth, onboarding, seeds, timers or any cloud writes.
  try {
    const snapshot = readTreeSnapshot(new URL(window.location.href));
    if (snapshot && (!ENTRY_ONLY || !projectGardenId(snapshot.gardenId))) return <TreeSnapshotCard snapshot={snapshot} />;
  } catch (cause) {
    return <main className="mx-auto max-w-xl space-y-4 p-5 text-slate-900"><h1 className="text-xl font-bold">Chưa mở được hồ sơ</h1><p role="alert">{(cause as Error).message}</p><a href="/" className="inline-block rounded-xl border p-3">Về CDGuard</a></main>;
  }
  return <CDGuardSession />;
}

function CDGuardSession() {
  const [loginEntry, setLoginEntry] = useState(() => new URLSearchParams(window.location.search).get('welcome') === '1');
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const enter = (user: UserProfile, mode: AppSettings['authMode'], interactive: boolean) => {
    if (!canSignIn(user.email)) throw new Error('Bản này chỉ nhận tài khoản demo123.');
    selectGardenAccount(user);
    recoverGardenImport();
    localStorageService.saveUserProfile(user);
    if (interactive) {
      const url = new URL(window.location.href);
      url.searchParams.delete('welcome');
      window.history.replaceState(null, '', url);
      localStorageService.saveSettings({ ...localStorageService.getSettings(), authMode: mode });
      setLoginEntry(false);
    }
    setProfile(user);
  };

  useEffect(() => {
    let active = true;
    getCurrentGoogleUser().then(async user => {
      if (!active) return;
      if (user && canSignIn(user.email)) {
        enter({ id: user.uid, email: user.email || undefined, displayName: user.displayName || 'Chủ vườn', photoURL: user.photoURL || undefined, isDemo: false }, 'password', false);
      } else if (user) {
        await logoutFirebase();
      } else {
        const saved = localStorageService.getUserProfile();
        if (saved?.isDemo && !ENTRY_ONLY) enter(saved, 'demo', false);
      }
    }).catch(() => {}).finally(() => { if (active) setAuthLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const accountChanged = (event: StorageEvent) => {
      if (event.key === 'cdguard_user_profile' && localStorageService.getUserProfile()?.id !== profile?.id) setProfile(null);
    };
    window.addEventListener('storage', accountChanged);
    return () => window.removeEventListener('storage', accountChanged);
  }, [profile?.id]);

  if (authLoading) return <div className="p-8 text-center">Đang kiểm tra phiên đăng nhập…</div>;
  if (!profile || loginEntry) return <LoginView onLoginSuccess={(user, mode) => enter(user, mode, true)} />;
  return <React.Fragment key={profile.id}><CDGuardApplication userProfile={profile} onSignedOut={() => {
    localStorageService.saveUserProfile(null);
    setProfile(null);
  }} /></React.Fragment>;
}

function CDGuardApplication({ userProfile, onSignedOut }: { userProfile: UserProfile; onSignedOut: () => void }) {
  const projectAccess = hasProjectGardens(userProfile.email);
  const entryAccount = isEntryAccount(userProfile.email);
  const [showFirstUseGuide, setShowFirstUseGuide] = useState(false);
  const [showGardenChooser, setShowGardenChooser] = useState(false);
  const [showGardenC,setShowGardenC] = useState(false);
  const openGardenC=()=>{
    setToast(null);
    setSelectedTreeId(undefined);
    setShowGardenC(false);
    window.history.replaceState(null,'',gardenGridUrl(new URL(window.location.href),GARDEN_C.id));
    setCurrentGardenId(GARDEN_C.id);
    const next={...settings,currentGardenId:GARDEN_C.id};
    setSettings(next);
    localStorageService.saveSettings(next);
    setShowGardenChooser(false);
    setGardenChooserFromToday(false);
    setActiveTab('overview');
  };
  const [gardenChooserFromToday, setGardenChooserFromToday] = useState(false);
  const [gardenNavRevision,setGardenNavRevision]=useState(0);
  const [workspaceAssistant,setWorkspaceAssistant]=useState(false);
  const [tutorialReplay,setTutorialReplay]=useState(false);
  const displayMode = useDisplayMode();
  useEffect(() => { document.documentElement.dataset.displayMode = displayMode; }, [displayMode]);
  const [settings, setSettings] = useState<AppSettings>(() => localStorageService.getSettings());
  const [storedGardens, setGardens] = useState<Garden[]>(() => localStorageService.getGardens());
  const gardens = projectAccess ? storedGardens : storedGardens.filter(garden => !projectGardenId(garden.id));
  const [gardenToDelete,setGardenToDelete]=useState<Garden|null>(null);
  const [currentGardenId, setCurrentGardenId] = useState<string>(() => {
    const saved = localStorageService.getSettings();
    return projectGardenSelection(saved.currentGardenId || 'iot');
  });

  // Phi Yến is a supplied historical garden (05/09), so it must remain
  // available in the garden selector even for people who already used an
  // earlier build of the app.
  useEffect(() => {
    if (!projectAccess) return;
    if(!removedGardenIds().includes(DEFAULT_GARDEN.id))roomStorageService.seedPhiYenMeasurements();
    if(!removedGardenIds().includes(GARDEN_C.id))roomStorageService.seedGardenCMeasurements();
    setGardens(previous => {
      const sourceGardens=[DEFAULT_GARDEN,TUAN_TUONG_GARDEN,NGUYEN_KHOI_GARDEN,GARDEN_C];
      const deviceId=previous.find(g=>g.id===DEFAULT_GARDEN.id)?.deviceId||DEFAULT_GARDEN.deviceId;
      const linked=previous.map(g=>{
        const nextDevice=sourceGardens.some(item=>item.id===g.id)&&!g.deviceId?deviceId:g.deviceId;
        const area=g.id===NGUYEN_KHOI_ID&&g.area==null?NGUYEN_KHOI_ESTIMATED_AREA:g.area;
        return completeStarterGarden(nextDevice!==g.deviceId||area!==g.area?{...g,deviceId:nextDevice,area}:g);
      });
      const linkedChanged=linked.some((g,index)=>g!==previous[index]);
      const additions=sourceGardens.map(g=>completeStarterGarden({...g,deviceId:g.deviceId||deviceId})).filter(g=>!previous.some(old=>old.id===g.id)&&!removedGardenIds().includes(g.id));
      if(!additions.length&&!linkedChanged)return previous;
      const next = [...linked,...additions];
      localStorageService.saveGardens(next);
      return next;
    });
  }, []);
  useEffect(()=>{if(projectAccess&&currentGardenId===TUAN_TUONG_GARDEN.id&&!removedGardenIds().includes(TUAN_TUONG_GARDEN.id))ensureTuanTuongSourceTrees();},[currentGardenId,projectAccess]);

  const [activeTab, setActiveTab] = useState<TabType>(()=>typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('f2')==='alerts'?'alerts':'overview');
  useEffect(()=>{const open=(e:MessageEvent)=>{if(e.data?.type==='OPEN_F2_ALERTS')setActiveTab('alerts');};navigator.serviceWorker?.addEventListener('message',open);return()=>navigator.serviceWorker?.removeEventListener('message',open);},[]);
  const assistantChatActive=workspaceAssistant && (activeTab==='crs_management'||activeTab==='care_management');
  const chatViewport = useChatViewport(assistantChatActive);
  const [selectedTreeId, setSelectedTreeId] = useState<string | undefined>();
  const [workspaceTab, setWorkspaceTab] = useState<'result' | 'solutions'>('result');
  const deepLinkApplied = useRef(false);
  useEffect(() => {
    const reload = () => { setGardens(localStorageService.getGardens()); };
    window.addEventListener('cdguard:backup-restored', reload);
    return () => window.removeEventListener('cdguard:backup-restored', reload);
  }, []);
  useEffect(() => {
    if (deepLinkApplied.current || !gardens.length) return;
    const params = new URLSearchParams(window.location.search);
    const gardenId = projectGardenSelection(params.get('garden')||'');
    if([DEFAULT_GARDEN.id,TUAN_TUONG_GARDEN.id,GARDEN_C.id].includes(gardenId)&&!gardens.some(g=>g.id===gardenId))return;
    deepLinkApplied.current = true;
    const treeId = params.get('tree');
    if (gardenId && gardens.some(garden => garden.id === gardenId)) {
      setCurrentGardenId(gardenId);
      localStorageService.saveSettings({ ...localStorageService.getSettings(), currentGardenId: gardenId });
      const validTree=treeId && roomStorageService.getTreeLocations(gardenId).some(tree => tree.id === treeId);
      if (validTree) setSelectedTreeId(treeId);
      setActiveTab(params.get('workspace')==='crs'?'crs_management':validTree?'gardens':'overview');
      if(params.get('garden')!==gardenId){params.set('garden',gardenId);params.delete('tree');window.history.replaceState(null,'',`${window.location.pathname}?${params}`);}
      setShowGardenChooser(false);
    }
    if(params.get('f2')==='alerts') setShowGardenChooser(false);
  }, [gardens]);
  const [simulatorOpen,setSimulatorOpen]=useState(false);
  const [simulationActive,setSimulationActive]=useState(false);
  useEffect(()=>{setSimulatorOpen(false);setSimulationActive(false);},[currentGardenId]);
  const [showUsageGuide, setShowUsageGuide] = useState(false);
  const [usageGuideMode, setUsageGuideMode] = useState<'menu' | 'tour'>('menu');
  useEffect(() => {
    const handlePhoneDemoShortcut = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || !event.data) return;
      if (event.data.type === 'cdguard:open-guide') {
        setUsageGuideMode(event.data.mode === 'tour' ? 'tour' : 'menu');
        setShowUsageGuide(true);
        return;
      }
      if (event.data.type === 'cdguard:navigate') {
        const allowedTabs: TabType[] = ['overview', 'trends', 'ai_assistant', 'gardens'];
        if (allowedTabs.includes(event.data.tab)) setActiveTab(event.data.tab);
      }
    };
    window.addEventListener('message', handlePhoneDemoShortcut);
    return () => window.removeEventListener('message', handlePhoneDemoShortcut);
  }, []);
  const [showOnboarding, setShowOnboarding] = useState(false);
  useEffect(() => {
    if (!userProfile || showOnboarding) return;
    const retry = () => { void syncMeasurementOutbox().catch(() => {}); if (!userProfile.isDemo) void retryPendingTreeMeasurements(true).catch(() => {}); };
    retry();
    window.addEventListener('online', retry);
    const timer = window.setInterval(retry, 30000);
    return () => { window.removeEventListener('online', retry); window.clearInterval(timer); };
  }, [userProfile, showOnboarding]);
  const openUsageGuide = (mode: 'menu' | 'tour' = 'menu') => {
    setUsageGuideMode(mode);
    setShowUsageGuide(true);
  };
  const closeUsageGuide = () => {
    localStorage.setItem('cdguard-usage-tour-v3', 'done');
    setShowUsageGuide(false);
  };
  const [showGlobalHistoryModal, setShowGlobalHistoryModal] = useState<boolean>(false);
  const [showLiveSurveyModal, setShowLiveSurveyModal] = useState<boolean>(false);
  const [showRealtime, setShowRealtime] = useState(false);
  const [realtimeTreeId, setRealtimeTreeId] = useState<string | undefined>();
  useEffect(() => { setShowRealtime(false); }, [currentGardenId]);
  const [toast, setToast] = useState<{ message: string; type: 'info' | 'warning' | 'danger' | 'success' } | null>(null);
  useEffect(()=>{setToast(null);},[activeTab]);

  // Real-time synchronization states
  const [syncStatus, setSyncStatus] = useState<SyncStatusState>('syncing');
  const [lastSyncTime, setLastSyncTime] = useState<number>(Date.now());

  // Active garden helper
  const currentGarden = gardens.find(g => g.id === currentGardenId) || gardens[0] || DEFAULT_GARDEN;
  const [unassignedHistory,setUnassignedHistory] = useState<DetailedMeasurement[]>([]);
  const gardenHistoryReadings = useMemo(() => unassignedHistory.filter(reading=>reading.gardenId===currentGarden.id), [unassignedHistory,currentGarden.id]);
  useEffect(() => {
    if (!projectAccess) return;
    const owner = userProfile.id;
    let active = true;
    void import('./services/localFirebaseTreeImport').then(({seedLocalFirebaseTrees,unassignedFirebaseGardenReadings,localFirebaseHistoryTimestamps}) => {
      if (!active) return;
      registerHistoricalIncomingReadings(owner,'esp32-01',localFirebaseHistoryTimestamps);
      const removed = removedGardenIds();
      setUnassignedHistory([TUAN_TUONG_GARDEN.id, DEFAULT_GARDEN.id].flatMap((id,group) =>
        removed.includes(id) ? [] : unassignedFirebaseGardenReadings(id,group)));
      if (!removed.includes(TUAN_TUONG_GARDEN.id)) ensureTuanTuongSourceTrees();
      [TUAN_TUONG_GARDEN.id, DEFAULT_GARDEN.id, NGUYEN_KHOI_ID].forEach((id, group) => {
        const key = 'cdguard:local-firebase-20261120:' + owner + ':' + id + ':corners-v1';
        if (removed.includes(id)) return;
        try {
          const garden=localStorageService.getGardens().find(g=>g.id===id);
          if (gardenStorage.getItem(key)) {
            const trees=roomStorageService.getTreeLocations();
            const existing=trees.filter(tree=>tree.gardenId===id);
            const placed=placeUnlocatedTrees(garden??{},existing.map(tree=>completeStarterTree(tree,garden?.careProfile?.stage)));
            if(placed.some((tree,i)=>tree!==existing[i]))roomStorageService.saveTreeLocations([...trees.filter(tree=>tree.gardenId!==id),...placed]);
          } else {
            seedLocalFirebaseTrees(id, group, garden);
            gardenStorage.setItem(key,'done');
          }
        } catch (error) {
          setToast({type:'warning',message:'Chưa cập nhật đủ hồ sơ cây: ' + (error as Error).message});
        }
      });
    }).catch(() => {
      if (active) setToast({type:'warning',message:'Chưa đọc được bản dữ liệu Firebase trên máy.'});
    });
    return () => { active = false; };
  }, [projectAccess, userProfile.id]);
  const [chatGuide,setChatGuide]=useState<{topic:ChatGuideTopic;module:'crs'|'care';treeId?:string;scope:string;returnTab:TabType;assistantOpen:boolean}|null>(null);
  const chatGuideSteps=useMemo(()=>chatGuide?chatGuideTour(chatGuide.topic):[],[chatGuide?.topic]);
  useEffect(()=>{
    const open=(event:Event)=>{
      const d=(event as CustomEvent).detail;
      if(!d||!['measure','usage','history'].includes(d.topic)||!['crs','care'].includes(d.module))return;
      if(d.scope!==moduleChatScope(d.module,currentGarden.id,d.treeId))return;
      setChatGuide({topic:d.topic,module:d.module,treeId:d.treeId,scope:d.scope,returnTab:activeTab,assistantOpen:workspaceAssistant});
    };
    window.addEventListener('cdguard:chat-guide',open);return()=>window.removeEventListener('cdguard:chat-guide',open);
  },[activeTab,workspaceAssistant,currentGarden.id]);
  const navigateChatGuide=useCallback((tab:TabType)=>setActiveTab(tab),[]);
  const changeChatGuideStep=useCallback((index:number)=>{
    setRealtimeTreeId(chatGuide?.treeId);
    setShowRealtime(chatGuide?.topic==='measure'&&index>0);
  },[chatGuide?.topic,chatGuide?.treeId]);
  const closeChatGuide=(completed:boolean)=>{
    if(!chatGuide)return;
    if(completed){const messages=readModuleChat(chatGuide.scope);saveModuleChat(chatGuide.scope,[...messages,{id:crypto.randomUUID(),sender:'assistant',text:CHAT_GUIDE_FINISHED,timestamp:Date.now()}]);}
    setShowRealtime(false);setSelectedTreeId(chatGuide.treeId);setWorkspaceAssistant(chatGuide.assistantOpen);setActiveTab(chatGuide.returnTab);setChatGuide(null);
  };
  const currentGardenRef = useRef(currentGarden);
  const openTreeProfile = useCallback((treeId: string) => { setShowGardenChooser(false);setSelectedTreeId(treeId); setActiveTab('gardens'); }, []);
  useAppTools(currentGarden, gardens.length > 0 && !showOnboarding, openTreeProfile);
  useEffect(() => {
    currentGardenRef.current = currentGarden;
  }, [currentGarden]);


  // Synchronize Garden update
  const updateCurrentGarden = useCallback((updated: Garden) => {
    setGardens(prev => {
      const next = prev.map(g => g.id === updated.id ? {...updated,soilTexture:gardenSoilTextureAfterUpdate(g.soilTexture,updated.soilTexture)} : g);
      localStorageService.saveGardens(next);
      return next;
    });
  }, []);

  // New CRS awaits a sourced formula; never create level-shift alerts from the legacy rule.

  const incomingReadingError = useRef('');
  // Active Real-time Firebase RTDB Stream + Continuous Polling Fallback
  useEffect(() => {
    if (entryAccount || gardens.length === 0 || showOnboarding || !currentGarden.deviceId) return;

    const unsubscribe = subscribeToGardenRealtime((state) => {
      setLastSyncTime(state.lastSyncTime);

      const cur = currentGardenRef.current;
      try { enqueueIncomingReading(userProfile.id, state.reading); incomingReadingError.current = ''; }
      catch (cause) {
        const message = cause instanceof Error ? cause.message : 'Chưa giữ được số đo mới trên máy. Hãy kiểm tra bộ nhớ.';
        if (incomingReadingError.current !== message) setToast({ message, type: 'warning' });
        incomingReadingError.current = message;
      }
      const connected = state.reading.success && state.reading.data?.deviceId === cur.deviceId && state.reading.online;
      setSyncStatus(connected ? 'updated' : 'disconnected');
      // Streaming reports connection health; measurements are committed by the user's Save action.
      if (cur.online !== Boolean(connected)) updateCurrentGarden({ ...cur, online: Boolean(connected) });
    }, undefined, currentGarden.deviceId);

    return () => {
      unsubscribe();
    };
  }, [entryAccount, userProfile, gardens.length, currentGardenId, currentGarden.deviceId, showOnboarding, updateCurrentGarden]);

  // Handle Logout Event
  const handleLogout = async () => {
    if (!userProfile?.isDemo) {
      try { const notifications = await import('./services/notificationService'); if (notifications.notificationsEnabled()) await notifications.disableGardenNotifications().catch(() => undefined); await logoutFirebase(); } catch {
        setToast({ message: 'Chưa đăng xuất được Firebase. Vui lòng thử lại.', type: 'warning' });
        return;
      }
    }
    onSignedOut();
  };

  // Handle Onboarding Completion
  const handleOnboardingComplete = (newGarden: Garden) => {
    seedQuickGardenTrees(newGarden);
    setGardens(prev => {
      const next = [...prev, newGarden];
      localStorageService.saveGardens(next);
      return next;
    });
    setCurrentGardenId(newGarden.id);
    window.history.replaceState(null,'',gardenGridUrl(new URL(window.location.href),newGarden.id));

    const updatedSettings = {
      ...settings,
      onboardingCompleted: true,
      currentGardenId: newGarden.id
    };
    setSettings(updatedSettings);
    localStorageService.saveSettings(updatedSettings);
    setShowOnboarding(false);
    setShowGardenChooser(false);
    setSelectedTreeId(undefined);
    setActiveTab(newGarden.declaredTreeCount?'gardens':'overview');

    setToast({
      message: `Đã khởi tạo xong vườn ${newGarden.name}!`,
      type: 'success'
    });
  };

  const handleSkipOnboarding = () => {
    const updatedSettings = {
      ...settings,
      onboardingCompleted: true
    };
    setSettings(updatedSettings);
    localStorageService.saveSettings(updatedSettings);
    setShowOnboarding(false);
    setShowGardenChooser(true);
  };

  if (showFirstUseGuide) return <FirstUseGuide onComplete={() => {
    try { localStorage.setItem(FIRST_USE_GUIDE_KEY, 'done'); } catch { /* Keep the lesson complete for this visit if storage is unavailable. */ }
    setShowFirstUseGuide(false);
    setShowOnboarding(false);
    setShowGardenChooser(true);
    setActiveTab('gardens');
  }} />;

  if (tutorialReplay) return <TutorialShell onComplete={()=>{completeTutorial(userProfile.id,userProfile.isDemo);setTutorialReplay(false);}}/>;

  const applyGardenList=(next:Garden[])=>{
    setGardens(next);const saved=localStorageService.getSettings();setSettings(saved);setCurrentGardenId(saved.currentGardenId||next[0]?.id||'');
    setSelectedTreeId(undefined);setWorkspaceAssistant(false);setGardenChooserFromToday(false);setShowGardenChooser(true);setActiveTab('overview');
    const url=new URL(window.location.href);['garden','tree','workspace'].forEach(key=>url.searchParams.delete(key));window.history.replaceState(null,'',url.pathname+url.search+url.hash);
  };
  const deleteGarden=(id:string)=>applyGardenList(removeGardenFromList(id));
  const gardenChooserView = showGardenChooser && !showOnboarding ? <DssSheet title="Chọn vườn" onClose={()=>{setShowGardenChooser(false);setGardenChooserFromToday(false);}}>{showGardenC ? <FeatureBoundary><Suspense fallback={featureLoading}><GardenCSimulation onBack={()=>setShowGardenC(false)}/></Suspense></FeatureBoundary> : <GardenChooser gardens={visibleProjectGardens(gardens)} showPreset={entryAccount} currentGardenId={gardenChooserFromToday?currentGarden.id:undefined} onBack={gardenChooserFromToday?()=>{setGardenChooserFromToday(false);setShowGardenChooser(false);setActiveTab('overview');}:undefined} onSelect={id => {
    setToast(null);
    setSelectedTreeId(undefined);
    window.history.replaceState(null,'',gardenGridUrl(new URL(window.location.href),id));
    setCurrentGardenId(id);
    const next = { ...settings, currentGardenId: id };
    setSettings(next);
    localStorageService.saveSettings(next);
    setShowGardenChooser(false);
    setGardenChooserFromToday(false);
    setWorkspaceAssistant(false);
    if(activeTab!=='care_management')setActiveTab('overview');
  }} onCreate={() => { setGardenChooserFromToday(false);setShowGardenChooser(false); setShowOnboarding(true); }} onHelp={() => setTutorialReplay(true)} onDelete={deleteGarden} onRestore={id=>applyGardenList(restoreRemovedGarden(id))} />}</DssSheet> : null;

  // Render Onboarding Wizard if new
  if (showOnboarding || (!projectAccess && gardens.length === 0 && !showGardenChooser)) {
    return (
      <OnboardingView
        onComplete={handleOnboardingComplete} showPreset={entryAccount}
        onSkipToDemo={handleSkipOnboarding}
      />
    );
  }

  if (!projectAccess && gardens.length === 0) return <>
    <GardenChooser gardens={[]} showPreset={entryAccount} onSelect={() => {}} onCreate={() => setShowOnboarding(true)} onHelp={() => setTutorialReplay(true)} />
    <button type="button" className="cdg-secondary-button mx-3 my-3" onClick={() => void handleLogout()}>Đăng xuất</button>
  </>;

  const ReadingModal = LegacyRealtimeReadingModal;
  return (
    <div data-home-active={!showGardenChooser&&activeTab==='overview'?'true':undefined} data-chat-active={assistantChatActive ? 'true' : undefined} data-chat-keyboard={chatViewport.keyboardOpen ? 'true' : undefined} style={assistantChatActive && chatViewport.height ? { height: `calc(${chatViewport.height}px - var(--cdg-safe-top) - var(--cdg-safe-bottom))`, position: 'fixed', top: chatViewport.top, left: 0, right: 0 } : undefined} className="cdg-app h-[100dvh] font-sans antialiased flex flex-col overflow-hidden">
      
      {/* Toast Notification */}
      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}

      {/* Header */}
      <Header
        compact={assistantChatActive}
        currentGarden={currentGarden}
        choosingGarden={showGardenChooser}
        userProfile={userProfile}
        onLogout={handleLogout}
        onResetApp={async () => {
          if (!window.confirm('Đưa app về lần sử dụng đầu tiên? Bạn sẽ đăng xuất và thiết lập lại vườn, cây trên máy này. App lưu một bản sao dữ liệu cũ trên máy; dữ liệu Firebase không bị xóa.')) return;
          try {
            if (!userProfile.isDemo) { const notifications = await import('./services/notificationService'); if (notifications.notificationsEnabled()) await notifications.disableGardenNotifications().catch(() => undefined); await logoutFirebase(); }
            localStorageService.resetForNewUser();
            localStorageService.saveUserProfile(null);
            window.location.reload();
          } catch {
            setToast({ message: 'Không tạo được bản sao dữ liệu. App chưa được đặt lại.', type: 'warning' });
          }
        }}
        onOpenConsultationHistory={() => setShowGlobalHistoryModal(true)}
        onOpenUsageGuide={() => openUsageGuide('menu')}
        onChooseGarden={()=>{setGardenChooserFromToday(true);setShowGardenChooser(true);}}
        onSimulator={()=>{setWorkspaceAssistant(false);setActiveTab('overview');setSimulatorOpen(open=>!open);}}
        simulatorActive={simulationActive}
        syncStatus={syncStatus}
      />

      <div id="incoming-reading-header" className="cdg-incoming-slot"/>
      {/* Main Content Area */}
      {!showGardenChooser && <SyncNotice />}
      <main data-crs-theme={activeTab === 'crs_management' ? 'true' : undefined} data-with-nav={!showGardenChooser?'true':undefined} data-home-screen={!showGardenChooser && activeTab==='overview' ? 'true' : undefined} className={`flex-1 min-h-0 overflow-y-auto overflow-x-hidden ${showGardenChooser?'pb-0':'pb-20'} max-w-4xl mx-auto w-full`}>
        {!showGardenChooser&&currentGarden.researchDataset&&<p className="cdg-research-notice bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-950">{currentGarden.researchDataset.label} · 8 nhóm A/B, không phải cây lấy mẫu thực địa.</p>}
        {!showGardenChooser&&currentGarden.id===GARDEN_C.id&&<p className="bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-950">Dữ liệu minh họa · Vườn C · 9 cây, 7 ngày · không phải kết quả đo thực địa.</p>}
        {<FeatureBoundary key={activeTab}><Suspense fallback={featureLoading}>
        {activeTab === 'overview' && !simulatorOpen && (
          <TodayTab key={currentGarden.id}
            gardenHistoryReadings={gardenHistoryReadings}
            onOpenHistory={()=>setActiveTab('trends')}
            onTutorial={()=>openUsageGuide('tour')}
            onChooseGarden={()=>{setGardenChooserFromToday(true);setShowGardenChooser(true);}}
            garden={currentGarden}
            onOpenGarden={(treeId) => { setSelectedTreeId(treeId); setActiveTab('gardens'); }}
            onMeasure={treeId => { setRealtimeTreeId(treeId); setShowRealtime(true); }}
            onPhoto={() => { setSelectedTreeId(undefined); setActiveTab('photo'); }}
            onAssistant={() => setActiveTab('ai_assistant')}
            onOpenAlerts={() => setActiveTab('alerts')}
            onOpenCRS={(treeId,tab) => {setSelectedTreeId(treeId);setWorkspaceTab(tab??'result');setWorkspaceAssistant(false);setActiveTab('crs_management');}}
            onOpenCare={(treeId,tab) => {setSelectedTreeId(treeId);setWorkspaceTab(tab??'result');setWorkspaceAssistant(false);setActiveTab('care_management');}}
          />
        )}

        {activeTab === 'overview' && simulatorOpen && <TodayDssView key={currentGarden.id}
          garden={currentGarden} simulatorOpen onCloseSimulator={()=>{setSimulatorOpen(false);setSimulationActive(false);}} onSimulationChange={setSimulationActive}
          onOpenGarden={()=>setActiveTab('gardens')} onMeasure={()=>setShowRealtime(true)}
          onOpenCRS={()=>setActiveTab('crs_management')} onOpenCare={()=>setActiveTab('care_management')}
          onPhoto={()=>setActiveTab('photo')} onAssistant={()=>setActiveTab('ai_assistant')}/>}
        {(activeTab==='crs_management'||activeTab==='care_management')&&<GardenWorkspaceView onMeasure={treeId=>{setRealtimeTreeId(treeId);setShowRealtime(true);}} gardenHistoryReadings={gardenHistoryReadings} key={`${currentGarden.id}-${activeTab}-${workspaceTab}-${selectedTreeId??''}`} garden={currentGarden} initialTreeId={selectedTreeId} initialTab={workspaceTab} mode={activeTab==='crs_management'?'crs':'care'} onUpdateGarden={updateCurrentGarden} assistantOpen={workspaceAssistant} onAssistantChange={setWorkspaceAssistant} onBack={()=>{setWorkspaceAssistant(false);setActiveTab('overview');}} onOpenGarden={()=>{setSelectedTreeId(undefined);setActiveTab('gardens');}}/>}

        {activeTab === 'alerts' && <div className="space-y-3 p-4"><button className="cdg-secondary-button" onClick={() => setActiveTab('trends')}>← Biểu đồ theo dõi</button><GardenAlertsTab garden={currentGarden} onOpenF1={() => setActiveTab('remediation')} /></div>}
        {activeTab === 'trends' && (
          <TrendsTab
            gardenHistoryReadings={gardenHistoryReadings}
            onReceiveSensorReading={treeId => { setRealtimeTreeId(treeId); setShowRealtime(true); }}
            onOpenAlerts={() => setActiveTab('alerts')}
            garden={currentGarden}
            gardens={gardens}
            onSelectGarden={(id) => {
              setCurrentGardenId(id);
              localStorageService.saveSettings({ ...settings, currentGardenId: id });
            }}
            onDeleteMeasurement={(id) => {
              roomStorageService.deleteMeasurement(id);
              updateCurrentGarden({ ...currentGardenRef.current });
            }}
          />
        )}

        {activeTab === 'ai_assistant' && <section className="cdg-assistant-chooser space-y-3 p-3"><header><p className="text-sm text-slate-500">{currentGarden.name}</p><h1 className="mt-2 text-3xl font-extrabold">Bạn muốn hỏi phần nào?</h1></header><button className="w-full rounded-3xl border border-emerald-200 bg-emerald-50 p-5 text-left" onClick={()=>{setWorkspaceAssistant(true);setActiveTab('crs_management');}}><span aria-hidden="true" className="float-right ml-2 h-20 w-24 bg-no-repeat" style={{backgroundImage: 'url(/assistant-orchard-illustrations.png)', backgroundSize: '200% 100%', backgroundPosition: 'left center'}}/><span className="text-2xl font-extrabold text-emerald-950">Trợ lý CRS →</span><span className="mt-2 block text-sm text-emerald-900">CRS · Sa cấu · Lịch sử bón vôi</span></button><button className="w-full rounded-3xl border border-sky-200 bg-sky-50 p-5 text-left" onClick={()=>{setWorkspaceAssistant(true);setActiveTab('care_management');}}><span aria-hidden="true" className="float-right ml-2 h-20 w-24 bg-no-repeat" style={{backgroundImage: 'url(/assistant-orchard-illustrations.png)', backgroundSize: '200% 100%', backgroundPosition: 'right center'}}/><span className="text-2xl font-extrabold text-sky-950">Trợ lý chăm sóc vườn →</span><span className="mt-2 block text-sm text-sky-900">Chỉ số · Biểu đồ · Cảnh báo · Nhật ký</span></button><p className="text-sm text-slate-500">Chat toàn vườn hoặc chọn một cây. Mỗi mảng và phạm vi có lịch sử riêng.</p><button type="button" onClick={()=>openUsageGuide('tour')} className="cdg-secondary-button w-full">Xem lại hướng dẫn sử dụng</button></section>}

        {activeTab === 'remediation' && (
          <RemediationTab 
            garden={currentGarden} 
            gardens={gardens}
            onSelectGarden={(gId) => setCurrentGardenId(gId)}
          />
        )}

        {activeTab === 'gardens' && <FieldGardenTab key={`${currentGarden.id}-${gardenNavRevision}`} garden={currentGarden} initialTreeId={selectedTreeId}
          onMeasure={treeId => { setRealtimeTreeId(treeId); setShowRealtime(true); }}
          onPhoto={treeId => { setSelectedTreeId(treeId); setActiveTab('photo'); }}
          onUpdateGarden={updateCurrentGarden} onChooseGarden={()=>{setGardenChooserFromToday(true);setShowGardenChooser(true);}}
          onHistory={() => setActiveTab('trends')} onManageGardens={() => setActiveTab('garden_settings')} />}
        {activeTab === 'photo' && <div className="p-4"><button className="cdg-secondary-button mb-4" onClick={() => setActiveTab('gardens')}>← Về hồ sơ vườn</button><LeafPhotoPanel gardenId={currentGarden.id} gardenCrop={currentGarden.crop} initialTreeId={selectedTreeId} /></div>}
        {['trends', 'remediation', 'garden_settings'].includes(activeTab) && <button className="cdg-secondary-button mx-4 my-3" onClick={() => setActiveTab(activeTab === 'remediation' ? 'extensions' : 'gardens')}>← Quay lại</button>}
        {activeTab === 'garden_settings' && (
          <GardensManagementTab
            gardens={visibleProjectGardens(gardens)}
            currentGarden={currentGarden}
            currentGardenId={currentGardenId}
            onSelectGarden={(id) => {
              setCurrentGardenId(id);
              localStorageService.saveSettings({ ...settings, currentGardenId: id });
              setActiveTab('gardens');
            }}
            onUpdateGarden={updateCurrentGarden}
            onAddGarden={(newG) => {
              const updated = [...gardens, newG];
              setGardens(updated);
              localStorageService.saveGardens(updated);
              setCurrentGardenId(newG.id);
            }}
            onDeleteGarden={id=>setGardenToDelete(gardens.find(g=>g.id===id)||null)}
          />
        )}

        {(activeTab as string) === 'ai_analysis' && (
          <AIAnalysisTab
            garden={currentGarden}
            gardens={gardens}
            onSelectGarden={(id) => {
              setCurrentGardenId(id);
              localStorageService.saveSettings({ ...settings, currentGardenId: id });
            }}
          />
        )}

        {activeTab === 'extensions' && (
          <DemoToolsTab
            onUpdateGarden={updateCurrentGarden}
            garden={currentGarden}
            onOpenUsageGuide={() => openUsageGuide('menu')}
            onNavigate={setActiveTab}
            onOpenGardenC={projectAccess ? openGardenC : undefined}
          />
        )}

        {(activeTab as string) === 'device' && (
          <DeviceTab
            garden={currentGarden}
            syncStatus={syncStatus}
            onUpdateGarden={updateCurrentGarden}
            onOpenLiveSurvey={() => setShowLiveSurveyModal(true)}
          />
        )}
        </Suspense></FeatureBoundary>}
      </main>

      {gardenChooserView}
      {/* Incoming sensor packets stay unassigned until the user chooses a tree. */}
      <IncomingReadingNotice ownerId={userProfile.id} garden={currentGarden} gardens={visibleProjectGardens(gardens)}
        suppressed={showRealtime || showLiveSurveyModal || showUsageGuide || !!gardenToDelete || showGardenChooser}
        onNotice={message => setToast({ message, type: 'info' })}
        onSaved={record => {
          const target = gardens.find(entry => entry.id === record.gardenId);
          if (target) updateCurrentGarden({ ...target, ph: record.ph, ec: record.ec, moisture: record.moisture,
            temperature: record.temperature, hasVerifiedReading: true, lastUpdated: record.timestamp });
        }} />

      {/* Global Consultation History Modal */}
      {showRealtime && <ReadingModal manualOnly={entryAccount} garden={currentGarden} initialTreeId={realtimeTreeId} onDeviceSelected={deviceId => { const current = currentGardenRef.current; updateCurrentGarden({ ...current, deviceId }); }} onReadingSaved={(saved) => {
        const current = currentGardenRef.current;
        if (current.id !== saved.id) return;
        updateCurrentGarden({ ...current, ph: saved.ph, ec: saved.ec, moisture: saved.moisture,
          temperature: saved.temperature, hasVerifiedReading: true, lastUpdated: saved.lastUpdated });
      }} onClose={() => setShowRealtime(false)} />}
      {showGlobalHistoryModal && (
        <ConsultationHistoryModal onClose={() => setShowGlobalHistoryModal(false)} />
      )}

      {/* Live Field Survey Modal (App ↔ Máy Đo ESP32 ↔ Vòng Lặp Tự Động) */}
      {showLiveSurveyModal && (
        <FeatureBoundary><Suspense fallback={featureLoading}>
        <LiveSurveyModal
          garden={currentGarden}
          allGardens={gardens}
          isOpen={showLiveSurveyModal}
          onClose={() => setShowLiveSurveyModal(false)}
          onSelectGarden={(targetG) => {
            setCurrentGardenId(targetG.id);
            localStorageService.saveSettings({ ...settings, currentGardenId: targetG.id });
          }}
          onSessionComplete={(session) => {
            setToast({
              message: `Đã hoàn thành và lưu trữ thành công buổi khảo sát vườn ${session.gardenCode} (${session.completedTrees.length} gốc cây)!`,
              type: 'success'
            });
          }}
        />
        </Suspense></FeatureBoundary>
      )}

      {chatGuide && <GuidedTour key={chatGuide.scope} steps={chatGuideSteps} label="Hướng dẫn" initialPlaying={false} zIndex={180} onNavigate={navigateChatGuide} onStepChange={changeChatGuideStep} onClose={()=>closeChatGuide(false)} onFinish={()=>closeChatGuide(true)} finishLabel="Về trợ lý"/>}
      {showUsageGuide && (
        <UsageGuideModal
          onReplayBasics={() => { setShowUsageGuide(false); setShowFirstUseGuide(true); }}
          initialMode={usageGuideMode}
          onClose={closeUsageGuide}
          onNavigate={setActiveTab}
        />
      )}

      {gardenToDelete&&<DeleteGardenDialog garden={gardenToDelete} onDelete={deleteGarden} onClose={()=>setGardenToDelete(null)}/>}
      {/* Fixed Bottom Navigation */}
      {!showGardenChooser && <BottomNav
        activeTab={activeTab}
        onTabChange={t=>{setWorkspaceAssistant(false);setShowGardenChooser(false);setSimulatorOpen(false);setSimulationActive(false);if(t==='gardens'){setSelectedTreeId(undefined);setGardenNavRevision(n=>n+1);}setActiveTab(t);}}
        assistantActive={workspaceAssistant&&(activeTab==='crs_management'||activeTab==='care_management')}
        hasUnreadAlert={false}
      />}

    </div>
  );
}
