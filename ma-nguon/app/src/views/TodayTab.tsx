import {gardenFieldRows,gardenFieldSummary} from '../services/gardenFieldData';
import {tuanTuongTreeSummary} from '../services/tuanTuongTrees';
import {gardenOverviewValues,gardenOverviewRecords} from '../services/gardenOverview';
import {HomeManagementCards,latestHomeReading} from '../components/HomeManagementCards';
import {TodayNavigator} from '../components/TodayNavigator';
import {gardenCareRows} from '../components/GardenCareMap';
import {TreeSoilCareChecklist} from '../components/TreeSoilCareChecklist';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, ArrowLeftRight, ClipboardList, Leaf, MessageCircle, Radio, ShieldCheck, X, CircleHelp } from 'lucide-react';
import { Garden } from '../types';
import { roomStorageService, type DetailedMeasurement } from '../services/roomStorageService';
import { FieldTask, fieldJournal } from '../services/fieldJournalService';
import { evaluateReadingQuality } from '../utils/crsCalculator';
import {listManualPhForGarden,manualPhToMeasurement,subscribeManualPh} from '../services/manualPhStorage';
import {effectiveTreeGarden} from '../services/treeCareContext';
import {scopedTreeMeasurements} from '../services/gardenLayout';

interface Props {
  garden: Garden;
  gardenHistoryReadings?: DetailedMeasurement[];
  onOpenHistory?: () => void;
  onOpenGarden: (treeId?: string) => void;
  onMeasure: (treeId?: string) => void;
  onPhoto: () => void;
  onAssistant: () => void;
  onOpenAlerts?: () => void;
  onTutorial?: () => void;
  onChooseGarden?: () => void;
  onOpenCRS: (treeId?:string,tab?:'result'|'solutions') => void;
  onOpenCare: (treeId?:string,tab?:'result'|'solutions') => void;
}

export const TodayTab: React.FC<Props> = ({ garden, gardenHistoryReadings=[], onOpenHistory, onOpenGarden, onMeasure, onAssistant, onOpenAlerts, onOpenCRS, onOpenCare, onTutorial, onChooseGarden }) => {
  const [homeTreeId,setHomeTreeId]=useState('');
  const [taskTreeId,setTaskTreeId]=useState('');
  const taskDialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{setHomeTreeId('');setTaskTreeId('');},[garden.id]);
  const [revision, refresh] = useState(0);
  const [tasks, setTasks] = useState<FieldTask[]>([]);
  const [error, setError] = useState('');
  const [taskFeedback,setTaskFeedback]=useState<{text:string;error:boolean}>();
  useEffect(() => {
    const reload = () => {
      refresh(value => value + 1);
      try { setTasks(fieldJournal.listTasks(garden.id)); setError(''); }
      catch (e) { setError((e as Error).message); }
    };
    reload();
    const trees = roomStorageService.subscribeTreeLocations(reload);
    const journal = fieldJournal.subscribe(reload);
    const manual = subscribeManualPh(reload);
    window.addEventListener('focus', reload);
    window.addEventListener('cdguard:measurements-changed', reload);
    return () => { trees(); journal(); manual(); window.removeEventListener('focus', reload);window.removeEventListener('cdguard:measurements-changed',reload); };
  }, [garden.id]);
  void revision;
  const trees = roomStorageService.getTreeLocations(garden.id);
  const sourceRows=gardenFieldRows(garden.id);
  const records = roomStorageService.getMeasurements(garden.id).filter(record => record.gardenId === garden.id && !record.simulated && !/^demo[-_]/i.test(record.id) && !/mô phỏng/i.test(record.notes || ''));
  const savedIds = new Set(records.map(record=>record.id));
  const names=new Map(trees.map(tree=>[tree.id,tree.name]));
  for(const row of listManualPhForGarden(garden.id)){
    if(names.has(row.treeId)&&!savedIds.has(row.id)){
      records.push(manualPhToMeasurement(row,names.get(row.treeId)));
      savedIds.add(row.id);
    }
  }
  records.sort((a,b)=>b.timestamp-a.timestamp);
  const unassigned = gardenHistoryReadings.filter(record=>record.gardenId===garden.id && !record.spotId && !savedIds.has(record.id));
  const datedCount = unassigned.length + records.length;
  const sourceCountOutsideCharts = sourceRows.filter(row=>!savedIds.has(row.id)).length;
  const originalCount = datedCount + sourceCountOutsideCharts;
  const latest = new Map<string, typeof records[number]>();
  records.forEach(record => { if (!latest.has(record.spotId)) latest.set(record.spotId, record); });
  const recent = latestHomeReading(records,garden.id,trees.map(t=>t.id));
  const concerns = trees.filter(tree => { const record = latest.get(tree.id); return record && evaluateReadingQuality(record).isSuspectReading; });
  const pending = tasks.filter(task => task.status === 'todo')
    .sort((a,b)=>(a.dueAt??Number.MAX_SAFE_INTEGER)-(b.dueAt??Number.MAX_SAFE_INTEGER));
  const taskTree=trees.find(tree=>tree.id===taskTreeId);
  const taskGarden=taskTree?effectiveTreeGarden(garden,taskTree):null;
  const stale = recent && Date.now() - recent.timestamp > 7 * 86400000;
  const suggestions: { title: string; detail: string; onClick: () => void }[] = [];
  if (concerns.length) suggestions.push({ title: `Kiểm tra số đo của ${concerns.length} cây`, detail: 'Có mẫu cần kiểm tra', onClick: () => onOpenGarden(concerns[0].id) });
  if (!recent || stale) suggestions.push({ title: recent ? 'Cập nhật số đo của vườn' : 'Lưu số đo đầu tiên', detail: 'Chọn cây → đo → lưu', onClick: () => onMeasure(homeTreeId || undefined) });
  const completeTask=(task:FieldTask)=>{
    try{fieldJournal.completeTask(task.id);setTaskFeedback({text:`Đã xong · ${task.title}`,error:false});}
    catch(cause){setTaskFeedback({text:cause instanceof Error?cause.message:'Chưa lưu được trạng thái công việc.',error:true});}
  };
  const openTasks=()=>{
    const id=homeTreeId||gardenCareRows(garden,trees,records)[0]?.tree.id||'';
    setTaskTreeId(id);
    setTaskFeedback(undefined);
    taskDialog.current?.showModal();
  };

  return <div className="cdg-today cdg-today-compact" data-guide="today-home">
    <header className="cdg-home-heading"><div className="min-w-0"><h1>Hôm nay làm gì?</h1><time>{new Date().toLocaleDateString('vi-VN',{day:'numeric',month:'numeric'})}</time></div><span className="cdg-home-heading-tools">{onChooseGarden&&<button type="button" className="cdg-home-change-garden" aria-label="Đổi vườn hoặc xem các vườn đã lưu" title="Đổi vườn · Xem các vườn đã lưu" onClick={onChooseGarden}><ArrowLeftRight size={17}/><span>Đổi vườn</span></button>}{onTutorial&&<button type="button" aria-label="Hướng dẫn Hôm nay" onClick={onTutorial}><CircleHelp size={21}/></button>}</span></header>
    <section data-guide="today-actions" className="cdg-home-actions" aria-label="Thao tác nhanh">
      <button className="cdg-quick-action is-measure" data-guide="measure-soil" onClick={()=>onMeasure(homeTreeId||undefined)}><Radio/>Đo đất</button>
      <button className="cdg-quick-action is-chat" onClick={onAssistant}><MessageCircle/>Hỏi trợ lý</button>
    </section>
    <button type="button" className="cdg-home-tasks" onClick={openTasks}><ClipboardList size={20}/><b>Việc cần làm</b><span>{pending.length?`${pending.length} việc đã lưu`:'Xem lịch và việc chăm đất'}</span><ArrowUpRight size={17}/></button>
    <TodayNavigator garden={garden} trees={trees} records={records} treeId={homeTreeId||undefined} onOpenCRS={id=>onOpenCRS(id,'solutions')} onOpenCare={id=>onOpenCare(id,'solutions')}/>
    {error&&<p role="alert" className="text-xs text-red-700">{error}</p>}
    <label className="cdg-home-tree"><span>Đang xem</span><select aria-label="Cây đang xem trên trang chủ" value={trees.some(t=>t.id===homeTreeId)?homeTreeId:''} onChange={e=>setHomeTreeId(e.target.value)}><option value="">Toàn vườn · Tổng quan</option>{trees.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
    {(() => {

      const overviewSummary = !homeTreeId ? (records.length || unassigned.length
        ? gardenOverviewValues([...gardenOverviewRecords(records,garden.id,trees.map(t=>t.id)), ...unassigned]).values
        : sourceRows.length ? gardenFieldSummary(garden.id) : {}) : undefined;
      const reading = latestHomeReading(records,garden.id,[homeTreeId]);
      const scopeLabel = homeTreeId
        ? unassigned.length ? `Số đo riêng của cây · ${unassigned.length} số đo gốc chưa gán cây` : undefined
        : datedCount ? `Toàn vườn · trung bình ${datedCount} số đo có thời gian`
          : sourceRows.length&&!records.length ? `${sourceRows.length} số đo gốc · xem lịch sử theo cây`
          : 'Toàn vườn · trung bình các số đo đã lưu';
      return (
        <div className="cdg-home-management-wrap">
          <HomeManagementCards
            garden={garden}
            compact
            gardenId={garden.id}
            treeIds={trees.map(t=>t.id)}
            summary={overviewSummary}
            scopeLabel={scopeLabel}
            crop={garden.crop}
            reading={reading}
            sourceHistory={homeTreeId?tuanTuongTreeSummary(garden.id,homeTreeId):null}
            records={records}
            onCRS={() => onOpenCRS(homeTreeId || undefined)}
            onCare={() => onOpenCare(homeTreeId || undefined)}
          />
          {homeTreeId && unassigned.length>0 && <button type="button" className="cdg-secondary-button mt-2 w-full" onClick={()=>setHomeTreeId('')}>Xem đủ 7 chỉ số toàn vườn</button>}
        </div>
      );
    })()}
    <footer className="cdg-home-footer"><button type="button" onClick={()=>originalCount&&onOpenHistory?onOpenHistory():onOpenGarden()}><Leaf size={17}/><span>{originalCount?`${originalCount} số đo gốc`:sourceRows.length?`${sourceRows.length} số đo gốc`:<><b>{trees.length}</b>{garden.researchDataset?' đại diện · ':' cây · '}{latest.size}{garden.researchDataset?' lượt nhập':' đã đo'}</>}</span><ArrowUpRight size={15}/></button>{onOpenAlerts&&<button type="button" onClick={onOpenAlerts}><ShieldCheck size={18}/>Cảnh báo</button>}</footer>
    <dialog ref={taskDialog} onClose={()=>setTaskTreeId('')} className="cdg-home-task-dialog cdg-checklist-dialog" aria-labelledby="today-task-title">
      <header><div><h2 id="today-task-title">Việc cần làm</h2><p>{garden.name}</p></div><button type="button" aria-label="Đóng việc cần làm" onClick={()=>taskDialog.current?.close()}><X size={22}/></button></header>
      <div className="space-y-4 p-4">
        <section className="space-y-2" aria-labelledby="today-saved-tasks-title">
          <h3 id="today-saved-tasks-title" className="font-extrabold">Lịch hẹn · {pending.length} việc chờ</h3>
          {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
          {taskFeedback&&<p role={taskFeedback.error?'alert':'status'} className={`text-sm ${taskFeedback.error?'text-red-700':'text-emerald-800'}`}>{taskFeedback.text}</p>}
          {!pending.length&&!error&&<p className="text-sm text-slate-600">Chưa có việc đang chờ.</p>}
          {pending.map(task=>{
            const solutionTask=task.treeId&&/^(solution-|lime-followup:)/.test(task.recommendationKey??'');
            return <div key={task.id} className="grid grid-cols-[minmax(0,1fr)_44px] items-start rounded-xl border border-emerald-100 px-2 py-1">
              <details className="min-w-0 text-sm">
                <summary className="min-h-11 cursor-pointer py-2 font-bold [overflow-wrap:anywhere]">
                  {task.title}
                  <small className="block font-normal text-slate-600">{(task.treeId&&names.get(task.treeId))||garden.name}{task.dueAt?` · Hẹn ${new Date(task.dueAt).toLocaleDateString('vi-VN')}`:''}</small>
                </summary>
                {task.detail&&<p className="whitespace-pre-line text-sm leading-relaxed">{task.detail}</p>}
                <button type="button" className="cdg-secondary-button my-2" onClick={()=>{taskDialog.current?.close();if(solutionTask)onOpenCRS(task.treeId,'solutions');else onOpenGarden(task.treeId);}}>{solutionTask?'Mở giải pháp':task.treeId?'Mở hồ sơ cây':'Mở vườn'}</button>
              </details>
              <label className="grid min-h-11 min-w-11 cursor-pointer place-items-center">
                <input type="checkbox" className="size-5 accent-emerald-800" aria-label={`Đánh dấu xong: ${task.title}`} checked={false} onChange={()=>completeTask(task)}/>
              </label>
            </div>;
          })}
        </section>
        {taskTree&&taskGarden&&<section className="space-y-2" aria-label="Việc chăm sóc đất theo cây">
          {trees.length>1&&<label className="flex items-center gap-2 text-sm font-bold">Cây cần chăm sóc
            <select value={taskTree.id} onChange={event=>setTaskTreeId(event.target.value)} className="min-h-11 min-w-0 flex-1 rounded-xl border border-emerald-200 px-2">
              {trees.map(tree=><option key={tree.id} value={tree.id}>{tree.name}</option>)}
            </select>
          </label>}
          <React.Fragment key={taskTree.id}><TreeSoilCareChecklist garden={taskGarden} treeId={taskTree.id} treeName={taskTree.name}
            records={scopedTreeMeasurements(records,garden.id,taskTree.id)} stage={taskGarden.careProfile?.stage}/></React.Fragment>
        </section>}
        {suggestions.length>0&&<section className="space-y-2" aria-labelledby="today-task-suggestions">
          <h3 id="today-task-suggestions" className="font-extrabold">Gợi ý từ số đo</h3>
          {suggestions.map(action=><button type="button" key={action.title} onClick={()=>{taskDialog.current?.close();action.onClick();}} className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-emerald-100 p-2 text-left"><Leaf size={18} aria-hidden="true"/><span className="min-w-0 flex-1"><b className="block">{action.title}</b><small className="text-slate-600">{action.detail}</small></span><ArrowUpRight size={16} aria-hidden="true"/></button>)}
        </section>}
      </div>
    </dialog>
  </div>;
};
