import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateDurianRules,rules,thresholds,type SensorScenario} from '../src/config/cdguard_rules_engine';

const baseline:SensorScenario={ph:6.2,ec:1.1,vwc:65,znDeficient:false,stage:'vegetative_growth'};
const evaluate=(input:Partial<SensorScenario>)=>evaluateDurianRules({...baseline,...input})!;
const matches=(input:Partial<SensorScenario>)=>evaluate(input).matched.map(rule=>rule.rule_id);

test('ma trận kích hoạt đủ tám luật với ngưỡng EC thống nhất',()=>{
 const cases={
  'R-01':{ph:5.1,ec:0.75},
  'R-02':{ph:5.1,ec:1.51},
  'R-03':{vwc:86},
  'R-04':{vwc:40,stage:'floral_induction'},
  'R-05':{vwc:44,ec:1.51},
  'R-06':{znDeficient:true},
  'R-07':{},
  'R-08':{ph:6.81},
 } satisfies Record<string,Partial<SensorScenario>>;
 assert.equal(new Set(rules.map(rule=>rule.rule_id)).size,8);
 for(const [id,input] of Object.entries(cases)){
  const result=evaluate(input);
  assert.ok(result.matched.some(rule=>rule.rule_id===id),id);
  const rule=result.matched.find(item=>item.rule_id===id)!;
  assert.equal(rule.crs,result.crs);
  assert.ok(rule.physiological_risk_analysis&&rule.soil_intervention.length&&rule.nutrient_intervention.length&&rule.irrigation_protocol.length&&rule.prohibited_actions.length,id);
  assert.ok(result.soil_intervention.length&&result.nutrient_intervention.length&&result.irrigation_protocol.length&&result.prohibited_actions.length,id);
 }
 const ec=thresholds.saline_toxicity;
 assert.ok(!matches({ph:5.1,ec,vwc:40}).includes('R-02'));
 assert.ok(!matches({ph:5.1,ec,vwc:40}).includes('R-05'));
 assert.ok(!matches({ph:6.8}).includes('R-08'));
 assert.ok(!matches({vwc:45,ec:1.51}).includes('R-05'));
});

test('giai đoạn đổi cảnh báo và úng thắng khuyến nghị tưới khi trùng luật',()=>{
 for(const vwc of [30,40,45])assert.ok(matches({stage:'floral_induction',vwc}).includes('R-04'));
 assert.ok(!matches({stage:'floral_induction',vwc:29}).includes('R-04'));
 assert.equal(evaluate({stage:'fruit_development',vwc:40}).alert_level,'Warning');
 assert.equal(evaluate({stage:'fruit_development',vwc:45}).alert_level,'Warning');
 assert.ok(!matches({stage:'floral_induction',vwc:40,ec:1.51}).includes('R-04'));
 const wet=evaluate({stage:'fruit_development',ph:5.1,ec:1.51,vwc:90});
 assert.equal(wet.alert_level,'Critical');
 assert.ok(!wet.matched.some(rule=>rule.rule_id==='R-03'));
 assert.match(wet.irrigation_protocol.join(' '),/tạm dừng tưới/);
 assert.match(wet.prohibited_actions.join(' '),/NPK và KCl/);
});

test('điểm CRS chỉ đổi theo pH, từ chối dữ liệu lỗi và giữ cảnh báo ngoài miền hiệu chỉnh',()=>{
 assert.equal(evaluate({ec:2,vwc:35,znDeficient:true}).crs,evaluate({}).crs);
 assert.equal(evaluate({ph:3.9,ec:2}).crs,null);
 assert.equal(evaluate({ph:3.9,ec:2}).alert_level,'Critical');
 for(const input of [{ph:NaN},{ec:Infinity},{ec:-1},{vwc:101}]){
  assert.equal(evaluateDurianRules({...baseline,...input}),null);
 }
});

test('thiếu dữ kiện Zn không được hiểu là kẽm đủ hay thiếu',()=>{
 assert.deepEqual(matches({znDeficient:null}),[]);
 assert.ok(matches({znDeficient:false}).includes('R-07'));
 assert.ok(matches({znDeficient:true}).includes('R-06'));
 assert.ok(matches({ph:6.81,znDeficient:null}).includes('R-08'));
});
