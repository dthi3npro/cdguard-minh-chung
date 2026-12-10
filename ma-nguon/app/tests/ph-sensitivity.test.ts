import test from 'node:test';
import assert from 'node:assert/strict';
import {phSensitivity} from '../src/utils/phSensitivity';
import {CD_MODEL,crsFromPH,cdFromCRS} from '../src/utils/cdResearchModel';

test('decreasing model uses reversed pH endpoints and does not clip raw CRS',()=>{
 const r=phSensitivity(5,.1);assert.equal(r.crsLower,crsFromPH(5.1));assert.equal(r.crsUpper,crsFromPH(4.9));
 assert.equal(r.cdLower,cdFromCRS(r.crsLower!));assert.ok(r.crsLower!<r.crsCenter!&&r.crsCenter!<r.crsUpper!);
 assert.ok(phSensitivity(4.2,.05).crsUpper!>100);assert.equal(r.version,CD_MODEL.version);
});
test('analytic derivative agrees with central finite difference',()=>{
 for(const ph of [4.2,4.5,5,6,7.5]){const r=phSensitivity(ph,.05),h=1e-6,d=(crsFromPH(ph+h)!-crsFromPH(ph-h)!)/(2*h);assert.ok(Math.abs((r.dCrsDPh!-d)/d)<1e-7);assert.ok(r.dCrsDPh!<0);}
});
test('interval touching singularity has no finite upper bound, never NaN/Infinity JSON',()=>{
 const r=phSensitivity(4.2,.2);assert.equal(r.status,'unbounded');assert.equal(r.crsUpper,null);assert.equal(r.cdUpper,null);assert.equal(r.unboundedHigh,true);assert.ok(r.crsLower!>0);assert.match(r.reasons.join(' '),/4,04972/);assert.doesNotMatch(JSON.stringify(r),/NaN|Infinity/);
});
test('zero uncertainty, invalid inputs and undefined centers are explicit',()=>{
 const z=phSensitivity(5,0);assert.equal(z.crsLower,z.crsUpper);
 for(const [p,u]of [[NaN,.1],[5,-.1],[15,.1],[5,Infinity]])assert.equal(phSensitivity(p,u).status,'invalid');
 assert.equal(phSensitivity(CD_MODEL.p0,.05).status,'undefined');assert.equal(phSensitivity(4,.1).crsCenter,null);
});
test('sensitivity grows near p0 and tracks calibration extrapolation without new thresholds',()=>{
 assert.ok(phSensitivity(4.2,.05).relativeSlope!>phSensitivity(7.5,.05).relativeSlope!);
 assert.equal(phSensitivity(4.2,.05).extrapolated,true);assert.equal(phSensitivity(6,.1).extrapolated,false);
 assert.equal(phSensitivity(7.5,.2).extrapolated,true);
});
