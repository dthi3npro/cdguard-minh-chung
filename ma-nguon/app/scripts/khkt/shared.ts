import {mkdirSync,writeFileSync} from 'node:fs';
import path from 'node:path';
export const output=path.resolve(process.cwd(),'../outputs/thuc-nghiem-50-diem-20261110');
mkdirSync(output,{recursive:true});
export function json(name:string,value:unknown){writeFileSync(path.join(output,name),JSON.stringify(value,null,2));}
export function csv(name:string,rows:Record<string,unknown>[]){const keys=Object.keys(rows[0]||{}),quote=(v:unknown)=>'"'+String(v??'').replace(/"/g,'""')+'"';writeFileSync(path.join(output,name),'\ufeff'+[keys.map(quote).join(','),...rows.map(r=>keys.map(k=>quote(r[k])).join(','))].join('\n'));}
export function rng(seed:number){let s=seed>>>0;return()=>{s=(1664525*s+1013904223)>>>0;return s/4294967296;};}
export function quantile(values:number[],q:number){if(!values.length)return null;const a=[...values].sort((a,b)=>a-b);return a[Math.max(0,Math.ceil(a.length*q)-1)];}
export function memoryEnvironment(){
 const memory=new Map<string,string>();
 Object.assign(globalThis,{localStorage:{getItem:(k:string)=>memory.get(k)??null,setItem:(k:string,v:string)=>memory.set(k,v),removeItem:(k:string)=>memory.delete(k),clear:()=>memory.clear()},window:new EventTarget()});
 globalThis.fetch=async()=>{throw Error('REAL_NETWORK_BLOCKED_IN_EXPERIMENT');};
 return memory;
}
