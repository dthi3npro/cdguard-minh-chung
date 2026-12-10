import test from 'node:test';
import assert from 'node:assert/strict';
import {readTreeCRSContext,buildTreeCRSContext} from '../src/services/treeCRSContext';
import {sendTreeCRSMessage} from '../src/services/aiService';
import {roomStorageService} from '../src/services/roomStorageService';
import {DEFAULT_GARDEN} from '../src/services/demoDataService';
const m=new Map<string,string>();Object.assign(globalThis,{localStorage:{getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>m.set(k,v),removeItem:(k:string)=>m.delete(k)},window:Object.assign(new EventTarget(),{setTimeout,clearTimeout,location:{hostname:'127.0.0.1'}})});roomStorageService.seedPhiYenMeasurements();
test('tree CRS prompt identifies the current label and its single tree',async()=>{const tree=roomStorageService.getTreeLocations(DEFAULT_GARDEN.id)[0];const c=readTreeCRSContext(DEFAULT_GARDEN,tree.id);const prompt=JSON.parse(buildTreeCRSContext('CRS thế nào',c));assert.equal(prompt.context.crsBand.label,c.newCRS!.band.label);assert.equal(prompt.context.crsBand.count,1);assert.match(prompt.instructions.join(' '),/chỉ dùng đúng nhãn mức này/i);const old=globalThis.fetch;globalThis.fetch=async()=>{throw Error('offline')};try{const a=await sendTreeCRSMessage('CRS cây này thế nào',[],DEFAULT_GARDEN,tree.id);assert.match(a,/mức.*thấp/i);const b=await sendTreeCRSMessage('CRS là gì',[],DEFAULT_GARDEN,tree.id);assert.match(b,/dưới 25/);}finally{globalThis.fetch=old;}});
