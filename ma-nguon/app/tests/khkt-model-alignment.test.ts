import assert from 'node:assert/strict';
import test from 'node:test';
import corpus from '../src/data/faq_corpus.json';
import { crsFromPH, crsFromPhAndL, experimentalL } from '../src/utils/cdResearchModel';
import { phSensitivity } from '../src/utils/phSensitivity';
import { chatSafetyGate } from '../src/services/chatSafetyGate';
import { tfidfRuleGate, faqBandFromCrs } from '../src/services/tfidfRuleGate';
import { groundedAnswerAllowed, retrieveScopedChatKnowledge } from '../src/services/chatGrounding';
import type { ChatContext } from '../src/services/chatContextBuilder';
import { hampelFlag, medianAndMad } from '../src/utils/robustStatistics';
import { KNN_FEATURES, predictKnnCd, readKnnCandidate } from '../src/utils/cdKnnResearch';

test('piecewise CRS matches the report at both branches; fixed-L derivative matches finite differences', () => {
  const p = 5.86;
  assert.equal(crsFromPhAndL(p, 0), crsFromPH(p));
  const L = experimentalL(0.06)!;
  assert.equal(L, 7.5);
  const expected = 100 * ((L + .40985) / .40985) ** (-.47414)
    * ((p - 4.04972) / (.39528 + 3.38412 * L / (12.37517 + L))) ** (-1.04905);
  assert.ok(Math.abs(crsFromPhAndL(p, L)! - expected) < 1e-10);
  const result = phSensitivity(p, .1, L);
  assert.equal(result.crsLower, crsFromPhAndL(p + .1, L));
  assert.equal(result.crsUpper, crsFromPhAndL(p - .1, L));
  const h = .00001;
  const numerical = (crsFromPhAndL(p + h, L)! - crsFromPhAndL(p - h, L)!) / (2 * h);
  assert.ok(Math.abs(result.dCrsDPh! - numerical) < 1e-7);
  assert.equal(experimentalL(.97), null);
  assert.equal(crsFromPhAndL(4.04972, L), null);
  assert.equal(crsFromPhAndL(p, -1), null);
});

test('FAQ index has 100 distinct answers, refuses low cosine and yields ranked top 3', () => {
  assert.equal(corpus.length, 100);
  assert.equal(new Set(corpus.map(row => row.answer)).size, 100);
  for (const [i, row] of corpus.entries()) {
    assert.equal(row.id, `FAQ-${String(i + 1).padStart(3, '0')}`);
    const match = tfidfRuleGate(row.question, (row.band as ReturnType<typeof faqBandFromCrs>) ?? null);
    assert.equal(match.top[0]?.entry.id, row.id);
    assert.ok(match.maxCosine > .99);
  }
  assert.equal(tfidfRuleGate('silhouette magnétophone krypton').allowed, false);
  const gate = tfidfRuleGate('Cách sử dụng sản phẩm CDGuard?');
  assert.ok(gate.allowed && gate.top.length === 3 && gate.intent !== null);
  assert.ok(gate.top.every((row, i) => i === 0 || row.cosine <= gate.top[i - 1].cosine));
  for (const question of ['Bón hai lạng vôi cho cây được không?', 'Vườn sầu riêng rồi giải phương trình giúp tôi']) {
    assert.notEqual(chatSafetyGate(question).state, 'allow');
  }
});

test('CRS FAQ excludes contradictory bands and output guard rejects invented figures and doses', () => {
  const context = { garden: {}, tree: { result: { crs: 11.4, status: 'research', band: 'Chỉ số thấp' }, metrics: {} } } as ChatContext;
  const low = tfidfRuleGate('CRS mức thấp nên làm gì?', faqBandFromCrs(11.4));
  assert.equal(low.top[0]?.entry.id, 'FAQ-097');
  const supplied = retrieveScopedChatKnowledge('CRS mức rất cao nên làm gì trước?', context);
  assert.ok(supplied.length > 0);
  assert.ok(!supplied.some(row => ['FAQ-098', 'FAQ-099', 'FAQ-100'].includes(row.id)));
  assert.ok(groundedAnswerAllowed('CRS của cây ở mức thấp.', context));
  assert.ok(!groundedAnswerAllowed('CRS của cây ở mức rất cao.', context));
  assert.ok(!groundedAnswerAllowed('CRS 38,2 điểm.', context));
  assert.ok(!groundedAnswerAllowed('Bón ba ký vôi.', context));
  const missingTree = { garden: { currentCrsMean: 11.4 }, tree: { result: null, metrics: {} } } as ChatContext;
  assert.ok(!groundedAnswerAllowed('CRS của cây: 11,4 điểm.', missingTree));
});

test('Hampel flags both directions using 3 × 1.4826 × MAD; constant series stays indeterminate', () => {
  const { median, mad } = medianAndMad([5.8, 5.9, 6, 6.1, 6.2]);
  assert.equal(median, 6);
  assert.ok(Math.abs(mad! - .1) < 1e-10);
  const high = hampelFlag(6.7, median!, mad!);
  assert.ok(high?.flagged);
  assert.ok(Math.abs(high!.threshold - .44478) < 1e-10);
  assert.equal(hampelFlag(5.3, median!, mad!)?.flagged, true);
  assert.equal(hampelFlag(6.2, median!, mad!)?.flagged, false);
  assert.equal(hampelFlag(6.2, 6, 0), null);
});

test('kNN consumes the Python candidate contract and predicts median of five eligible neighbors', () => {
  const fixture = {
    kind: 'cd-available-knn-pilot-1', target: 'lab_available_cd_mg_kg', extraction_method: 'synthetic test',
    features: [...KNN_FEATURES],
    metric: { validation: 'leave-one-garden-out', holdout_count: 80, mae_mg_kg: .1, median_baseline_mae_mg_kg: .2 },
    training_rows: Array.from({ length: 80 }, (_, i) => ({
      sample_id: `s${i}`, reading_id: `r${i}`, garden_group_id: `g${i % 3}`,
      method: 'synthetic test', features: [4 + i / 100, .5, 30, 25], label: i / 100,
    })),
  };
  assert.equal(predictKnnCd(readKnnCandidate(fixture), [4, .5, 30, 25]), .02);
  assert.equal(predictKnnCd(readKnnCandidate(fixture), [null, .5, 30, 25]), null);
  assert.throws(() => readKnnCandidate({ ...fixture, training_rows: fixture.training_rows.slice(0, 8) }));
  assert.throws(() => readKnnCandidate({ ...fixture, metric: { ...fixture.metric, mae_mg_kg: .2 } }));
});
