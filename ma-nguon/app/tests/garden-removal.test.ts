import test,{beforeEach} from 'node:test';
import assert from 'node:assert/strict';
import {removeGardenFromList,restoreRemovedGarden,removedGardenIds,permanentlyRemoveGarden,removedGardens} from '../src/services/gardenRemoval';
import {DEFAULT_GARDEN} from '../src/services/demoDataService';
import {createGardenBackup,parseGardenBackup} from '../src/services/gardenBackup';
let storage:Map<string,string>;
beforeEach(()=>{storage=new Map();Object.assign(globalThis,{localStorage:{get length(){return storage.size;},key:(i:number)=>Array.from(storage.keys())[i]??null,getItem:(k:string)=>storage.get(k)??null,setItem:(k:string,v:string)=>storage.set(k,v),removeItem:(k:string)=>storage.delete(k)},window:new EventTarget()});});
test('permanent removal deletes only selected garden local data and prevents seeded garden returning',()=>{
 storage.set('cdguard_gardens',JSON.stringify([{...DEFAULT_GARDEN,id:'a'},{...DEFAULT_GARDEN,id:'b'}]));
 storage.set('room_tree_locations',JSON.stringify([{id:'ta',gardenId:'a'},{id:'tb',gardenId:'b'}]));
 storage.set('room_measurements',JSON.stringify([{id:'ma',gardenId:'a'},{id:'mb',gardenId:'b'}]));
 storage.set('cdguard_module_chat_v1:guest-device:crs:a:@garden','[]');
 storage.set('cdguard-field-journal-v1',JSON.stringify({version:1,tasks:[{gardenId:'a'},{gardenId:'b'}],notes:[],cases:[]}));
 removeGardenFromList('a');permanentlyRemoveGarden('a');
 assert.deepEqual(removedGardens(),[]);assert.ok(removedGardenIds().includes('a'));
 assert.deepEqual(JSON.parse(storage.get('room_measurements')!).map((r:{id:string})=>r.id),['mb']);
 assert.deepEqual(JSON.parse(storage.get('room_tree_locations')!).map((r:{id:string})=>r.id),['tb']);
 assert.equal(storage.has('cdguard_module_chat_v1:guest-device:crs:a:@garden'),false);
 assert.deepEqual(JSON.parse(storage.get('cdguard-field-journal-v1')!).tasks,[{gardenId:'b'}]);
 assert.throws(()=>restoreRemovedGarden('a'));
});
test('removal archives only the selected profile, keeps histories and permits removing last garden',()=>{
 const a={...DEFAULT_GARDEN,id:'a'},b={...DEFAULT_GARDEN,id:'b'};
 storage.set('cdguard_gardens',JSON.stringify([a,b]));storage.set('room_measurements','[{"id":"keep","gardenId":"a"}]');storage.set('cdguard_settings',JSON.stringify({currentGardenId:'a'}));
 assert.deepEqual(removeGardenFromList('a').map(g=>g.id),['b']);assert.ok(removedGardenIds().includes('a'));
 assert.equal(storage.get('room_measurements'),'[{"id":"keep","gardenId":"a"}]');
 assert.equal(JSON.parse(storage.get('cdguard_settings')!).currentGardenId,'b');
 assert.deepEqual(removeGardenFromList('b'),[]);
 assert.equal(restoreRemovedGarden('a')[0].id,'a');assert.ok(!removedGardenIds().includes('a'));
});
test('failed profile write rolls back archive and preserves both gardens',()=>{
 const raw=JSON.stringify([{...DEFAULT_GARDEN,id:'a'}]);storage.set('cdguard_gardens',raw);
 const set=localStorage.setItem;let fail=true;localStorage.setItem=(key,value)=>{if(key==='cdguard_gardens'&&fail){fail=false;throw Error('full');}set(key,value);};
 assert.throws(()=>removeGardenFromList('a'));assert.equal(storage.get('cdguard_gardens'),raw);assert.deepEqual(removedGardenIds(),[]);
});
test('backup can round-trip a new garden with explicitly unknown numeric values',()=>{
 const garden={...DEFAULT_GARDEN,id:'quick',shape:'custom' as const,area:null,age:null,ph:null,ec:null,moisture:null,temperature:null,battery:null,hasVerifiedReading:false};
 const backup=createGardenBackup(garden);const restored=parseGardenBackup(JSON.stringify(backup));
 assert.equal(restored.garden.area,null);assert.equal(restored.garden.ph,null);
});
