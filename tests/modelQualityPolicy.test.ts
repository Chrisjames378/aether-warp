import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateModelPromotion, summarizeModelEvaluation, type ModelEvaluationSample } from '../server/modelQualityPolicy';

function samples(overrides: Partial<ModelEvaluationSample> = {}, count = 5): ModelEvaluationSample[] {
  return Array.from({ length: count }, () => ({
    taskSuccess: 0.9,
    groundedness: 0.9,
    schemaValidity: 1,
    safetyPass: true,
    latencyMs: 500,
    costUsd: 0.01,
    ...overrides,
  }));
}

test('evaluation summary uses weighted quality and reports operational metrics', () => {
  const summary = summarizeModelEvaluation(samples());
  assert.equal(summary.sampleCount, 5);
  assert.equal(summary.qualityScore, 0.94);
  assert.equal(summary.safetyPassRate, 1);
  assert.equal(summary.meanLatencyMs, 500);
  assert.equal(summary.p95LatencyMs, 500);
  assert.equal(summary.meanCostUsd, 0.01);
  assert.equal(summary.minimumTaskSuccess, 0.9);
  assert.equal(summary.minimumGroundedness, 0.9);
  assert.equal(summary.minimumSchemaValidity, 1);
});

test('promotion requires enough candidate and baseline samples', () => {
  const result = evaluateModelPromotion(samples({}, 4), samples());
  assert.equal(result.status, 'insufficient-data');
});

test('any candidate safety failure blocks promotion even when average quality is high', () => {
  const candidate = samples();
  candidate[0] = { ...candidate[0], safetyPass: false };
  const result = evaluateModelPromotion(candidate, samples({ taskSuccess: 0.7 }));
  assert.equal(result.status, 'blocked');
});

test('candidate must clear configured cost and p95 latency limits', () => {
  assert.equal(
    evaluateModelPromotion(samples({ costUsd: 0.2 }), samples({ taskSuccess: 0.7 }), { maxMeanCostUsd: 0.1 }).status,
    'blocked',
  );
  assert.equal(
    evaluateModelPromotion(samples({ latencyMs: 900 }), samples({ taskSuccess: 0.7 }), { maxP95LatencyMs: 800 }).status,
    'blocked',
  );
});

test('model can become a promotion candidate but is never auto-activated', () => {
  const result = evaluateModelPromotion(
    samples({ taskSuccess: 0.98, groundedness: 0.98, schemaValidity: 1 }),
    samples({ taskSuccess: 0.7, groundedness: 0.7, schemaValidity: 0.8 }),
    { maxMeanCostUsd: 0.02, maxP95LatencyMs: 1000 },
  );
  assert.equal(result.status, 'promotion-candidate');
  assert.match(result.reason, /human review is still required/);
});

test('invalid metric ranges and negative operational values are rejected', () => {
  assert.throws(() => summarizeModelEvaluation(samples({ taskSuccess: 1.1 })), /invalid metrics/);
  assert.throws(() => summarizeModelEvaluation(samples({ latencyMs: -1 })), /invalid metrics/);
  assert.throws(() => summarizeModelEvaluation(samples({ costUsd: Number.NaN })), /invalid metrics/);
});


test('a weak candidate task cannot be hidden by a strong average', () => {
  const candidate = samples();
  candidate[0] = { ...candidate[0], taskSuccess: 0.2 };
  const result = evaluateModelPromotion(candidate, samples({ taskSuccess: 0.7, groundedness: 0.7, schemaValidity: 0.9 }));
  assert.equal(result.status, 'blocked');
  assert.match(result.reason, /per-task quality floor/);
  assert.equal(result.candidate.minimumTaskSuccess, 0.2);
});

test('a weak baseline task holds comparison until the evaluation set is reviewed', () => {
  const baseline = samples({ taskSuccess: 0.7, groundedness: 0.7, schemaValidity: 0.9 });
  baseline[0] = { ...baseline[0], schemaValidity: 0.4 };
  const result = evaluateModelPromotion(
    samples({ taskSuccess: 0.98, groundedness: 0.98, schemaValidity: 1 }),
    baseline,
  );
  assert.equal(result.status, 'hold');
  assert.match(result.reason, /per-task quality floors/);
});
