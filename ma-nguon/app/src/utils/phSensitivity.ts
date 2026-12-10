import {CD_MODEL,CRS_LIME_MODEL,crsFromPhAndL,cdFromCRS,SENSOR_PH_RANGE} from './cdResearchModel';

/** Propagates an assumed input interval only; NOT a confidence interval or model validation. */
export function phSensitivity(ph:number,u:number,L=0) {
 const result={version:L===0?CD_MODEL.version:CRS_LIME_MODEL.version,ph,u,phLower:ph-u,phUpper:ph+u,
  status:'bounded' as 'bounded'|'unbounded'|'undefined'|'invalid',reasons:[] as string[],extrapolated:false,
  crsCenter:null as number|null,cdCenter:null as number|null,crsLower:null as number|null,crsUpper:null as number|null,
  cdLower:null as number|null,cdUpper:null as number|null,dCrsDPh:null as number|null,dCdDPh:null as number|null,
  relativeSlope:null as number|null,relativeWidthPercent:null as number|null,unboundedHigh:false};
 if(!Number.isFinite(ph)||ph<SENSOR_PH_RANGE[0]||ph>SENSOR_PH_RANGE[1]||!Number.isFinite(u)||u<0||!Number.isFinite(L)||L<0){result.status='invalid';result.reasons.push('pH, lượng vôi hoặc sai số đầu vào không hợp lệ.');return result;}
 const center=crsFromPhAndL(ph,L);
 if(center===null){result.status='undefined';result.reasons.push('pH không lớn hơn 4,04972: hàm CRS không xác định.');return result;}
 result.extrapolated=result.phLower<CD_MODEL.phMin||result.phUpper>CD_MODEL.phMax;
 if(result.extrapolated)result.reasons.push('Khoảng pH vượt miền hiệu chỉnh; đây là phân tích toán học, không phải xác nhận ngoài vườn.');
 result.crsCenter=center;result.cdCenter=cdFromCRS(center);
 result.dCrsDPh=-CD_MODEL.exponent*center/(ph-CD_MODEL.p0);result.dCdDPh=cdFromCRS(result.dCrsDPh);
 result.relativeSlope=CD_MODEL.exponent/(ph-CD_MODEL.p0);
 result.crsLower=crsFromPhAndL(result.phUpper,L);result.cdLower=result.crsLower===null?null:cdFromCRS(result.crsLower);
 if(result.phLower<=CD_MODEL.p0){result.status='unbounded';result.unboundedHigh=true;result.reasons.push('Khoảng pH chạm hoặc đi qua 4,04972: không có cận trên hữu hạn trên phần miền xác định.');return result;}
 result.crsUpper=crsFromPhAndL(result.phLower,L);result.cdUpper=result.crsUpper===null?null:cdFromCRS(result.crsUpper);
 result.relativeWidthPercent=100*(result.crsUpper!-result.crsLower!)/center;
 return result;
}
