import {gardenFieldRows,gardenFieldGroups,gardenFieldSummary} from './gardenFieldData';
import type {AssistantModule} from '../config/assistantModules';
import {normalizeAssistantText} from './assistantConversation';

/** Additional read-only evidence. Source rows are not promoted to current sensor packets. */
export function assistantSourceHistory(gardenId:string,module:AssistantModule){
 const rows=gardenFieldRows(gardenId);if(!rows.length)return null;
 const eligible=rows.filter(r=>!r.excluded),summary=gardenFieldSummary(gardenId);
 return {kind:'historical-field-source',readingCount:rows.length,treeCount:gardenFieldGroups(gardenId).length,
  eligibleReadingCount:eligible.length,excludedReadingCount:rows.length-eligible.length,
  measurementTimeConfirmed:rows.every(r=>r.measuredAt!==null),
  metrics:module==='crs'?{ph:summary.ph}:{ph:summary.ph,ec:summary.ec,moisture:summary.moisture,temperature:summary.temperature},
  units:module==='crs'?{ph:'pH'}:{ph:'pH',ec:summary.ec===null?null:'dS/m',moisture:'%',temperature:'°C'},
  npk:null,liveReading:false,
  limits:['Trung bình các điểm đủ điều kiện trong dữ liệu lịch sử, không phải số đo vừa nhận.','Cây nhóm theo thứ tự bốn số đo; không suy tuổi, chiều cao, tọa độ hoặc bệnh.','EC chưa rõ đơn vị không được quy đổi; N/P/K chưa có trong nguồn này.'],
 };
}

export function sourceHistoryReply(question:string,source:ReturnType<typeof assistantSourceHistory>){
 if(!source||!/du lieu|so lieu|so do|thong so|chi so|tong quan|\bph\b|\bec\b|do am|nhiet|npk/.test(normalizeAssistantText(question)))return '';
 const fmt=(n:number)=>n.toLocaleString('vi-VN',{maximumFractionDigits:2});
 const values=Object.entries(source.metrics).flatMap(([key,n])=>n===null?[]:[`${{ph:'pH',ec:'EC',moisture:'Độ ẩm',temperature:'Nhiệt độ'}[key as keyof typeof source.metrics]||key}: ${fmt(n)}${key==='moisture'?'%':key==='temperature'?' °C':key==='ec'?' dS/m':''}`]);
 return `Vườn đã có **${source.readingCount} số đo gốc của ${source.treeCount} cây**. ${source.eligibleReadingCount} điểm đủ điều kiện; ${source.excludedReadingCount} điểm cần kiểm tra không được dùng tính trung bình.\n\nTrung bình lịch sử: ${values.join('; ')}. Đây không phải số đo vừa nhận.${!source.measurementTimeConfirmed?' Ngày giờ đo trong tệp gốc chưa được xác nhận.':''}${'ec' in source.metrics&&source.metrics.ec===null?' EC có giá trị gốc nhưng chưa xác nhận đơn vị nên chưa tính trung bình EC.':''} Chưa có N/P/K trong nguồn này; không có nghĩa là vườn chưa có số liệu.`;
}
