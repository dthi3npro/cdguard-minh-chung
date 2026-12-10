import assert from 'node:assert/strict';
import test from 'node:test';
import * as leafHealth from '../src/services/leafHealthService';
import * as leafImage from '../src/services/leafImage';
import type { LeafModelManifest } from '../src/services/leafModelService';

const manifest: LeafModelManifest = {
  modelVersion: 'test-leaf', modelSha256: '', inputSize: 224, mean: [0, 0, 0], std: [1, 1, 1],
  classes: ['Leaf_Healthy', 'Leaf_Blight', 'mango_healthy', 'mango_anthracnose'],
  crops: {
    durian: { classes: ['Leaf_Healthy', 'Leaf_Blight'], temperature: 1, confidenceThreshold: .55, marginThreshold: .15, hasHealthyClass: true },
    mango: { classes: ['mango_healthy', 'mango_anthracnose'], temperature: 1, confidenceThreshold: .55, marginThreshold: .15, hasHealthyClass: true },
  },
  cropRecognition: { classes: ['durian', 'mango'], temperature: 1, confidenceThreshold: .65, marginThreshold: .20 },
};

test('a manual selection cannot override confident recognition of a different crop', () => {
  assert.throws(() => leafHealth.analysisFromImageLogits([0, 12, 12, 0], [0, 12], manifest, 'durian'), /LEAF_CROP_MISMATCH/);
  const result = leafHealth.analysisFromImageLogits([0, 12, 12, 0], [0, 12], manifest, 'mango');
  assert.equal(result.status, 'healthy');
  assert.equal(result.candidates[0].classId, 'mango_healthy');
});

test('disease confidence cannot override uncertain crop recognition', () => {
  assert.throws(() => leafHealth.analysisFromImageLogits([12, 0, 0, 0], [.1, 0], manifest, 'durian'), /LEAF_CROP_UNCLEAR/);
  assert.equal(leafHealth.analysisFromImageLogits([12, 0, 0, 0], [12, 0], manifest, 'durian').status, 'healthy');
});

test('a low-confidence disease result contains no scores, classes or disease guidance', () => {
  const result = leafHealth.analysisFromLogits([2, 2, 0, 0], manifest, 'durian');
  assert.equal(result.status, 'unclear');
  assert.equal(result.confidence, 0);
  assert.deepEqual(result.candidates, []);
  assert.deepEqual(result.possibleCauses, []);
  assert.equal(result.recommendedActions.length, 1);
  assert.match(result.recommendedActions[0], /Chụp lại/);
  assert.equal(result.needsExpert, false);
});

test('a middling exposure does not pass the sharpness check on its own', () => {
  const size = 32;
  const pixels = new Uint8ClampedArray(size * size * 4).fill(128);
  assert.throws(() => leafImage.validateLeafImagePixels(pixels, size), /IMAGE_BLURRY/);
  for (let x = 0; x < size; x++) {
    for (let y = 0; y < size; y++) {
      pixels.fill(x < size / 2 ? 72 : 184, (y * size + x) * 4, (y * size + x) * 4 + 3);
    }
  }
  assert.doesNotThrow(() => leafImage.validateLeafImagePixels(pixels, size));
  assert.throws(() => leafImage.validateLeafImagePixels(pixels.fill(0), size), /IMAGE_POOR_QUALITY/);
});

test('the leaf-photo gate abstains below threshold and fails closed on an invalid model output', () => {
  const threshold = 4.5;
  assert.doesNotThrow(() => leafImage.validateLeafPhotoScore(new Float32Array([threshold]), threshold));
  assert.throws(() => leafImage.validateLeafPhotoScore(new Float32Array([4.49]), threshold), /LEAF_PHOTO_UNCLEAR/);
  for (const output of [undefined, [], [Number.NaN], [7, 8]]) {
    assert.throws(() => leafImage.validateLeafPhotoScore(output, threshold), /MODEL_UNAVAILABLE/);
  }
});

test('parses a structured leaf-health result and clamps confidence', () => {
  const result = leafHealth.parseLeafHealthAnalysis('```json\n{"status":"attention","title":"Có đốm cần theo dõi","confidence":108,"observedSigns":["đốm nâu"],"possibleCauses":["tổn thương lá"],"recommendedActions":["chụp lại mặt dưới lá"],"needsExpert":true,"note":"Không phải chẩn đoán."}\n```');
  assert.equal(result.status, 'attention');
  assert.equal(result.confidence, 100);
  assert.deepEqual(result.observedSigns, ['đốm nâu']);
  assert.equal(result.needsExpert, true);
});

test('rejects an AI response that is not JSON', () => {
  assert.throws(() => leafHealth.parseLeafHealthAnalysis('Không có kết quả'));
});
