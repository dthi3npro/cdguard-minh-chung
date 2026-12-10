import type {Garden} from '../types';
import type {DetailedMeasurement,TreeLocation} from '../services/roomStorageService';
import {effectiveTreeGarden} from '../services/treeCareContext';
import {evaluateGardenLimeCrsPersistence,normalizeLimingHistory} from '../services/gardenLiming';
import {readingPhIndex} from '../services/phIndex';
import {canopyRing,treeLimingScenario} from '../utils/treeLimingScenario';

const n=(value:number|null|undefined,digits=5)=>value==null?'—':value.toLocaleString('vi-VN',{maximumFractionDigits:digits});
function limeLine(lime:ReturnType<typeof normalizeLimingHistory>){
 if(lime.status!=='applied')return lime.status==='never'?'Đã xác nhận chưa bón vôi':'Chưa ghi lịch sử bón vôi';
 return [lime.product||'Chưa ghi loại vôi',lime.amountPerTreeKg!=null?`${n(lime.amountPerTreeKg)} kg/gốc`:'',
  lime.ringInnerM!=null&&lime.ringOuterM!=null?`Vành ${n(lime.ringInnerM)}–${n(lime.ringOuterM)} m`:'',
  lime.soilTilled===false?'Chỉ rải mặt':lime.soilTilled===true?`Có xới${lime.mixDepthM!=null?` ${n(lime.mixDepthM*100)} cm`:''}`:'Chưa rõ có xới',
 ].filter(Boolean).join(' · ');
}
const cases={recent:'Giả định có đợt bón còn trong kỳ theo dõi',expired:'Giả định đợt bón quá kỳ theo dõi',surface:'Giả định chỉ rải mặt',never:'Giả định chưa bón', 'high-ph':'Giả định đã bón lượng cao'};

export function TreeLimingDetails({garden,tree,records,reading,now=Date.now()}:{garden:Garden;tree:TreeLocation;records:DetailedMeasurement[];reading?:DetailedMeasurement;now?:number}){
 const profile=effectiveTreeGarden(garden,tree),lime=normalizeLimingHistory(profile.limingHistory);
 const status=evaluateGardenLimeCrsPersistence(lime,now);
 const result=readingPhIndex(profile,reading,now).analysis;
 const ring=canopyRing(tree.canopyWidth);
 const example=treeLimingScenario(tree,records,now);
 return <details className="cdg-disclosure text-sm">
  <summary>Vôi và vành tán · {profile.limingHistory?.scope==='tree_override'?'Riêng cây':'Dùng chung vườn'}</summary>
  <div className="space-y-2">
  {ring&&<p>Vành tham khảo theo đường kính tán{tree.estimatedProfileFields?.includes('canopyWidth')?' ước tính':''}: {n(ring.ringInnerM)}–{n(ring.ringOuterM)} m từ gốc.</p>}
  <p>{limeLine(lime)}</p>
  {lime.status==='applied'&&<p>Ngày bón {lime.appliedOn||'—'} · {n(status.daysElapsed,0)}/{status.persistenceDays} ngày theo dõi · {n(status.gramsPerCm2)} g/cm² · {n(status.gramsPerCm3,6)} g/cm³</p>}
  <p>Nhánh của lần đo đang xem: {result?.crsRaw==null?'Chưa tính được CRS':result.L!=null?'pH + vôi':'Chỉ theo pH'}.</p>
  {example&&<details className="cdg-disclosure"><summary>Dữ liệu mô phỏng · thử nhánh CRS</summary><div className="space-y-2">
   <p>pH {example.cornerCount}/4 góc có số hợp lệ cùng ngày: trung bình {n(example.phMean,2)} · thấp nhất {n(example.phMin,2)}.</p>
   <p>{cases[example.caseId]}. {limeLine(example.lime)}.</p>
   <p>Giả định ngày bón {example.lime.appliedOn||'—'} · {n(example.comparison.daysElapsed,0)}/{example.comparison.persistenceDays} ngày · {n(example.comparison.gramsPerCm2)} g/cm² · {n(example.comparison.gramsPerCm3,6)} g/cm³.</p>
   <p>CRS từ pH thấp nhất: {n(example.crsPhOnly,2)} → {n(example.crsScenario,2)}/100 trong kịch bản. {example.comparison.formulaBranch==='ph_and_lime'?'Nhánh pH + vôi.':'Nhánh chỉ theo pH.'}</p>
   <p>Giả định để thử mô hình. Không dùng lượng này để bón hoặc ghi vào lịch sử.</p>
  </div></details>}
  </div>
 </details>;
}
