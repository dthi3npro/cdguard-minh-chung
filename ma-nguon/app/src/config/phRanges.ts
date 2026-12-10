/** Physical sensor acceptance; not the model's calibration or an agronomic target. */
export const SENSOR_PH_RANGE = [0, 14] as const;
/** Calibration domain of the 8 lab groups (pH 4,445–7,565) used by the current CRS model; outside is extrapolation. */
export const MODEL_PH_DOMAIN = [4.445, 7.565] as const;
/** Default visual extent only. Never use this to reject a sensor reading. */
export const CHART_PH_DOMAIN = [3, 9] as const;
