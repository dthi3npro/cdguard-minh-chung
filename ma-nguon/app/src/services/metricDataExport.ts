import {researchRecordLabel} from './fptResearchGarden';
import type {DetailedMeasurement} from './roomStorageService';
import {METRIC_VISUALS,validMetricValue,type VisualMetric} from '../config/metricVisuals';
function cell(value:unknown){let text=String(value??'');if(typeof value==='string'&&/^\s*[=+\-@]/.test(text))text="'"+text;return '"'+text.replace(/"/g,'""')+'"';}
/** Export original readings and source fields; never export chart averages as raw measurements. */
export function metricDataCSV(records:DetailedMeasurement[],metric:VisualMetric){
 const nutrient=['n','p','k'].includes(metric),key=metric as 'n'|'p'|'k',field=metric==='temp'?'temperature':metric;
 const header=['Mã bản ghi','Mã vườn','Mã cây','Tên cây','Góc đo','Thời gian đo gốc (ms)','Ngày giờ đo',METRIC_VISUALS[metric].label,'Đơn vị','Nguồn ghi nhận',...(nutrient?['Giá trị cảm biến ban đầu']:[]),'Nhóm thí nghiệm','Lượt A/B','File nguồn','Ô pH'];
 const rows=records.map(r=>[r.id,r.gardenId,r.spotId,r.locationName,r.corner??'',r.timestamp,researchRecordLabel(r),validMetricValue(metric,r[field])?r[field]:'',METRIC_VISUALS[metric].unit||'Chưa ghi đơn vị',nutrient?r.nutrientSources?.[key]??'unknown':'unknown',...(nutrient?[r.sensorNutrients?.[key]??'']:[]),r.researchSource?.groupId??'',r.researchSource?.replicate??'',r.researchSource?.sourceFile??'',r.researchSource?.phCell??'']);
 return '\uFEFF'+[header,...rows].map(row=>row.map(cell).join(',')).join('\r\n');
}
export function downloadMetricCSV(records:DetailedMeasurement[],metric:VisualMetric){
 const url=URL.createObjectURL(new Blob([metricDataCSV(records,metric)],{type:'text/csv;charset=utf-8'}));
 const anchor=document.createElement('a');anchor.href=url;anchor.download=`CDGuard_${metric}_${new Date().toISOString().slice(0,10)}.csv`;document.body.appendChild(anchor);anchor.click();anchor.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
