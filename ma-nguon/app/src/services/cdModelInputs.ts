import {isUsdaTexture,normalizeSoilTexture,soilTextureLabel} from '../config/soilParams';

/** Input preparation only. No coefficients, predictions, risk thresholds or lime efficacy. */
export function buildCdModelInputs(garden:{soilType?:string;soilTexture?:unknown;limingHistory?:unknown},now=Date.now()){
 const texture=normalizeSoilTexture(garden.soilTexture);
 const textureStatus=texture==='unknown'?'unknown':isUsdaTexture(texture)?'usda_class':'legacy_group';
 const row=garden.limingHistory&&typeof garden.limingHistory==='object'&&!Array.isArray(garden.limingHistory)?garden.limingHistory as Record<string,unknown>:{};
 const status=row.status==='never'||row.status==='applied'?row.status:'unknown';
 const amount=status==='never'?0:status==='applied'&&typeof row.amount==='number'&&Number.isFinite(row.amount)&&row.amount>0?row.amount:null;
 const unit=status==='applied'&&(row.unit==='g'||row.unit==='kg')?row.unit:null;
 const product=status==='applied'&&typeof row.product==='string'&&row.product.trim()?row.product:null;
 const day=status==='applied'&&typeof row.appliedOn==='string'?row.appliedOn:null;
 const timestamp=day&&/^\d{4}-\d{2}-\d{2}$/.test(day)?Date.parse(`${day}T00:00:00Z`):NaN;
 const today=Number.isFinite(now)?new Date(now).toLocaleDateString('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'}):'';
 const elapsed=(Date.parse(`${today}T00:00:00Z`)-timestamp)/86400000;
 const validDay=Number.isFinite(timestamp)&&new Date(timestamp).toISOString().slice(0,10)===day&&Number.isFinite(elapsed)&&elapsed>=0;
 const description=typeof garden.soilType==='string'?garden.soilType.trim():'';
 return {
  soilCharacteristics:{description:description||null,provenance:description?'user_declared':'unknown',analysisConfirmed:false},
  texture:{id:texture,status:textureStatus,source:'unknown' as const},
  lime:{status,amount,unit,amountKg:status==='never'?0:amount!==null&&unit?unit==='g'?amount/1000:amount:null,
   unitStatus:status==='never'?'not_applicable':status==='unknown'?'unknown':unit?'known':row.unit==null||row.unit===''?'missing':'unsupported',
   product,appliedOn:validDay?day:null,daysSinceLime:validDay?elapsed:null,
   missing:status==='unknown'?['history']:status==='never'?[]:[...(amount===null?['amount']:[]),...(!unit?['unit']:[]),...(!validDay?['appliedOn']:[])],
  },
  modelSelection:{groupKey:isUsdaTexture(texture)?texture:null,model:null,status:'not_calculated' as const,
   reason:textureStatus==='unknown'?'Chưa xác định sa cấu; chưa chọn được nhóm mô hình.':textureStatus==='legacy_group'?'Nhóm sa cấu cũ chưa tương đương một lớp USDA; chưa chọn mô hình.':`Sa cấu ${soilTextureLabel(texture)}: chưa có mô hình Cd linh động đã kiểm định cho lớp này.`},
  // Raw input is carried separately and never normalized in place or written to storage.
  raw:{soilType:garden.soilType,soilTexture:garden.soilTexture,limingHistory:garden.limingHistory},
 };
}
