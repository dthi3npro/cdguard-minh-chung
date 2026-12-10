import test from 'node:test';
import assert from 'node:assert/strict';
import {permanentlyRemoveGarden} from '../src/services/gardenRemoval';
for(const id of ['phi-yen-2026-09-05','tuan-tuong-2026-09-06']) test(`protect ${id}`,()=>{let map=new Map([['cdguard_removed_gardens_v1',JSON.stringify([{garden:{id},removedAt:1}])]]);Object.assign(globalThis,{localStorage:{getItem:(k:string)=>map.get(k)??null,setItem:(k:string,v:string)=>map.set(k,v),removeItem:(k:string)=>map.delete(k),get length(){return map.size;},key:(i:number)=>[...map.keys()][i]??null},window:new EventTarget()});assert.throws(()=>permanentlyRemoveGarden(id),/không thể xóa hẳn/i);});
