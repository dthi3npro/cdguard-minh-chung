export function median(values: readonly number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function medianAndMad(values: readonly number[]) {
  const valid = values.filter(Number.isFinite);
  const center = median(valid);
  return { median: center, mad: center === null ? null : median(valid.map(value => Math.abs(value - center))) };
}

/** Evaluate a point against the supplied reference window. */
export function hampelFlag(value: number, center: number, mad: number, scale = 1.4826, multiplier = 3) {
  if (!Number.isFinite(value) || !Number.isFinite(center) || !Number.isFinite(mad) || mad <= 0) return null;
  const robustSigma = scale * mad;
  return { robustSigma, threshold: multiplier * robustSigma, flagged: Math.abs(value - center) > multiplier * robustSigma };
}
