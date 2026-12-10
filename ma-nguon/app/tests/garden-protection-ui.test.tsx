import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {GardenChooser} from '../src/views/GardenChooser';
import {DEFAULT_GARDEN} from '../src/services/demoDataService';
test('protected gardens can restore but cannot be permanently removed from the chooser',()=>{
 const removed=['phi-yen-2026-09-05','tuan-tuong-2026-09-06','other'].map(id=>({garden:{...DEFAULT_GARDEN,id,name:id},removedAt:1}));
 Object.assign(globalThis,{localStorage:{getItem:(key:string)=>key==='cdguard_removed_gardens_v1'?JSON.stringify(removed):null}});
 const html=renderToStaticMarkup(<GardenChooser gardens={[]} onSelect={()=>{}} onCreate={()=>{}} onHelp={()=>{}} onRestore={()=>{}}/>);
 assert.match(html,/Xóa hẳn other/);
 assert.doesNotMatch(html,/Xóa hẳn phi-yen-2026-09-05|Xóa hẳn tuan-tuong-2026-09-06/);
 assert.equal((html.match(/>Khôi phục<\/button>/g)||[]).length,3);
});
