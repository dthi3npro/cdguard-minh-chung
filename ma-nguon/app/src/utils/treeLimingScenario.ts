import type {GardenLimingHistory} from '../services/gardenLiming';
import {evaluateGardenLimeCrsPersistence} from '../services/gardenLiming';
import type {DetailedMeasurement,TreeLocation} from '../services/roomStorageService';
import {evaluateReadingQuality} from './crsCalculator';
import {preparePhIndex} from '../services/phIndex';

export function exampleTreeSize(number:number) {
 const n=Math.max(1,number), slot=((n-1)*37+18)%100;
 const mix=(n*17%13)/12;
 if(slot<18)return {height:Number(((2+mix*.6)*1.29).toFixed(1)),canopyWidth:Number((2+mix*.6).toFixed(1))};
 return slot<76?{height:Number((4+mix*.8).toFixed(1)),canopyWidth:Number((3+mix*.8).toFixed(1))}
  :{height:Number((5+mix*.8).toFixed(1)),canopyWidth:Number((4+mix*.8).toFixed(1))};
}

export function canopyRing(canopyWidth?:number) {
 if(typeof canopyWidth!=='number'||!Number.isFinite(canopyWidth)||canopyWidth<2)return null;
 return canopyWidth<3?{ringInnerM:.5,ringOuterM:1,mixDepthM:.1,amountPerTreeKg:.7}
  :canopyWidth<4?{ringInnerM:.5,ringOuterM:1.5,mixDepthM:.12,amountPerTreeKg:1.5}
  :{ringInnerM:.5,ringOuterM:2,mixDepthM:.15,amountPerTreeKg:2.2};
}

/** Counterfactual only. Never write these values to a tree profile, measurement or assistant context. */
export function treeLimingScenario(tree:TreeLocation,records:DetailedMeasurement[],now:number) {
 const ring=canopyRing(tree.canopyWidth);
 if(!ring)return null;
 const rows=records.filter(r=>r.gardenId===tree.gardenId&&r.spotId===tree.id&&r.corner&&
  r.timestamp>0&&r.timestamp<=now&&Number.isFinite(r.ph)&&r.ph>=0&&r.ph<=14&&!r.researchSource&&
  (!(r.simulated||r.synthetic)||tree.gardenId==='demo-vuon-c')&&!evaluateReadingQuality({...r,ec:r.ec??NaN,moisture:r.moisture??NaN}).isSuspectReading)
  .sort((a,b)=>b.timestamp-a.timestamp||a.id.localeCompare(b.id));
 const day=(timestamp:number)=>new Date(timestamp).toLocaleDateString('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'});
 const first=rows[0];
 if(!first)return null;
 const corners=[1,2,3,4].flatMap(corner=>{
  const row=rows.find(r=>r.corner===corner&&day(r.timestamp)===day(first.timestamp));
  return row?[row]:[];
 });
 const phMean=corners.reduce((sum,row)=>sum+row.ph,0)/corners.length,phMin=Math.min(...corners.map(row=>row.ph));
 const acid=phMin<5.5,high=!acid&&phMean>6.5;
 const caseId=acid?(['expired','surface','never'] as const)[(tree.spotNumber-1)%3]:high?'high-ph':'recent';
 const age=caseId==='expired'?220:high?30:25+tree.spotNumber%21;
 const lime:GardenLimingHistory=caseId==='never'?{status:'never'}:{...ring,status:'applied',product:high?'Vôi nông nghiệp CaCO₃':'Vôi Dolomite',
  amountPerTreeKg:high?2.5:ring.amountPerTreeKg,soilTilled:caseId!=='surface',persistenceDays:180,appliedOn:day(first.timestamp-age*86400000)};
 const comparison=evaluateGardenLimeCrsPersistence(lime,first.timestamp);
 const input={gardenId:tree.gardenId,treeId:tree.id,measurementId:'scenario',source:'Kịch bản giả lập',measuredAt:first.timestamp};
 return {caseId,phMin,phMean,cornerCount:corners.length,at:first.timestamp,lime,comparison,
  crsPhOnly:preparePhIndex(phMin,{},input,first.timestamp).analysis?.crsDisplay??null,
  crsScenario:preparePhIndex(phMin,{limingHistory:lime},input,first.timestamp).analysis?.crsDisplay??null};
}
