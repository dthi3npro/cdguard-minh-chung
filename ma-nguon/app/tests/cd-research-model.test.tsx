import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {calculateCdResearch as calculateWithClock,CD_MODEL,CD_RESEARCH_SAMPLES,calibrationFit,phFromLime,crsFromPH,cdFromCRS,crsResearchBand,crsReference,limeToL,type CdResearchInput} from '../src/utils/cdResearchModel';
import {readCdAnalyses,saveCdAnalysis,CD_ANALYSES_KEY} from '../src/services/cdResearchHistory';
import {CdResearchResultView} from '../src/components/CdResearchPanel';
const input:CdResearchInput={mode:'measured',phMeasured:5.91,measuredAt:1000,source:'Fixture',gardenId:'fixture',treeId:'tree-1',measurementId:'sample-1',soilTexture:'unknown',limeAmount:null,limeUnit:null,confirmedZero:false,sameExperimentalConditions:false};
const calculateCdResearch=(data:CdResearchInput,now=2000)=>calculateWithClock(data,now);
const close=(a:number,b:number,tol=1e-9)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);
test('measured mode uses measured pH without lime or texture and preserves raw CRS for Cd',()=>{
 const r=calculateCdResearch(input,2000);assert.equal(r.phUsed,5.91);close(r.crsRaw!,19.693907325902245,1e-9);close(r.cPred!,cdFromCRS(r.crsRaw!));assert.equal(r.input.measuredAt,1000);assert.equal(r.calculatedAt,2000);assert.equal(r.input.soilTexture,'unknown');assert.equal(r.version,CD_MODEL.version);
 const outside=calculateCdResearch({...input,phMeasured:9});assert.equal(outside.status,'outside');assert.equal(outside.phExtrapolated,true);assert.ok(outside.crsRaw!>0&&outside.crsRaw!<10);close(outside.cPred!,cdFromCRS(outside.crsRaw!));
 const acid=calculateCdResearch({...input,phMeasured:4.3});assert.equal(acid.status,'outside');assert.ok(acid.crsRaw!>100);assert.equal(acid.crsDisplay,100);assert.equal(acid.band.label,'Ngoài thang mô hình');
 const undefinedDomain=calculateCdResearch({...input,phMeasured:4.0});assert.equal(undefinedDomain.phUsed,4);assert.equal(undefinedDomain.crsRaw,null);assert.equal(undefinedDomain.cPred,null);assert.equal(undefinedDomain.status,'outside');assert.match(undefinedDomain.reasons.join(' '),/pH ≤ 4,05/);
 assert.equal(calculateCdResearch({...input,measuredAt:null}).phUsed,null);assert.equal(calculateCdResearch({...input,source:''}).crsRaw,null);
});
test('removed lime simulation cannot calculate or save a new result',()=>{
 const result=calculateCdResearch({...input,mode:'lime',sameExperimentalConditions:true,limeAmount:0.12,limeUnit:'g/20g',confirmedZero:true});
 assert.equal(result.phUsed,null);assert.equal(result.crsRaw,null);assert.equal(result.cPred,null);assert.match(result.reasons.join(' '),/Đã bỏ chế độ mô phỏng/);
 assert.throws(()=>saveCdAnalysis(result,'fixture'),/Không lưu mô phỏng/);
});
test('lime, texture and monitoring metrics never alter measured-pH CRS or Cd',()=>{
 const a=calculateCdResearch(input),b=calculateCdResearch({...input,soilTexture:'clay',clayPercent:90,limeAmount:999,limeUnit:'g/kg',sensors:{ec:8,moisture:100,temperature:44}});
 assert.equal(a.phUsed,b.phUsed);assert.equal(a.crsRaw,b.crsRaw);assert.equal(a.cPred,b.cPred);assert.equal(a.L,null);assert.equal(b.L,null);
});
test('eight supplied calibration groups retain real comparison values and recomputed metrics',()=>{
 assert.equal(CD_RESEARCH_SAMPLES.length,8);assert.equal(CD_RESEARCH_SAMPLES[0].cMeasured,4.15625);
 // Values from CDGUARD_CRS_gop_3_phuong_phap_sai_so_trung_binh_1.xlsx, sheets "Theo pH" B6:B13 and "TỔNG HỢP SAI SỐ" B5:D5.
 const excelCRS=[99.99999999999986,46.792541776885315,32.909789303669925,19.693907325902245,16.593266127403513,13.426122967364549,11.074578496107097,10.101683697445889];
 CD_RESEARCH_SAMPLES.forEach((row,i)=>{close(row.crs,excelCRS[i],1e-6);close(row.crs,crsFromPH(row.phMeasured)!);close(row.cPred,cdFromCRS(row.crs));close(row.cPred,row.crs*4.15625/100);});
 const fit=calibrationFit();close(fit.mae,0.10595094387088663,1e-6);close(fit.rmse,0.12270933128062111,1e-6);close(fit.mape,25.707262046614143,1e-5);
 assert.equal(CD_MODEL.cdUnit,'µg/kg');assert.equal(CD_MODEL.cRef,4.15625);
 assert.equal(crsReference(0,1,true),null);assert.equal(crsReference(1,1,false),null);assert.equal(crsReference(4.15625,4.15625,true),100);close(crsReference(cdFromCRS(37),CD_MODEL.cRef,true)!,37);
});
test('illustrative bands have exact four boundaries without safety assertions',()=>{
 for(const [x,label] of [[0,'Chỉ số thấp'],[24.999,'Chỉ số thấp'],[25,'Chỉ số vừa'],[50,'Chỉ số cao'],[75,'Chỉ số rất cao'],[100,'Chỉ số rất cao'],[101,'Ngoài thang mô hình']] as const)assert.equal(crsResearchBand(x).label,label);
 const html=renderToStaticMarkup(<CdResearchResultView result={calculateCdResearch(input)}/>);assert.match(html,/µg\/kg/);assert.match(html,/chưa phải ngưỡng an toàn/);assert.doesNotMatch(html,/mg\/kg|xác suất|an toàn tuyệt đối/i);
});
test('analyses save separately by account/garden/tree, with immutable input and old readings intact',()=>{
 const map=new Map<string,string>([['room_measurements','[{"crs":37,"crsVersion":"old"}]']]);
 const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(k:string)=>map.get(k)??null,setItem:(k:string,v:string)=>map.set(k,v)}});
 try{const r=calculateCdResearch(input,2000);const saved=saveCdAnalysis(r,'account-a');r.input.phMeasured=8;assert.equal(saved.input.phMeasured,5.91);assert.equal(readCdAnalyses('fixture','tree-1','account-a').length,1);assert.equal(readCdAnalyses('fixture','tree-2','account-a').length,0);assert.equal(readCdAnalyses('fixture','tree-1','account-b').length,0);assert.equal(map.get('room_measurements'),'[{"crs":37,"crsVersion":"old"}]');assert.throws(()=>saveCdAnalysis(calculateCdResearch({...input,phMeasured:null}),'account-a'));map.set(CD_ANALYSES_KEY,'{}');assert.throws(()=>saveCdAnalysis(calculateCdResearch(input),'account-a'));assert.equal(map.get(CD_ANALYSES_KEY),'{}');}
 finally{if(original)Object.defineProperty(globalThis,'localStorage',original);else delete (globalThis as any).localStorage;}
});
