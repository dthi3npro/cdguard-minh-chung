import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {GardenGrid} from '../src/components/GardenGrid';
import {TUAN_TUONG_GARDEN} from '../src/services/gardenFieldData';
import type {TreeLocation} from '../src/services/roomStorageService';
Object.assign(globalThis,{React});

test('Tuấn Tường không còn bị ép dùng giao diện danh sách riêng',()=>{
 const code=readFileSync('src/views/FieldGardenTab.tsx','utf8');
 assert.doesNotMatch(code,/garden.researchDataset\|\|garden.id===TUAN_TUONG_GARDEN_ID/);
});
test('52 cây tự xếp vào lưới, giữ nguyên tọa độ lưu và tôn trọng bộ lọc',()=>{
 const trees:TreeLocation[]=Array.from({length:52},(_,i)=>({id:`tuan-tuong-source-group-${String(i+1).padStart(2,'0')}`,gardenId:TUAN_TUONG_GARDEN.id,spotNumber:i+1,name:`Cây ${String(i+1).padStart(2,'0')}`,variety:''}));
 const before=JSON.stringify(trees);
 const html=renderToStaticMarkup(<GardenGrid garden={TUAN_TUONG_GARDEN} trees={trees} records={[]} onAdd={()=>{}} onSelect={()=>{}} visibleTreeIds={new Set([trees[0].id])}/>);
 assert.equal((html.match(/data-tree-cell=/g)||[]).length,52);
 assert.match(html,/H7C4/);assert.doesNotMatch(html,/Chưa xếp ô/);assert.equal((html.match(/disabled=""/g)||[]).length,51);
 assert.equal(JSON.stringify(trees),before);assert.ok(trees.every(t=>t.row===undefined&&t.col===undefined));
});
