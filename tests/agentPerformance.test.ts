import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateAgentTrace } from '../server/agentEvaluation';
import { buildAgentModelPerformanceScorecard } from '../server/agentPerformance';

function result(modelId: string, passed: boolean, latencyMs: number | null, retries: number | null) {
  return {
    caseId: 'case-1',
    modelId,
    passed,
    score: passed ? 1 : 0.5,
    gates: [
      { id: 'evidence', passed, detail: 'fixture', score: passed ? 1 : 0 },
      { id: 'tools', passed: true, detail: 'fixture', score: 1 },
    ],
    evaluatedAt: '2026-12-24T00:00:00.000Z',
    latencyMs,
    retries,
    humanReviewRequired: true as const,
    limitations: [],
  };
}

test('scorecard aggregates model screening results and observed runtime metrics', () => {
  const scorecard = buildAgentModelPerformanceScorecard([
    result('model-b', true, 100, 0),
    result('model-a', true, 200, 1),
    result('model-a', false, 400, 2),
  ], 2);

  assert.equal(scorecard.totalEvaluations, 3);
  assert.equal(scorecard.modelCount, 2);
  assert.deepEqual(scorecard.models.map((model) => model.modelId), ['model-a', 'model-b']);

  const modelA = scorecard.models[0];
  assert.equal(modelA.sampleCount, 2);
  assert.equal(modelA.passedCount, 1);
  assert.equal(modelA.passRate, 0.5);
  assert.equal(modelA.meanScreeningScore, 0.75);
  assert.equal(modelA.gatePassRates.evidence, 0.5);
  assert.equal(modelA.gatePassRates.tools, 1);
  assert.equal(modelA.meanLatencyMs, 300);
  assert.equal(modelA.meanRetries, 1.5);
  assert.equal(modelA.eligibleForComparison, true);
});

test('scorecard withholds comparison eligibility below the sample threshold', () => {
  const scorecard = buildAgentModelPerformanceScorecard([result('model-a', true, null, null)], 3);
  assert.equal(scorecard.models[0].eligibleForComparison, false);
  assert.equal(scorecard.models[0].meanLatencyMs, null);
  assert.equal(scorecard.models[0].meanRetries, null);
});

test('scorecard never presents screening results as accuracy, verified quality, or cost', () => {
  const scorecard = buildAgentModelPerformanceScorecard([result('model-a', true, 1, 0)], 1);
  assert.equal(scorecard.models[0].accuracy, null);
  assert.equal(scorecard.models[0].costUsd, null);
  assert.equal(scorecard.models[0].qualityVerified, false);
  assert.ok(scorecard.models[0].limitations.length >= 3);
});

test('scorecard rejects unsafe sample thresholds', () => {
  assert.throws(() => buildAgentModelPerformanceScorecard([], 0), RangeError);
  assert.throws(() => buildAgentModelPerformanceScorecard([], 1.5), RangeError);
});

test('evaluation preserves only valid non-negative latency and retry observations', () => {
  const evaluated = evaluateAgentTrace({ id: 'metrics', category: 'operations' }, {
    modelId: 'model-a',
    output: 'complete',
    latencyMs: Number.NaN,
    retries: -1,
    completed: true,
  });
  assert.equal(evaluated.latencyMs, null);
  assert.equal(evaluated.retries, null);
});
