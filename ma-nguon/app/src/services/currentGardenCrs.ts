import {readingPhIndex} from './phIndex';
import type {DetailedMeasurement} from './roomStorageService';
/** Display only: one latest eligible current-model result per known tree. */
export function currentGardenCrs(gardenId:string,treeIds:string[],rows:DetailedMeasurement[],now=Date.now()) {
 const ids=new Set(treeIds),byTree=new Map<string,number>();
 for(const row of [...rows].sort((a,b)=>b.timestamp-a.timestamp)){
  if(row.gardenId!==gardenId||!ids.has(row.spotId)||byTree.has(row.spotId)||/mô phỏng/i.test(row.notes||''))continue;
  const model=readingPhIndex({id:gardenId},row,now).analysis;
  if(model?.crsDisplay!=null&&model.crsRaw!=null)byTree.set(row.spotId,model.crsDisplay);
 }
 const scores=[...byTree.values()];return {mean:scores.length?scores.reduce((a,b)=>a+b,0)/scores.length:null,count:scores.length,total:ids.size};
}
/** Visual interpolation only. Existing scientific band labels/thresholds are unchanged. */
export function crsContinuousColor(value:number|null){
 if(value===null||!Number.isFinite(value))return {background:'#064e3b',color:'#ffffff'};
 const stops=[[0,22,163,74],[25,250,204,21],[50,251,146,60],[75,239,68,68],[100,185,28,28]];
 const x=Math.min(100,Math.max(0,value)),i=Math.min(3,Math.floor(x/25)),a=stops[i],b=stops[i+1],t=(x-a[0])/25;
 const rgb=a.slice(1).map((n,j)=>Math.round(n+(b[j+1]-n)*t));
 const background='#'+rgb.map(n=>n.toString(16).padStart(2,'0')).join('');
 const linear=rgb.map(n=>n/255).map(n=>n<=0.04045?n/12.92:((n+0.055)/1.055)**2.4);
 const luminance=linear[0]*0.2126+linear[1]*0.7152+linear[2]*0.0722;
 return {background,color:luminance<0.23?'#ffffff':'#092f25'};
}
