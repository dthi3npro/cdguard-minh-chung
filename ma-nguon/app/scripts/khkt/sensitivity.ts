import {phSensitivity} from '../../src/utils/phSensitivity';
import {CD_MODEL} from '../../src/utils/cdResearchModel';
import {csv,json} from './shared';
const rows=[];
for(let tenth=42;tenth<=75;tenth++)for(const u of [.05,.1,.2])rows.push(phSensitivity(tenth/10,u));
json('sensitivity.json',{model:CD_MODEL,interpretation:'Assumed input error interval, NOT confidence interval or independent validation',rows});
csv('sensitivity.csv',rows.map(r=>({ph:r.ph,u:r.u,status:r.status,extrapolated:r.extrapolated,crs:r.crsCenter,crs_lower:r.crsLower,crs_upper:r.crsUpper,cd_ugkg:r.cdCenter,cd_lower:r.cdLower,cd_upper:r.cdUpper,dCRS_dpH:r.dCrsDPh,dCd_dpH:r.dCdDPh,relative_slope_per_pH:r.relativeSlope,relative_width_percent:r.relativeWidthPercent,unbounded_high:r.unboundedHigh,reasons:r.reasons.join(' ')})));
console.log('Sensitivity:',rows.length,'rows;',rows.filter(r=>r.unboundedHigh).length,'unbounded intervals');
