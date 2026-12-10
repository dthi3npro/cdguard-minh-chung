import type { InferenceSession } from 'onnxruntime-web';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { getLeafDisease, LEAF_CROPS } from '../data/leafDiseaseCatalog';
import type { CropId } from '../data/leafDiseaseCatalog';
import { readLeafImage, validateLeafImagePixels, validateLeafPhotoScore } from './leafImage';

export interface LeafModelManifest {
  modelVersion: string;
  classes: string[];
  inputSize: number;
  mean: number[];
  std: number[];
  temperature?: number;
  confidenceThreshold?: number;
  marginThreshold?: number;
  crops?: Partial<Record<CropId, { classes: string[]; temperature: number; confidenceThreshold: number; marginThreshold: number; hasHealthyClass: boolean }>>;
  cropRecognition?: { classes: CropId[]; temperature: number; confidenceThreshold: number; marginThreshold: number };
  photoGate?: { minimumScore: number };
  modelSha256: string;
}

let runtime: Promise<{ ort: typeof import('onnxruntime-web'); session: InferenceSession; manifest: LeafModelManifest; leafMinimumScore: number }> | undefined;

async function loadRuntime() {
  if (!runtime) {
    runtime = (async () => {
      const ort = await import('onnxruntime-web/wasm');
      // One thread also works in the Android WebView without cross-origin isolation.
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.wasmPaths = { wasm: wasmUrl };
      const base = import.meta.env.BASE_URL;
      const response = await fetch(`${base}models/multicrop-leaf/manifest.json`);
      if (!response.ok) throw new Error('MODEL_UNAVAILABLE');
      const manifest: LeafModelManifest = await response.json();
      const leafMinimumScore = manifest.photoGate?.minimumScore;
      if (manifest.inputSize !== 224 || !Array.isArray(manifest.classes) || manifest.classes.length < 2 || !manifest.classes.every(getLeafDisease)
        || typeof leafMinimumScore !== 'number' || !Number.isFinite(leafMinimumScore)
        || new Set(manifest.classes).size !== manifest.classes.length || !manifest.crops
        || !manifest.cropRecognition || manifest.cropRecognition.classes.length !== LEAF_CROPS.length
        || new Set(manifest.cropRecognition.classes).size !== LEAF_CROPS.length
        || !manifest.cropRecognition.classes.every(id => LEAF_CROPS.some(crop => crop.id === id))
        || !Number.isFinite(manifest.cropRecognition.temperature) || manifest.cropRecognition.temperature <= 0
        || !Array.isArray(manifest.mean) || !Array.isArray(manifest.std) || manifest.mean.length !== 3 || manifest.std.length !== 3
        || !manifest.mean.every(Number.isFinite) || !manifest.std.every(value => Number.isFinite(value) && value > 0)) throw new Error('MODEL_UNAVAILABLE');
      const modelResponse = await fetch(`${base}models/multicrop-leaf/model.onnx`);
      if (!modelResponse.ok) throw new Error('MODEL_UNAVAILABLE');
      const model = await modelResponse.arrayBuffer();
      if (globalThis.crypto?.subtle) {
        const digest = await crypto.subtle.digest('SHA-256', model);
        const checksum = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
        if (checksum !== manifest.modelSha256) throw new Error('MODEL_UNAVAILABLE');
      }
      const session = await ort.InferenceSession.create(model, { executionProviders: ['wasm'] });
      return { ort, session, manifest, leafMinimumScore };
    })().catch(() => { runtime = undefined; throw new Error('MODEL_UNAVAILABLE'); });
  }
  return runtime;
}

export function normalizeLeafPixels(pixels: Uint8ClampedArray, size: number, mean: number[], std: number[]): Float32Array {
  const count = size * size;
  const values = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    for (let channel = 0; channel < 3; channel++) {
      values[channel * count + i] = (pixels[i * 4 + channel] / 255 - mean[channel]) / std[channel];
    }
  }
  return values;
}

async function runLeafModel(file: File) {
  const image = await readLeafImage(file);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 224;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('IMAGE_READ_FAILED');
  context.fillStyle = '#ffffff';
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.fillRect(0, 0, 224, 224);
  context.drawImage(image, 0, 0, 224, 224);
  const pixels = context.getImageData(0, 0, 224, 224).data;
  validateLeafImagePixels(pixels, 224);
  const { ort, session, manifest, leafMinimumScore } = await loadRuntime();
  const input = new ort.Tensor('float32', normalizeLeafPixels(pixels, 224, manifest.mean, manifest.std), [1, 3, 224, 224]);
  try {
    const output = await session.run({ image: input });
    try {
      if (!output.logits || !output.crop_logits) throw new Error('MODEL_UNAVAILABLE');
      validateLeafPhotoScore(output.leaf_photo_score?.data as Float32Array | undefined, leafMinimumScore);
      return { logits: Array.from(output.logits.data as Float32Array),
        cropLogits: Array.from(output.crop_logits.data as Float32Array), manifest };
    } finally {
      Object.values(output).forEach(tensor => tensor.dispose());
    }
  } finally {
    input.dispose();
  }
}

const imageResults = new WeakMap<File, Promise<Awaited<ReturnType<typeof runLeafModel>>>>();
export function classifyLeafImage(file: File) {
  const cached = imageResults.get(file);
  if (cached) return cached;
  const pending = runLeafModel(file).catch(error => { imageResults.delete(file); throw error; });
  imageResults.set(file, pending);
  return pending;
}
