import fs from 'node:fs';
import path from 'node:path';
import {CD_MODEL,CD_RESEARCH_SAMPLES,calibrationFit,crsFromPH} from '../src/utils/cdResearchModel';
const dir=path.resolve('slide-assets-measured');fs.mkdirSync(dir,{recursive:true});
fs.writeFileSync(path.join(dir,'model-data.json'),JSON.stringify({model:CD_MODEL,fit:calibrationFit(),samples:CD_RESEARCH_SAMPLES,
 phCurve:Array.from({length:401},(_,i)=>{const x=3+6*i/400;return {x,y:crsFromPH(x)};}),
 calculationMode:'pH_measured_only'},null,2));
fs.writeFileSync(path.join(dir,'8-mau-hieu-chinh.csv'),'L_g_CaCO3_per_20g_dry_soil,pH_measured,Cd_measured_ug_per_kg,CRS_raw,Cd_pred_ug_per_kg\n'+CD_RESEARCH_SAMPLES.map(r=>[r.L,r.phMeasured,r.cMeasured,r.crs,r.cPred].join(',')).join('\n'));
console.log(JSON.stringify(calibrationFit()));
