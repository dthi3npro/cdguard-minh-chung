export function validateLeafImage(file: File): void {
  if (!file.type.startsWith('image/') || file.size === 0) throw new Error('INVALID_IMAGE');
  if (file.size > 10 * 1024 * 1024) throw new Error('IMAGE_TOO_LARGE');
}

export function validateLeafPhotoScore(scores: ArrayLike<number> | undefined, minimum: number): void {
  if (scores?.length !== 1 || !Number.isFinite(scores[0]) || !Number.isFinite(minimum)) throw new Error('MODEL_UNAVAILABLE');
  if (scores[0] < minimum) throw new Error('LEAF_PHOTO_UNCLEAR');
}

export function validateLeafImagePixels(pixels: Uint8ClampedArray, size: number): void {
  const grayscale = new Float32Array(size * size);
  let brightness = 0;
  for (let i = 0; i < grayscale.length; i++) {
    const offset = i * 4;
    const r = pixels[offset], g = pixels[offset + 1], b = pixels[offset + 2];
    brightness += (r + g + b) / (3 * 255);
    grayscale[i] = .299 * r + .587 * g + .114 * b;
  }
  const average = brightness / grayscale.length;
  if (average < .04 || average > .96) throw new Error('IMAGE_POOR_QUALITY');

  let sum = 0;
  let squares = 0;
  for (let y = 1; y < size - 1; y++) {
    for (let x = 1; x < size - 1; x++) {
      const i = y * size + x;
      const laplacian = grayscale[i - 1] + grayscale[i + 1] + grayscale[i - size] + grayscale[i + size] - 4 * grayscale[i];
      sum += laplacian;
      squares += laplacian * laplacian;
    }
  }
  const count = (size - 2) ** 2;
  // shortcut: full-frame sharpness can miss blur over just the leaf, revisit with a leaf mask and field validation.
  if (squares / count - (sum / count) ** 2 < 12) throw new Error('IMAGE_BLURRY');
}

export async function readLeafImage(file: File): Promise<HTMLImageElement> {
  validateLeafImage(file);
  const source = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('IMAGE_READ_FAILED'));
      element.src = source;
    });
    if (Math.min(image.naturalWidth, image.naturalHeight) < 128) throw new Error('IMAGE_TOO_SMALL');
    return image;
  } finally {
    URL.revokeObjectURL(source);
  }
}
