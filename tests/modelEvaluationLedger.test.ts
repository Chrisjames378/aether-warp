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
});
