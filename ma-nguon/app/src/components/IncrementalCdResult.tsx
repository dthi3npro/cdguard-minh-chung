import React,{useEffect,useState} from 'react';
import type {Garden} from '../types';
import type {PhIndexReading} from './PhIndexPanel';
import {readIntegratedStudy,integratedPrediction} from '../services/incrementalCdIntegration';
import type {IncrementalStudy} from '../services/incrementalCd';
import {IncrementalLearningPanel} from './IncrementalLearningPanel';

/** Additional live prediction; never changes saved points or the baseline CRS. */
export function IncrementalCdResult({garden,reading}:{garden:Pick<Garden,'id'|'soilTexture'>;reading?:PhIndexReading}){
 const [loaded,setLoaded]=useState<{gardenId:string;study:IncrementalStudy|null}>({gardenId:'',study:null}),[error,setError]=useState('');
 useEffect(()=>{
  const refresh=()=>{try{setLoaded({gardenId:garden.id,study:readIntegratedStudy(garden.id)});setError('');}catch(cause){setLoaded({gardenId:garden.id,study:null});setError((cause as Error).message);}};
  refresh();window.addEventListener('cdguard:incremental-changed',refresh);window.addEventListener('storage',refresh);
  return()=>{window.removeEventListener('cdguard:incremental-changed',refresh);window.removeEventListener('storage',refresh);};
 },[garden.id]);
 const study=loaded.gardenId===garden.id?loaded.study:null;
 const prediction=integratedPrediction(garden,reading,study);
 return <section className="space-y-2 rounded-2xl border border-emerald-300 bg-emerald-50 p-3" aria-label="Mô hình học từ dữ liệu mới">
  <h3 className="font-extrabold">Mô hình học từ dữ liệu mới</h3>
  {prediction.candidate!==null&&<p>Cd linh động dự đoán · bản học <strong className="text-xl">{prediction.candidate.toLocaleString('vi-VN',{maximumFractionDigits:4})}</strong> µg/kg đất khô</p>}
  <p className="text-sm">{prediction.reason}</p>
  {study&&<p className="text-xs">Phiên bản {prediction.revision} · {prediction.count} mẫu đã học · CRS phía trên vẫn theo công thức hiện tại.</p>}
  {error&&<p role="alert" className="text-sm text-red-800">{error}</p>}
  <details className="cdg-disclosure"><summary>Bổ sung mẫu lab &amp; quản lý mô hình</summary><IncrementalLearningPanel gardenId={garden.id}/></details>
 </section>;
}
