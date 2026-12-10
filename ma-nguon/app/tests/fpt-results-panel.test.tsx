import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {FptExperimentResults} from '../src/components/FptExperimentResults';
import {fptDataset} from '../src/services/fptResearchGarden';
import {buildFptResearchGarden} from '../src/services/fptResearchGarden';
import {TreeMetricCharts} from '../src/components/TreeMetricCharts';

test('experiment panel retains all 16 source readings without importing or changing data',()=>{
 const before=JSON.stringify(fptDataset);
 const html=renderToStaticMarkup(<FptExperimentResults/>);
 for(let index=1;index<=16;index++)assert.match(html,new RegExp('CD'+String(index).padStart(2,'0')));
 assert.match(html,/16 lượt A\/B/);assert.match(html,/8 nhóm thí nghiệm/);
 assert.match(html,/không phải 16 cây lấy mẫu thực địa/);
 assert.match(html,/Cd dự đoán · µg\/kg/);
 assert.equal(JSON.stringify(fptDataset),before);
});

test('group results keep eight experimental units and label measured Cd conversion separately',()=>{
 const html=renderToStaticMarkup(<FptExperimentResults initialView="groups"/>);
 const body=html.match(/<tbody>(.*?)<\/tbody>/)?.[1]||'';
 assert.equal((body.match(/<tr/g)||[]).length,8);
 assert.match(html,/4,15625/);assert.match(html,/0,00415625/);
 assert.match(html,/µg\/kg/);assert.match(html,/mg\/kg/);assert.match(html,/chia 1\.000/);
 assert.equal(fptDataset.groups[0].labCells.M26.cell.value,null);
});
test('research charts expose the same metric controls as ordinary tree charts',()=>{
 const bundle=buildFptResearchGarden(0);
 const html=renderToStaticMarkup(<TreeMetricCharts records={bundle.measurements} selected="ec" includeNutrients/>);
 assert.match(html,/aria-label="Chọn chỉ số biểu đồ"/);
 assert.match(html,/<button[^>]*aria-pressed="true"[^>]*>Độ dẫn điện EC<\/button>/);
 assert.match(html,/File nguồn không có Độ dẫn điện EC/);
 assert.doesNotMatch(html,/1970/);
});
