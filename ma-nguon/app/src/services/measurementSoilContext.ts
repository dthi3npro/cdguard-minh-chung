import type {Garden} from '../types';
export interface MeasurementSoilContext {
 soilTexture:string; clayPercent:number|null; limingHistory:Garden['limingHistory']|null; capturedAt:number;
}
/** Supplementary garden profile at save time, not a per-tree override or model input. */
export function snapshotMeasurementSoil(garden:Pick<Garden,'soilTexture'|'clayPercent'|'limingHistory'>,capturedAt:number):MeasurementSoilContext {
 return {soilTexture:garden.soilTexture??'unknown',clayPercent:garden.clayPercent??null,
  limingHistory:garden.limingHistory===undefined?null:structuredClone(garden.limingHistory),capturedAt};
}
