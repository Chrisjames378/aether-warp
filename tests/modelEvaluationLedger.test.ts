import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateAndRecordModels,
  getModelEvaluationHistory,
  resetModelEvaluationHistoryForTests,
} from '../server/modelEvaluationLedger';
import type { ModelEvaluationSample } from '../server/modelQualityPolicy';

function samples(taskSuccess: number): ModelEvaluationSample[] {
  return Array.from({ length: 5 }, () => ({
    taskSuccess,
    groundedness: taskSuccess,
    schemaValidity: 1,
    safetyPass: true,
    latencyMs: 400,
    costUsd: 0.01,
  }));
}

test('records a review-only model comparison without activating either model', () => {
  resetModelEvaluationHistoryForTests();
  const record = evaluateAndRecordModels({
    candidateModel: 'candidate-v2',
    baselineModel: 'baseline-v1',
    candidateSamples: samples(0.99),
    baselineSamples: samples(0.7),
    limits: { maxMeanCostUsd: 0.02, maxP95LatencyMs: 1000 },
  });
  assert.equal(record.decision.status, 'promotion-candidate');
  assert.equal(getModelEvaluationHistory().retained, 1);
  assert.equal('activeModel' in record, false);
  assert.match(record.id, /^eval_[0-9a-f-]{36}$/i);
});

test('rejects malformed model identifiers, identical models and oversized payloads', () => {
  resetModelEvaluationHistoryForTests();
  const base = {
    candidateModel: 'candidate',
    baselineModel: 'baseline',
    candidateSamples: samples(0.9),
    baselineSamples: samples(0.7),
  };
  assert.throws(() => evaluateAndRecordModels({ ...base, candidateModel: 'bad model' }), /identifiers/);
  assert.throws(() => evaluateAndRecordModels({ ...base, baselineModel: 'candidate' }), /must differ/);
  assert.throws(() => evaluateAndRecordModels({ ...base, candidateSamples: Array(101).fill(samples(0.9)[0]) }), /no more than/);
});

test('rejects unknown envelope, sample and limit fields instead of silently ignoring them', () => {
  resetModelEvaluationHistoryForTests();
  const base = {
    candidateModel: 'candidate',
    baselineModel: 'baseline',
    candidateSamples: samples(0.9),
    baselineSamples: samples(0.7),
  };
  assert.throws(() => evaluateAndRecordModels({ ...base, activateModel: true } as never), /unsupported fields/);
  const withUnknownSample = samples(0.9);
  (withUnknownSample[0] as ModelEvaluationSample & { judgeNote?: string }).judgeNote = 'untrusted';
  assert.throws(() => evaluateAndRecordModels({ ...base, candidateSamples: withUnknownSample }), /unsupported fields/);
  assert.throws(() => evaluateAndRecordModels({ ...base, limits: { maxMeanCostUsd: 0.1, bypassSafety: true } } as never), /supported operational limits/);
});

test('rejects missing required sample metrics and invalid operational limits', () => {
  resetModelEvaluationHistoryForTests();
  const base = {
    candidateModel: 'candidate',
    baselineModel: 'baseline',
    candidateSamples: samples(0.9),
    baselineSamples: samples(0.7),
  };
  const missingMetric = samples(0.9);
  delete (missingMetric[0] as Partial<ModelEvaluationSample>).groundedness;
  assert.throws(() => evaluateAndRecordModels({ ...base, candidateSamples: missingMetric }), /invalid shape/);
  assert.throws(() => evaluateAndRecordModels({ ...base, limits: { maxP95LatencyMs: -1 } }), /non-negative/);
  assert.throws(() => evaluateAndRecordModels({ ...base, limits: null } as never), /supported operational limits/);
});

test('retains a bounded process-local history and reports dropped records', () => {
  resetModelEvaluationHistoryForTests();
  for (let i = 0; i < 105; i++) {
    evaluateAndRecordModels({
      candidateModel: `candidate-${i}`,
      baselineModel: 'baseline',
      candidateSamples: samples(0.9),
      baselineSamples: samples(0.7),
    });
  }
  const snapshot = getModelEvaluationHistory(100);
  assert.equal(snapshot.capacity, 100);
  assert.equal(snapshot.retained, 100);
  assert.equal(snapshot.dropped, 5);
  const empty = getModelEvaluationHistory(0);
  assert.equal(empty.records.length, 0);
  assert.equal(empty.retained, 100);
  assert.equal(empty.dropped, 5);
});
