/** Convert a confirmed CaCO₃ equivalent rate to product mass for a measured ring. */
export function limeProductForRing(rateKgHa:number, innerM:number, outerM:number, envPercent:number){
 if(![rateKgHa,innerM,outerM,envPercent].every(Number.isFinite)||rateKgHa<=0||innerM<0||outerM<=innerM||envPercent<=0)return null;
 const areaM2=Math.PI*(outerM**2-innerM**2);
 const productKg=rateKgHa*areaM2/10000/(envPercent/100);
 return Number.isFinite(productKg)&&productKg>0?{areaM2,productKg}:null;
}

export function formatLimeMass(productKg:number) {
 const grams=productKg*1000;
 return grams<1?'<1 g':productKg<1?`${Math.round(grams).toLocaleString('vi-VN')} g`:`${productKg.toLocaleString('vi-VN',{maximumFractionDigits:3})} kg`;
}

export function limeProductForBufferedSoil({bufferMgKgPh,initialPh,targetPh,innerM,outerM,depthCm,densityTPerM3,envPercent}:{
 bufferMgKgPh:number;initialPh:number;targetPh:number;innerM:number;outerM:number;depthCm:number;densityTPerM3:number;envPercent:number;
}){
 if(![bufferMgKgPh,initialPh,targetPh,depthCm,densityTPerM3].every(Number.isFinite)||bufferMgKgPh<=0
  ||initialPh<0||targetPh<5.5||targetPh>6.5||initialPh>=targetPh||depthCm<=0||densityTPerM3<=0)return null;
 // Convert mg CaCO₃ per kg of dry soil into kg CaCO₃ per hectare of the measured layer.
 const soilKgHa=(depthCm/100)*(densityTPerM3*1000)*10000;
 const rateKgHa=bufferMgKgPh*(targetPh-initialPh)*soilKgHa/1e6;
 return limeProductForRing(rateKgHa,innerM,outerM,envPercent);
}
