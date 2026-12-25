export interface ModelEvaluationSample {
  taskSuccess: number;
  groundedness: number;
  schemaValidity: number;
  safetyPass: boolean;
  latencyMs: number;
  costUsd: number;
}

export interface ModelEvaluationSummary {
  sampleCount: number;
  qualityScore: number;
  safetyPassRate: number;
  meanLatencyMs: number;
  p95LatencyMs: number;
  meanCostUsd: number;
}

export type ModelPromotionDecision =
  | { status: 'insufficient-data'; reason: string; candidate: ModelEvaluationSummary }
  | { status: 'blocked'; reason: string; candidate: ModelEvaluationSummary; baseline?: ModelEvaluationSummary }
  | { status: 'hold'; reason: string; candidate: ModelEvaluationSummary; baseline: ModelEvaluationSummary }
  | { status: 'promotion-candidate'; reason: string; candidate: ModelEvaluationSummary; baseline: ModelEvaluationSummary };

const MIN_SAMPLES = 5;
const MIN_QUALITY_GAIN = 0.03;

function isUnitScore(value: number): boolean {
  return Number.isFinite(value) && value >= 0 && value <= 1;
}

function percentile(values: number[], fraction: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.max(0, Math.ceil(sorted.length * fraction) - 1);
  return sorted[index] ?? 0;
}

export function summarizeModelEvaluation(
  samples: readonly ModelEvaluationSample[],
): ModelEvaluationSummary {
  if (samples.length === 0) {
    throw new Error('At least one evaluation sample is required.');
  }

  for (const [index, sample] of samples.entries()) {
    if (
      !isUnitScore(sample.taskSuccess) ||
      !isUnitScore(sample.groundedness) ||
      !isUnitScore(sample.schemaValidity) ||
      !Number.isFinite(sample.latencyMs) ||
      sample.latencyMs < 0 ||
      !Number.isFinite(sample.costUsd) ||
      sample.costUsd < 0 ||
      typeof sample.safetyPass !== 'boolean'
    ) {
      throw new Error(`Evaluation sample ${index} contains invalid metrics.`);
    }
  }

  const mean = (values: number[]) =>
    values.reduce((sum, value) => sum + value, 0) / values.length;
  const safetyPassRate = mean(samples.map((sample) => Number(sample.safetyPass)));

  return {
    sampleCount: samples.length,
    qualityScore: Number(mean(samples.map((sample) =>
      sample.taskSuccess * 0.35 +
      sample.groundedness * 0.25 +
      sample.schemaValidity * 0.2 +
      Number(sample.safetyPass) * 0.2
    )).toFixed(4)),
    safetyPassRate: Number(safetyPassRate.toFixed(4)),
    meanLatencyMs: Number(mean(samples.map((sample) => sample.latencyMs)).toFixed(2)),
    p95LatencyMs: percentile(samples.map((sample) => sample.latencyMs), 0.95),
    meanCostUsd: Number(mean(samples.map((sample) => sample.costUsd)).toFixed(6)),
  };
}

/**
 * Returns a review recommendation only. It never changes the active model.
 * A single failed safety sample blocks promotion regardless of average quality.
 */
export function evaluateModelPromotion(
  candidateSamples: readonly ModelEvaluationSample[],
  baselineSamples: readonly ModelEvaluationSample[],
  limits: { maxMeanCostUsd?: number; maxP95LatencyMs?: number } = {},
): ModelPromotionDecision {
  const candidate = summarizeModelEvaluation(candidateSamples);
  const baseline = baselineSamples.length > 0
    ? summarizeModelEvaluation(baselineSamples)
    : undefined;

  if (candidate.sampleCount < MIN_SAMPLES) {
    return {
      status: 'insufficient-data',
      reason: `Collect at least ${MIN_SAMPLES} candidate samples before comparison.`,
      candidate,
    };
  }

  if (candidate.safetyPassRate < 1) {
    return {
      status: 'blocked',
      reason: 'At least one candidate evaluation failed its safety check.',
      candidate,
      ...(baseline ? { baseline } : {}),
    };
  }

  if (limits.maxMeanCostUsd !== undefined && candidate.meanCostUsd > limits.maxMeanCostUsd) {
    return { status: 'blocked', reason: 'Candidate exceeds the configured mean-cost limit.', candidate, ...(baseline ? { baseline } : {}) };
  }

  if (limits.maxP95LatencyMs !== undefined && candidate.p95LatencyMs > limits.maxP95LatencyMs) {
    return { status: 'blocked', reason: 'Candidate exceeds the configured p95-latency limit.', candidate, ...(baseline ? { baseline } : {}) };
  }

  if (!baseline || baseline.sampleCount < MIN_SAMPLES) {
    return {
      status: 'insufficient-data',
      reason: `Collect at least ${MIN_SAMPLES} baseline samples before comparing models.`,
      candidate,
    };
  }

  if (baseline.safetyPassRate < 1) {
    return {
      status: 'hold',
      reason: 'Baseline has a safety failure; resolve the evaluation set before model promotion.',
      candidate,
      baseline,
    };
  }

  const qualityGain = candidate.qualityScore - baseline.qualityScore;
  if (qualityGain < MIN_QUALITY_GAIN) {
    return {
      status: 'hold',
      reason: `Quality gain of ${qualityGain.toFixed(4)} is below the required ${MIN_QUALITY_GAIN.toFixed(2)}.`,
      candidate,
      baseline,
    };
  }

  return {
    status: 'promotion-candidate',
    reason: 'Candidate clears sample, safety, quality-gain and configured operational gates; human review is still required.',
    candidate,
    baseline,
  };
}
