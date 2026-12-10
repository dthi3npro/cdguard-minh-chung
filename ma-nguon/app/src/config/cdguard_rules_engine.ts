import matrix from './cdguard_rules_engine.json';
import {crsFromPH, crsResearchBand, MODEL_PH_DOMAIN, SENSOR_PH_RANGE} from '../utils/cdResearchModel';

export const RULES_VERSION=matrix.version;
export const stages=matrix.stages;
export type Stage=keyof typeof stages;
export type SensorScenario={ph:number;ec:number;vwc:number;znDeficient:boolean|null;stage:Stage};
type Evaluation=Readonly<SensorScenario>;
export type AlertLevel='Info'|'Warning'|'High'|'Critical';
type ActionMatrix={title:string;alert_level:AlertLevel;physiological_risk_analysis:string;soil_intervention:string[];nutrient_intervention:string[];irrigation_protocol:string[];prohibited_actions:string[]};
type Condition={all:Condition[]}|{any:Condition[]}|{field:keyof SensorScenario;op:'eq'|'lt'|'lte'|'gt'|'gte';value?:number|string|boolean|null;threshold?:keyof typeof matrix.thresholds};
type RuleData=ActionMatrix&{rule_id:`R-0${1|2|3|4|5|6|7|8}`;priority:number;condition:Condition;sourceSection:string};
export const thresholds=matrix.thresholds;
export const mockGardens=matrix.mockGardens as Array<{id:string;name:string;location:string;treeCount:number;isTestData:true;scenario:SensorScenario}>;
export const materials=matrix.materials;
const t=thresholds;
const between=(value:number,min:number,max:number)=>Number.isFinite(value)&&value>=min&&value<=max;
const saline=(x:Evaluation)=>x.ec>t.saline_toxicity;
const wet=(x:Evaluation)=>x.vwc>t.waterlogged;
const floral=(x:Evaluation)=>x.stage==='floral_induction';
function matchesCondition(condition:Condition,input:Evaluation):boolean{
 if('all' in condition)return condition.all.every(c=>matchesCondition(c,input));
 if('any' in condition)return condition.any.some(c=>matchesCondition(c,input));
 const actual=input[condition.field],value=condition.threshold?t[condition.threshold]:condition.value;
 if(condition.op==='eq')return actual===value;
 if(typeof actual!=='number'||typeof value!=='number')return false;
 switch(condition.op){case 'lt':return actual<value;case 'lte':return actual<=value;case 'gt':return actual>value;case 'gte':return actual>=value;default:return false;}
}
export const rules=(matrix.rules as RuleData[]).slice().sort((a,b)=>a.priority-b.priority).map(rule=>({...rule,matches:(input:Evaluation)=>matchesCondition(rule.condition,input)}));
const drainage=rules.find(rule=>rule.rule_id==='R-03')!;
const saltHold='Tạm hoãn bón NPK và KCl khi EC vượt ngưỡng của ma trận, kiểm tra lại nguồn muối trước.';
const noFlood='Tránh tưới ngập làm nước đọng quanh gốc.';
const waterByStage:Record<Stage,string>={
 vegetative_growth:'Trong giai đoạn sinh dưỡng, theo dõi độ ẩm và tình trạng thoát nước của vùng rễ.',
 floral_induction:'Khi xiết nước làm bông, đối chiếu tình trạng lá và diễn biến sau mưa với quy trình của vườn.',
 flowering_fruit_set:'Khi xổ nhụy và đậu trái, ghi nhận mưa và tưới để tránh thay đổi ẩm đột ngột.',
 fruit_development:'Khi nuôi trái, theo dõi vùng rễ giữa các lần tưới để phát hiện khô kéo dài.',
 post_harvest_recovery:'Sau thu hoạch, theo dõi phục hồi vùng rễ trước khi đổi lịch tưới.',
};

const severity:Record<AlertLevel,number>={Info:0,Warning:1,High:2,Critical:3};
export function evaluateDurianRules(input:SensorScenario){
 const valid=between(input.ph,...SENSOR_PH_RANGE)&&Number.isFinite(input.ec)&&input.ec>=0
  &&between(input.vwc,0,100)&&Object.hasOwn(stages,input.stage)&&(input.znDeficient===null||typeof input.znDeficient==='boolean');
 if(!valid)return null;
 const crs=between(input.ph,...MODEL_PH_DOMAIN)?crsFromPH(input.ph):null;
 const matched=rules.filter(rule=>rule.matches(input));
 const dry=floral(input)?input.vwc<t.severeDry:input.vwc<=t.dryOutsideInduction;
 const salt=saline(input);
 const base:ActionMatrix={
  title:salt?'EC vượt ngưỡng của ma trận':dry?'Độ ẩm thấp theo giai đoạn':'Tiếp tục theo dõi',
  alert_level:salt?'High':dry?'Warning':'Info',
  physiological_risk_analysis:salt?'EC cao có thể liên quan đến muối hoặc phân hòa tan. Cần kiểm tra phương pháp đo, nguồn nước và vật tư.'
   :dry?'Độ ẩm nằm trong dải khô tham chiếu của giai đoạn hiện tại. Kiểm tra thêm tại vùng rễ trước khi đổi lịch tưới.':'Chưa có tổ hợp đủ điều kiện để chọn một quy trình ưu tiên.',
  soil_intervention:['Đối chiếu pH, EC và VWC tại cùng vị trí, kiểm tra tình trạng vùng rễ.'],
  nutrient_intervention:[salt?'Rà nhãn và lần bón gần nhất; tạm hoãn vật tư có thể làm tăng EC.':'Đánh giá nhu cầu dinh dưỡng trước khi đổi vật tư.'],
  irrigation_protocol:[dry?'Kiểm tra đất khô và điều kiện nguồn nước trước khi điều chỉnh tưới.':'Đối chiếu độ ẩm và khả năng thoát nước theo giai đoạn.'],
  prohibited_actions:[noFlood,...(salt?[saltHold]:[])],
 };
 const primary=wet(input)?drainage:matched[0]??base;
 const irrigationOverride=dry&&matched[0]?.rule_id!=='R-05'&&!wet(input)
  ?'Độ ẩm thấp với giai đoạn hiện tại. Kiểm tra vùng rễ và chất lượng nước trước khi điều chỉnh tưới.'
  :null;
 const baseline=severity[primary.alert_level]>severity[base.alert_level]?primary.alert_level:base.alert_level;
 const alert_level=matched.reduce((level,rule)=>severity[rule.alert_level]>severity[level]?rule.alert_level:level,baseline);
 return {crs,band:crsResearchBand(crs),alert_level,primary,
  matched:matched.map(({matches,...rule})=>({...rule,crs})),
  soil_intervention:primary.soil_intervention,
  nutrient_intervention:salt&&primary!==base&&!matched.some(rule=>rule.rule_id==='R-02'||rule.rule_id==='R-05')?base.nutrient_intervention:primary.nutrient_intervention,
  irrigation_protocol:wet(input)?primary.irrigation_protocol:[...(irrigationOverride?[irrigationOverride]:primary.irrigation_protocol),waterByStage[input.stage]],
  prohibited_actions:[...new Set([...primary.prohibited_actions,...matched.flatMap(rule=>rule.prohibited_actions),...(salt?[saltHold]:[])])],
 };
}
