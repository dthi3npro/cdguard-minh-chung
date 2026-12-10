from pathlib import Path

root=Path(__file__).resolve().parents[1]
if 'CdResearchPanel' in (root/'src/components/TreeCRSPanel.tsx').read_text(encoding='utf-8'):
    raise SystemExit('Research integration already present; no files changed.')
def edit(name,old,new):
    p=root/name
    text=p.read_text(encoding='utf-8')
    if old not in text: raise RuntimeError(f'Missing target: {name}: {old[:60]}')
    p.write_text(text.replace(old,new,1),encoding='utf-8')

edit('src/types/index.ts','  soilTexture?: SoilTexture; // User-entered;', '  clayPercent?: number | null; // Optional lab analysis; never inferred from texture.\n  soilTexture?: SoilTexture; // User-entered;')
edit('src/components/TreeCRSPanel.tsx',"import {buildCdModelInputs} from '../services/cdModelInputs';", "import {CdResearchPanel} from './CdResearchPanel';")
edit('src/components/TreeCRSPanel.tsx'," const model=buildCdModelInputs(garden).modelSelection;",'')
edit('src/components/TreeCRSPanel.tsx','<h3 className="text-xl font-extrabold">CRS mới: chưa có số liệu</h3><p className="text-sm">{model.reason} Điểm dưới đây là điểm đã lưu, không tính lại.</p>','<CdResearchPanel key={`${garden.id}:${tree.id}`} garden={garden} treeId={tree.id} records={records}/><h3 className="font-bold">Điểm lịch sử cũ · giữ nguyên phiên bản</h3>')
edit('src/components/GardenOverviewPanel.tsx',"import {buildCdModelInputs} from '../services/cdModelInputs';", "import {CdResearchPanel} from './CdResearchPanel';")
edit('src/components/GardenOverviewPanel.tsx','<p className="text-sm text-slate-600">{buildCdModelInputs(garden).modelSelection.reason}</p>','<CdResearchPanel key={garden.id} garden={garden} records={records}/>')
edit('src/components/PhIndexPanel.tsx',"import {buildCdModelInputs} from '../services/cdModelInputs';", "import {calculateCdResearch} from '../utils/cdResearchModel';")
edit('src/components/PhIndexPanel.tsx','  const inputs=buildCdModelInputs(garden);',"  const model=calculateCdResearch({mode:'measured',phMeasured:result.ph,measuredAt:null,source:'pH affiché · thời điểm chưa xác nhận',gardenId:garden.id,treeId:null,measurementId:null,soilTexture:garden.soilTexture??'unknown',clayPercent:garden.clayPercent??null,limeAmount:null,limeUnit:null,confirmedZero:false,sameExperimentalConditions:false});")
edit('src/components/PhIndexPanel.tsx','<summary>CRS · Chưa có số liệu</summary>',"<summary>CRS nghiên cứu · {model.crsRaw===null?'Chưa có số liệu':model.crsRaw.toFixed(2)}</summary>")
edit('src/components/PhIndexPanel.tsx','{inputs.modelSelection.reason} Chưa tính CRS mới. Công thức nghiên cứu thử chưa cho phép suy Cd ngoài vườn. EC, độ ẩm, nhiệt độ và N/P/K chỉ để theo dõi.','{model.reasons.join(" ")} Tính từ pH đo, chưa kiểm định ngoài vườn. Xem CRS &amp; Cd trong Quản lý CRS. EC, độ ẩm, nhiệt độ và N/P/K chỉ để theo dõi.')
edit('src/components/PhIndexPanel.tsx','pH affiché','pH đang hiển thị')
edit('src/components/GardenSoilTypeField.tsx',"{value='',onChange}:{value?:string;onChange:(value:string)=>void}","{value='',onChange,clayPercent,onClayChange}:{value?:string;onChange:(value:string)=>void;clayPercent?:number|null;onClayChange?:(value:number|null)=>void}")
edit('src/components/GardenSoilTypeField.tsx',' return <label',' return <div className="space-y-3"><label')
edit('src/components/GardenSoilTypeField.tsx','</small></label>;','</small></label>{onClayChange&&<label className="block text-sm">Sét theo phân tích phòng lab (%, tùy chọn)<input aria-label="Phần trăm sét từ phòng lab" type="number" min="0" max="100" step="any" value={clayPercent??\'\'} onChange={e=>onClayChange(e.target.value===\'\'?null:Number(e.target.value))} className="mt-1 min-h-12 w-full rounded-xl border p-3"/><small className="block text-slate-600">Để trống nếu chưa phân tích. Không suy từ tên sa cấu.</small></label>}</div>;')
edit('src/views/OnboardingView.tsx',"'soilType'|'soilTexture'|'limingHistory'","'soilType'|'soilTexture'|'limingHistory'|'clayPercent'")
edit('src/views/OnboardingView.tsx','soilType:soil.soilType.trim(),','soilType:soil.soilType.trim(),clayPercent:soil.clayPercent??null,')
edit('src/views/OnboardingView.tsx','value={soil.soilType} onChange=', 'value={soil.soilType} clayPercent={soil.clayPercent} onClayChange={clayPercent=>setSoil(v=>({...v,clayPercent}))} onChange=')
edit('src/views/GardensManagementTab.tsx',"soilType: gardenForm.soilType || '',", "soilType: gardenForm.soilType || '',\n        clayPercent: gardenForm.clayPercent ?? null,")
edit('src/views/GardensManagementTab.tsx','<GardenSoilTypeField value={gardenForm.soilType}', '<GardenSoilTypeField clayPercent={gardenForm.clayPercent} onClayChange={clayPercent=>setGardenForm({...gardenForm,clayPercent})} value={gardenForm.soilType}')
edit('src/components/ModuleAssistant.tsx','Thiếu công thức thì chưa tính điểm mới.','CRS nghiên cứu tính trong màn kết quả, trợ lý không tự sinh số hoặc liều bón.')
edit('public/sw.js',"cdguard-field-v31-soil-model-inputs-20261024","cdguard-field-v32-cd-research-20261025")
