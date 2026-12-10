import {CurrentCRSTimeline} from './CurrentCRSTimeline';
import {phiYenReview} from '../data/phiYenReadings';
import {researchRecordLabel} from '../services/fptResearchGarden';
import {scopedTreeMeasurements} from '../services/gardenLayout';
import {TreeMetricCharts} from './TreeMetricCharts';
import {TuanTuongTreeHistory} from './TuanTuongTreeHistory';
import {tuanTuongGroupForTree} from '../services/tuanTuongTrees';
import React,{useState} from 'react';
import {ResponsiveContainer,LineChart,Line,XAxis,YAxis,Tooltip} from 'recharts';
import type {Garden} from '../types';
import type {TreeLocation,DetailedMeasurement} from '../services/roomStorageService';
import {treeLimePending,effectiveTreeGarden} from '../services/treeCareContext';
import {limingSummary} from '../services/gardenLiming';
import {gardenSoilLabel} from '../config/soilParams';
import {TreeCRSAssistant} from './TreeCRSAssistant';
import {CdResearchPanel} from './CdResearchPanel';
import {EvidenceSolutionsPanel} from './EvidenceSolutionsPanel';
import {RecheckResultCard} from './RecheckResultCard';
export function SavedCRSHistory({records}:{records:DetailedMeasurement[]}) {
 const saved=[...records].filter(r=>!phiYenReview(r).excluded&&!r.researchSource&&Number.isFinite(r.timestamp)&&r.crs!==null&&Number.isFinite(r.crs)).sort((a,b)=>a.timestamp-b.timestamp);
 const versions=[...new Set(saved.map(r=>r.crsVersion||r.indexVersion||'Chưa ghi phiên bản'))];
 return <div className="space-y-3">{versions.map((version,versionIndex)=>{const rows=saved.filter(r=>(r.crsVersion||r.indexVersion||'Chưa ghi phiên bản')===version).map(r=>({at:new Date(r.timestamp).toLocaleString('vi-VN'),crs:r.crs}));return <section key={version} className="rounded-xl border p-3"><b>Điểm CRS đã lưu · nhóm {versionIndex+1}</b><p className="text-xs text-slate-600">{rows.length} lần đo · tách riêng từng phiên bản</p><div className="h-40" role="img" aria-label={`Lịch sử điểm CRS đã lưu nhóm ${versionIndex+1}`}><ResponsiveContainer width="100%" height="100%"><LineChart data={rows}><XAxis dataKey="at" hide/><YAxis width={32} domain={[0,100]}/><Tooltip/><Line dataKey="crs" name="CRS đã lưu" stroke="#64748b" dot isAnimationActive={false} connectNulls={false}/></LineChart></ResponsiveContainer></div></section>;})}</div>;
}
export function TreeCRSPanel({garden,tree,records:inputRecords,onAssistant,resultOnly=false,onSolutions}:{garden:Garden;tree:TreeLocation;records:DetailedMeasurement[];onAssistant?:()=>void;resultOnly?:boolean;onSolutions?:()=>void}) {
 const profile=effectiveTreeGarden(garden,tree);
 const records=scopedTreeMeasurements(inputRecords,garden.id,tree.id);
 const [tab,setTab]=useState('history'),pending=treeLimePending(garden,tree);

 if(resultOnly)return <div className="space-y-3"><CdResearchPanel garden={profile} treeId={tree.id} records={records} onSolutions={onSolutions}/><details className="cdg-disclosure"><summary>Lịch sử CRS đã lưu</summary><SavedCRSHistory records={records}/></details></div>;
 return <div className="cdg-crs-panel space-y-3"><nav className="cdg-section-tabs" aria-label="Các phần CRS">{[['history','Quản lý CRS'],['solutions','Hướng dẫn từng bước'],['charts','Đồ thị'],['texture','Sa cấu vườn'],['lime','Vôi của vườn'],['assistant','Trợ lý CRS']].map(([id,label])=><button key={id} aria-pressed={tab===id} className={`min-h-12 shrink-0 rounded-xl border px-3 font-bold ${tab===id?'bg-emerald-900 text-white':'bg-white'}`} onClick={()=>id==='assistant'&&onAssistant?onAssistant():setTab(id)}>{label}</button>)}</nav>
 <div key={tab} className="cdg-module-content space-y-5">
 {tab==='solutions'&&<EvidenceSolutionsPanel garden={garden} tree={tree} reading={[...records].sort((a,b)=>b.timestamp-a.timestamp)[0]} records={records}/>}
 {tab==='history'&&<section className="space-y-3"><RecheckResultCard garden={profile} tree={tree} records={records}/><TuanTuongTreeHistory gardenId={garden.id} treeId={tree.id}/>{records.length||!tuanTuongGroupForTree(garden.id,tree.id)?<CdResearchPanel garden={profile} treeId={tree.id} records={records}/>:<p className="text-sm text-slate-600">CRS theo từng số đo gốc ở trên; đo và lưu thêm nếu muốn xem kết quả của lần đo mới.</p>}{records.some(r=>!r.cdAnalysis)&&<h3 className="font-bold">Điểm lịch sử cũ · giữ nguyên phiên bản</h3>}<CurrentCRSTimeline garden={profile} records={records}/><SavedCRSHistory records={records}/>{!records.length&&<p>Chưa có lần đo mới lưu trên máy.</p>}{records.filter(r=>!r.cdAnalysis).map(r=><article key={r.id} className="rounded-xl border p-3"><b>{r.crs==null?'Chưa có số liệu':`${r.crs.toLocaleString('vi-VN',{maximumFractionDigits:2})}/100`}</b><p className="text-sm">{researchRecordLabel(r)}</p><p className="text-sm text-slate-600">Phân rã điểm: chưa có dữ liệu phân rã lưu kèm.</p></article>)}</section>}
 {tab==='charts'&&<><CurrentCRSTimeline garden={profile} records={records}/><TreeMetricCharts records={records} includeNutrients/></>}{tab==='texture'&&<section className="space-y-3"><h3 className="text-xl font-extrabold">{gardenSoilLabel(garden)}</h3><p>Sa cấu chung của vườn, nhập một lần và áp dụng cho mọi cây.</p><p className="text-sm text-slate-600">Nếu chưa xác định, bổ sung trong hồ sơ vườn.</p></section>}
 {tab==='lime'&&<section className="space-y-3"><h3 className="text-xl font-extrabold">Vôi áp dụng cho cây</h3><p>{limingSummary(profile.limingHistory)}</p>{pending&&<p className="rounded-xl bg-amber-50 p-3">Vôi đang phản ứng; theo dõi và đo lại trước khi quyết định.</p>}<p className="text-sm text-slate-600">Sửa lịch sử riêng trong hồ sơ cây hoặc dùng lịch sử chung của vườn.</p></section>}
 {tab==='assistant'&&<TreeCRSAssistant garden={garden} tree={tree}/>}
 </div>
 <p className="text-xs text-slate-600">CRS không phải kết quả xét nghiệm cadimi. Thông tin tham khảo, nên hỏi cán bộ khuyến nông.</p></div>;
}
