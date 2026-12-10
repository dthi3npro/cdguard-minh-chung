import React,{useEffect,useMemo,useState} from 'react';
import {FlaskConical,Radio,ArrowUpRight} from 'lucide-react';
import type {Garden} from '../types';
import {roomStorageService,type DetailedMeasurement} from '../services/roomStorageService';
import {gardenFieldRows,gardenFieldSummary,gardenFieldCrsSummary} from '../services/gardenFieldData';
import {readingPhIndex} from '../services/phIndex';
import {listManualPhForTree,subscribeManualPh} from '../services/manualPhStorage';
import {evaluateReadingQuality} from '../utils/crsCalculator';
import {crsFromPH,cdFromCRS,crsResearchBand,MODEL_PH_DOMAIN} from '../utils/cdResearchModel';
import {evaluateDurianRules,mockGardens,stages,type Stage,type SensorScenario} from '../config/cdguard_rules_engine';
import {DurianRuleCards} from '../components/DurianRuleCards';
import {DssSheet} from '../components/DssSheet';
const text=(v:number|null,digits=2)=>v===null||!Number.isFinite(v)?'—':v.toLocaleString('vi-VN',{maximumFractionDigits:digits});
const stageMap:Record<string,Stage>={ra_dot:'vegetative_growth',xiet_nuoc:'floral_induction',ra_hoa:'flowering_fruit_set',nuoi_trai:'fruit_development',sau_thu_hoach:'post_harvest_recovery'};
const shortStages:Record<Stage,string>={vegetative_growth:'Sinh dưỡng',floral_induction:'Làm bông',flowering_fruit_set:'Xổ nhụy',fruit_development:'Nuôi trái',post_harvest_recovery:'Phục hồi'};
type HomeReading=Pick<DetailedMeasurement,'id'|'gardenId'|'spotId'|'ph'|'timestamp'|'simulated'|'synthetic'|'recordedInField'|'deviceId'|'isTestData'|'notes'|'ecMethod'|'moistureMethod'|'qualityFlags'|'researchSource'>&{ec:number|null;moisture:number|null};
export function homeDssSnapshot(garden:Garden,rows:HomeReading[],treeIds:string[]){
 const ids=new Set(treeIds);
 const own=rows.filter(r=>r.gardenId===garden.id&&ids.has(r.spotId)&&!r.researchSource&&!r.simulated&&!r.synthetic&&!r.isTestData&&!/^demo[-_]|^vuon-c-/i.test(r.id)&&!/mô phỏng|minh họa/i.test(r.notes||''));
 if(!own.length&&gardenFieldRows(garden.id).length){
  const source=gardenFieldSummary(garden.id),crs=gardenFieldCrsSummary(garden.id);
  return {hasData:true,ph:source.ph,ec:source.ec,moisture:source.moisture,vwc:null,ecVerified:false,crs:crs.mean,crsCount:crs.count,count:crs.total,historical:true};
 }
 const latest=new Map<string,HomeReading>();
 for(const row of [...own].sort((a,b)=>b.timestamp-a.timestamp))if(!latest.has(row.spotId))latest.set(row.spotId,row);
 const valid=[...latest.values()].filter(r=>Number.isFinite(r.ph)&&Number.isFinite(r.timestamp)&&r.timestamp>0&&!evaluateReadingQuality({...r,ec:r.ec??NaN,moisture:r.moisture??NaN}).isSuspectReading);
 const mean=(key:'ph'|'ec'|'moisture')=>{const values=valid.map(r=>r[key]).filter(v=>typeof v==='number'&&Number.isFinite(v));return values.length?values.reduce((a,b)=>a+b,0)/values.length:null;};
 const ecKnown=valid.length>0&&valid.every(r=>r.ecMethod==='bulk_probe')&&garden.careProfile?.ecChannelVerified===true&&!!garden.careProfile.ecVerificationReference?.trim();
 const vwcKnown=valid.length>0&&valid.every(r=>r.moistureMethod==='volumetric');
 const scores=valid.map(row=>readingPhIndex(garden,row).analysis?.crsDisplay).filter((v):v is number=>typeof v==='number'&&Number.isFinite(v));
 const crs=scores.length?scores.reduce((a,b)=>a+b,0)/scores.length:null;
 const legacy=!own.length&&!garden.researchDataset&&garden.id!=='demo-vuon-c'&&garden.hasVerifiedReading===true;
 return {hasData:own.length>0||legacy,ph:legacy?garden.ph:mean('ph'),ec:legacy?garden.ec:mean('ec'),moisture:legacy?garden.moisture:mean('moisture'),vwc:vwcKnown?mean('moisture'):null,ecVerified:ecKnown,crs:legacy&&garden.ph>=MODEL_PH_DOMAIN[0]&&garden.ph<=MODEL_PH_DOMAIN[1]&&!evaluateReadingQuality(garden).isSuspectReading?crsFromPH(garden.ph):crs,crsCount:scores.length,count:valid.length,historical:false};
}
interface Props {
 garden:Garden;onOpenGarden:(treeId?:string)=>void;onMeasure:(treeId?:string)=>void;
 onPhoto:()=>void;onAssistant:()=>void;onOpenAlerts?:()=>void;onTutorial?:()=>void;onChooseGarden?:()=>void;
 onOpenCRS:(treeId?:string)=>void;onOpenCare:(treeId?:string)=>void;
 simulatorOpen?:boolean;onCloseSimulator?:()=>void;onSimulationChange?:(active:boolean)=>void;onUpdateGarden?:(garden:Garden)=>void;
}
export const TodayTab:React.FC<Props>=({garden,onMeasure,onOpenGarden,onOpenCRS,onOpenCare,simulatorOpen=false,onCloseSimulator,onSimulationChange,onUpdateGarden})=>{
 const [revision,refresh]=useState(0);
 const [stage,setStage]=useState<Stage>(stageMap[garden.careProfile?.stage||'']||'vegetative_growth');
 const [stageConfirmed,setStageConfirmed]=useState(!!stageMap[garden.careProfile?.stage||'']);
 const [manualSimulation,setManualSimulation]=useState(false);
 const [input,setInput]=useState<SensorScenario>(()=>({...mockGardens[0].scenario,stage:stageMap[garden.careProfile?.stage||'']||'vegetative_growth'}));
 useEffect(()=>{const reload=()=>refresh(v=>v+1);const unsub=roomStorageService.subscribeTreeLocations(reload),manual=subscribeManualPh(reload);window.addEventListener('cdguard:measurements-changed',reload);window.addEventListener('focus',reload);return()=>{unsub();manual();window.removeEventListener('cdguard:measurements-changed',reload);window.removeEventListener('focus',reload);};},[garden.id]);
 const {snapshot,loadError}=useMemo(()=>{try{const trees=roomStorageService.getTreeLocations(garden.id);return {snapshot:homeDssSnapshot(garden,[...roomStorageService.getMeasurements(garden.id),...trees.flatMap(tree=>listManualPhForTree(garden.id,tree.id).map(row=>({...row,spotId:row.treeId,ec:null,moisture:null,recordedInField:true,simulated:false})))],trees.map(t=>t.id)),loadError:''};}catch(error){return {snapshot:null,loadError:(error as Error).message};}},[garden,revision]);
 const simulated=manualSimulation||!loadError&&!snapshot?.hasData;
 useEffect(()=>onSimulationChange?.(simulated),[simulated,onSimulationChange]);
 const values=simulated?{ph:input.ph,ec:input.ec,vwc:input.vwc,moisture:input.vwc}:snapshot;
 const ph=values?.ph??null,ec=values?.ec??null,vwc=values?.vwc??null;
 const result=ph!==null&&ec!==null&&vwc!==null&&(simulated||stageConfirmed&&snapshot?.ecVerified)?evaluateDurianRules({ph,ec,vwc,znDeficient:simulated?input.znDeficient:null,stage}):null;
 const crs=simulated?result?.crs??null:snapshot?.crs??null,band=crsResearchBand(crs);
 const missing=[...(!simulated&&!stageConfirmed?['giai đoạn sinh trưởng']:[]),...(!simulated&&!snapshot?.ecVerified?['EC đất đã đối chiếu']:[]),...(vwc===null?['VWC theo thể tích']:[])];
 const change=(value:Partial<SensorScenario>)=>{setManualSimulation(true);setInput(old=>({...old,...value}));};
 const chooseStage=(id:Stage)=>{setStage(id);setStageConfirmed(true);if(!simulated&&onUpdateGarden){const careStage=Object.entries(stageMap).find(([,value])=>value===id)?.[0] as NonNullable<Garden['careProfile']>['stage'];onUpdateGarden({...garden,careProfile:{...garden.careProfile,stage:careStage}});}};
 return <div className="dss-root dss-home" data-guide="today-home"><div className="dss-container">
  <div className="dss-home-context"><span>{simulated?'Dữ liệu minh họa · không lưu Firebase':snapshot?.historical?'Dữ liệu gốc lịch sử · xem chi tiết theo cây':`Số đo đã lưu · ${snapshot?.count||0} cây đủ điều kiện`}</span>{manualSimulation&&snapshot?.hasData&&<button type="button" onClick={()=>setManualSimulation(false)}>Dùng dữ liệu thật</button>}</div>
  {loadError&&<p role="alert">Không đọc được số đo: {loadError}. Chưa chuyển sang dữ liệu mẫu.</p>}
  <section className="dss-stage-section" aria-label="Giai đoạn sinh trưởng"><div className="dss-stage-chips" role="group" aria-label="Chọn giai đoạn">{(Object.keys(stages) as Stage[]).map(id=><button type="button" key={id} aria-pressed={stage===id&&(simulated||stageConfirmed)} onClick={()=>chooseStage(id)}>{shortStages[id]}</button>)}</div></section>
  <div className="dss-main-grid"><div className="dss-overview">
   <section className="dss-crs-card" aria-label="Trạng thái CRS"><span className="dss-eyebrow">CRS (Dự đoán độ linh động Cadimi)</span><div className="dss-crs-number"><strong style={{color:band.color}}>{text(crs)}</strong><span>/100</span></div>{!simulated&&<p className="dss-home-scope">Trung bình CRS · {snapshot?.crsCount||0} cây có số tính được</p>}<p className="dss-crs-band">{crs===null?'Chưa đủ căn cứ':band.label}</p><div className="dss-score-track" role={crs===null?'img':'meter'} aria-label={crs===null?'CRS chưa đủ căn cứ':'CRS /100'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={crs??undefined}><span style={{width:`${Math.min(100,Math.max(0,crs??0))}%`,background:band.color}}/></div><p className="dss-summary">{result?result.primary.title:missing.length?'Bổ sung phương pháp đo để chọn đúng việc.':'Kiểm tra số đo trước khi chọn việc.'}</p><button className="dss-home-link" data-guide="home-crs" type="button" onClick={()=>onOpenCRS()}>Chi tiết CRS<ArrowUpRight size={16}/></button></section>
   <section className="dss-metrics" aria-label="Bốn chỉ số chính">
    <article className="dss-metric" data-dss-metric="ph"><span>pH đất</span><strong>{text(ph)}</strong><small>{ph===null?'Chưa đo':ph<5.5?'Đất chua':ph>6.8?'pH cao':'Dải tham khảo'}</small></article>
    <article className="dss-metric" data-dss-metric="ec"><span>EC <small>mS/cm</small></span><strong>{text(ec)}</strong><small>{simulated||snapshot?.ecVerified?ec!==null&&ec>1.5?'Vượt mốc 1,5':'Dải ma trận':'Chưa đối chiếu phương pháp'}</small></article>
    <article className="dss-metric" data-dss-metric="vwc"><span>{vwc===null?'Ẩm đầu dò':'Độ ẩm VWC'} <small>%</small></span><strong>{text(values?.moisture??null,1)}</strong><small>{vwc===null?'Chưa xác nhận VWC':vwc>85?'Cần thoát nước':vwc<45&&stage!=='floral_induction'?'Kiểm tra khô':'Theo giai đoạn'}</small></article>
    <article className="dss-metric" data-dss-metric="cd"><span>Cd dự đoán <small>µg/kg</small></span><strong>{text(crs===null?null:cdFromCRS(crs),4)}</strong><small>Zn: {simulated?input.znDeficient===null?'chưa có dữ kiện':input.znDeficient?'báo cáo thiếu':'không báo thiếu':'chưa có dữ kiện'}</small></article>
   </section>
  </div><DurianRuleCards result={result} crs={crs} simulated={simulated} showStatus={false} missingChannels={missing} ph={ph}/></div>
  <div className="dss-home-shortcuts"><button type="button" data-guide="measure-soil" onClick={()=>onMeasure()}><Radio size={18}/>Đo đất nhanh</button><button type="button" onClick={()=>onOpenGarden()}>Vườn & Đo<ArrowUpRight size={16}/></button><button type="button" data-guide="home-care" onClick={()=>onOpenCare()}>Chăm sóc cây<ArrowUpRight size={16}/></button></div>
 </div>{simulatorOpen&&<DssSheet title="Simulator" onClose={()=>onCloseSimulator?.()}><p className="dss-sheet-intro">Dữ liệu minh họa. Kéo để thử, không lưu vào vườn hoặc Firebase.</p><div className="dss-simulator-fields">{([{id:'ph',label:'pH đất',min:3,max:9,step:.01},{id:'ec',label:'EC đất',min:0,max:5,step:.01},{id:'vwc',label:'Độ ẩm VWC',min:0,max:100,step:1}] as const).map(s=><label key={s.id}><span><strong>{s.label}</strong><output>{text(input[s.id])}</output></span><input type="range" aria-label={s.label} min={s.min} max={s.max} step={s.step} value={input[s.id]} onChange={e=>change({[s.id]:e.target.valueAsNumber})}/></label>)}<label>Thiếu kẽm (Zn)<select aria-label="Báo cáo thiếu kẽm" value={input.znDeficient===null?'unknown':input.znDeficient?'yes':'no'} onChange={e=>change({znDeficient:e.target.value==='unknown'?null:e.target.value==='yes'})}><option value="unknown">Chưa có kết quả</option><option value="no">Không báo thiếu</option><option value="yes">Có báo cáo thiếu</option></select></label></div><button type="button" className="dss-reset" onClick={()=>{setManualSimulation(false);onCloseSimulator?.();}}><FlaskConical size={17}/>{snapshot?.hasData?'Tắt Simulator · Dùng dữ liệu thật':'Đóng Simulator'}</button></DssSheet>}</div>;
};
