import { LEAF_CROPS, type CropId } from '../data/leafDiseaseCatalog';
import { validateLeafImage } from './leafImage';
import type { LeafModelManifest } from './leafModelService';

export interface CropSuggestion { crop: CropId; name: string; score: number }
export interface CropRecognition {
  suggestions: CropSuggestion[];
  uncertain: boolean;
  modelVersion: string;
}

export async function recognizeLeafCrop(file: File): Promise<CropRecognition> {
  validateLeafImage(file);
  const { classifyLeafImage } = await import('./leafModelService');
  const { cropLogits, manifest } = await classifyLeafImage(file);
  return recognitionFromLogits(cropLogits, manifest);
}

export function recognitionFromLogits(cropLogits: number[], manifest: LeafModelManifest): CropRecognition {
  const head = manifest.cropRecognition;
  if (!head || cropLogits.length < 2 || cropLogits.length !== head.classes.length || !cropLogits.every(Number.isFinite)
    || !Number.isFinite(head.temperature) || head.temperature <= 0
    || !Number.isFinite(head.confidenceThreshold) || head.confidenceThreshold < 0 || head.confidenceThreshold > 1
    || !Number.isFinite(head.marginThreshold) || head.marginThreshold < 0 || head.marginThreshold > 1) throw new Error('INVALID_AI_RESPONSE');
  const maximum = Math.max(...cropLogits);
  const weights = cropLogits.map(value => Math.exp((value - maximum) / head.temperature));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const suggestions = head.classes.map((crop, index) => ({
    crop, name: LEAF_CROPS.find(item => item.id === crop)!.name, score: weights[index] / total,
  })).sort((a, b) => b.score - a.score).slice(0, 3);
  return {
    suggestions,
    uncertain: suggestions[0].score < head.confidenceThreshold
      || suggestions[0].score - suggestions[1].score < head.marginThreshold,
    modelVersion: manifest.modelVersion,
  };
}
