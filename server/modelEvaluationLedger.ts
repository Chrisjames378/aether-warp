import {
  evaluateModelPromotion,
  type ModelEvaluationSample,
  type ModelPromotionDecision,
} from './modelQualityPolicy';

const MAX_SAMPLES_PER_MODEL = 100;
const MAX_HISTORY = 100;

export interface ModelEvaluationRecord {
  id: string;
  candidateModel: string;
  baselineModel: string;
  evaluatedAt: string;
  decision: ModelPromotionDecision;
}

export interface ModelEvaluationInput {
  candidateModel: string;
  baselineModel: string;
  candidateSamples: ModelEvaluationSample[];
  baselineSamples: ModelEvaluationSample[];
  limits?: { maxMeanCostUsd?: number; maxP95LatencyMs?: number };
}

const history: ModelEvaluationRecord[] = [];
let dropped = 0;

export function evaluateAndRecordModels(input: ModelEvaluationInput): ModelEvaluationRecord {
  if (!input || typeof input !== 'object') throw new Error('Evaluation payload is required.');
  const candidateModel = typeof input.candidateModel === 'string' ? input.candidateModel.trim() : '';
  const baselineModel = typeof input.baselineModel === 'string' ? input.baselineModel.trim() : '';
  if (!/^[a-z0-9][a-z0-9._:-]{0,99}$/i.test(candidateModel) ||
      !/^[a-z0-9][a-z0-9._:-]{0,99}$/i.test(baselineModel)) {
    throw new Error('Candidate and baseline model identifiers must be valid short identifiers.');
  }
  if (candidateModel === baselineModel) throw new Error('Candidate and baseline models must differ.');
  if (!Array.isArray(input.candidateSamples) || !Array.isArray(input.baselineSamples) ||
      input.candidateSamples.length > MAX_SAMPLES_PER_MODEL ||
      input.baselineSamples.length > MAX_SAMPLES_PER_MODEL) {
    throw new Error(`Each model must provide an array of no more than ${MAX_SAMPLES_PER_MODEL} samples.`);
  }
  const limits = input.limits ?? {};
  if (limits.maxMeanCostUsd !== undefined &&
      (!Number.isFinite(limits.maxMeanCostUsd) || limits.maxMeanCostUsd < 0)) {
    throw new Error('maxMeanCostUsd must be a finite non-negative number.');
  }
  if (limits.maxP95LatencyMs !== undefined &&
      (!Number.isFinite(limits.maxP95LatencyMs) || limits.maxP95LatencyMs < 0)) {
    throw new Error('maxP95LatencyMs must be a finite non-negative number.');
  }

  const decision = evaluateModelPromotion(input.candidateSamples, input.baselineSamples, limits);
  const record: ModelEvaluationRecord = {
    id: `eval_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    candidateModel,
    baselineModel,
    evaluatedAt: new Date().toISOString(),
    decision,
  };
  if (history.length >= MAX_HISTORY) {
    history.shift();
    dropped += 1;
  }
  history.push(record);
  return record;
}

export function getModelEvaluationHistory(limit = 25): {
  capacity: number;
  retained: number;
  dropped: number;
  records: ModelEvaluationRecord[];
} {
  const bounded = Number.isFinite(limit) ? Math.max(0, Math.min(MAX_HISTORY, Math.floor(limit))) : 25;
  return {
    capacity: MAX_HISTORY,
    retained: history.length,
    dropped,
    records: history.slice(-bounded).map((record) => ({ ...record })),
  };
}

export function resetModelEvaluationHistoryForTests(): void {
  history.length = 0;
  dropped = 0;
}
