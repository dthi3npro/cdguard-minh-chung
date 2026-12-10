import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import config from '../src/config/cdguard_rules_engine.json';
import baseline from './fixtures/durian-matrix-regression.json';
import {evaluateDurianRules,type SensorScenario} from '../src/config/cdguard_rules_engine';
import {TodayTab} from '../src/views/TodayDssView';
import {DEFAULT_GARDEN} from '../src/services/demoDataService';
Object.assign(globalThis,{React});

test('JSON has all rules, explicit prototype provenance and isolated mock gardens',()=>{
 assert.deepEqual(config.rules.map(r=>r.rule_id),Array.from({length:8},(_,i)=>`R-0${i+1}`));
 assert.equal(config.thresholds.saline_toxicity,1.5);
 assert.equal(config.mockGardens.length,3);assert.ok(config.mockGardens.every(g=>g.isTestData));
 for(const rule of config.rules){assert.ok(rule.condition);assert.ok(rule.soil_intervention.length&&rule.nutrient_intervention.length&&rule.irrigation_protocol.length&&rule.prohibited_actions.length);}
 const refs=JSON.stringify(config.rules.filter(r=>['R-02','R-05'].includes(r.rule_id)).map(r=>r.condition));
 assert.match(refs,/saline_toxicity/);assert.doesNotMatch(refs,/"value":2/);
 for(const garden of config.mockGardens)assert.ok(evaluateDurianRules(garden.scenario as SensorScenario));
});
test('refactored JSON engine preserves 500 pre-change decisions and CRS values',()=>{
 for(const row of baseline.cases){const r=evaluateDurianRules(row.input as SensorScenario)!;const {crs:expectedCrs,...rest}=row.expected as {crs:number|null}&Record<string,unknown>;assert.ok(expectedCrs===null?r.crs===null:Math.abs((r.crs??NaN)-expectedCrs)<1e-9);assert.deepEqual({alert_level:r.alert_level,primary:r.primary.title,matched:r.matched.map(rule=>rule.rule_id)},rest);}
});
test('dashboard starts uncluttered: one CRS state, 4 metrics, 3 tabs, hidden simulator and science',()=>{
 const html=renderToStaticMarkup(<TodayTab garden={{...DEFAULT_GARDEN,id:'empty-home-test'}} onOpenGarden={()=>{}} onMeasure={()=>{}} onPhoto={()=>{}} onAssistant={()=>{}} onOpenCRS={()=>{}} onOpenCare={()=>{}}/>);
 assert.match(html,/Dữ liệu minh họa/);assert.doesNotMatch(html,/Đổi vườn/);
 assert.equal((html.match(/data-dss-metric=/g)||[]).length,4);
 assert.equal((html.match(/aria-label="Trạng thái CRS"/g)||[]).length,1);
 assert.equal((html.match(/role="tab"/g)||[]).length,3);
 assert.equal((html.match(/role="tabpanel"/g)||[]).length,1);
 assert.match(html,/<details class="dss-science">.*Tài liệu đối chiếu/);assert.doesNotMatch(html,/type="range"/);
 assert.doesNotMatch(html,/<details[^>]*\sopen[\s>]/);
});
