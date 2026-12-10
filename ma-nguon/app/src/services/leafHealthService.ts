import { validateLeafImage } from './leafImage';
import type { CropId } from '../data/leafDiseaseCatalog';
import { analysisFromLogits, type LeafHealthAnalysis } from './leafDiseaseAnalysis';
import { recognitionFromLogits } from './leafCropRecognition';
import type { LeafModelManifest } from './leafModelService';
export { analysisFromLogits, parseLeafHealthAnalysis } from './leafDiseaseAnalysis';
export type { LeafHealthStatus, LeafAnalysisEngine, LeafHealthAnalysis, LeafCandidate } from './leafDiseaseAnalysis';

export async function analyzeLeafHealth(file: File, crop: CropId = 'durian'): Promise<LeafHealthAnalysis> {
  validateLeafImage(file);
  const { classifyLeafImage } = await import('./leafModelService');
  const { logits, cropLogits, manifest } = await classifyLeafImage(file);
  return analysisFromImageLogits(logits, cropLogits, manifest, crop);
}

export function analysisFromImageLogits(logits: number[], cropLogits: number[], manifest: LeafModelManifest, crop: CropId): LeafHealthAnalysis {
  const recognition = recognitionFromLogits(cropLogits, manifest);
  if (recognition.uncertain) throw new Error('LEAF_CROP_UNCLEAR');
  if (recognition.suggestions[0].crop !== crop) throw new Error('LEAF_CROP_MISMATCH');
  return analysisFromLogits(logits, manifest, crop);
}
