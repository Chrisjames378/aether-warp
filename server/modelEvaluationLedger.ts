import { randomUUID } from 'node:crypto';
import {
  evaluateModelPromotion,
  type ModelEvaluationSample,
  type ModelPromotionDecision,
} from './modelQualityPolicy';

const MAX_SAMPLES_PER_MODEL = 100;
const MAX_HISTORY = 100;
const INPUT_KEYS = ['baselineModel', 'baselineSamples', 'candidateModel', 'candidateSamples', 'limits'];
const SAMPLE_KEYS = ['costUsd', 'groundedness', 'latencyMs', 'safetyPass', 'schemaValidity', 'taskSuccess'];
const LIMIT_KEYS = ['maxMeanCostUsd', 'maxP95LatencyMs'];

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

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function hasOnlyKeys(value: Record<string, unknown>, allowed: readonly string[]): boolean {
  return Object.keys(value).every((key) => allowed.includes(key));
}

function validateSamples(value: unknown, label: string): asserts value is ModelEvaluationSample[] {
  if (!Array.isArray(value) || value.length > MAX_SAMPLES_PER_MODEL) {
    throw new Error(`${label} must be an array of no more than ${MAX_SAMPLES_PER_MODEL} samples.`);
  }
  for (const [index, sample] of value.entries()) {
    if (!isPlainRecord(sample) || !hasOnlyKeys(sample, SAMPLE_KEYS) ||
        SAMPLE_KEYS.some((key) => !Object.hasOwn(sample, key))) {
      throw new Error(`${label} sample ${index} has an invalid shape or unsupported fields.`);
    }
  }
}

function validateLimits(value: unknown): ModelEvaluationInput['limits'] {
  if (value === undefined) return {};
  if (!isPlainRecord(value) || !hasOnlyKeys(value, LIMIT_KEYS)) {
    throw new Error('limits must be an object containing only supported operational limits.');
  }
  for (const [key, limit] of Object.entries(value)) {
    if (limit !== undefined && (typeof limit !== 'number' || !Number.isFinite(limit) || limit < 0)) {
      throw new Error(`${key} must be a finite non-negative number.`);
    }
  }
  return value as ModelEvaluationInput['limits'];
}

export function evaluateAndRecordModels(input: ModelEvaluationInput): ModelEvaluationRecord {
  if (!isPlainRecord(input) || !hasOnlyKeys(input, INPUT_KEYS)) {
    throw new Error('Evaluation payload contains unsupported fields or is not a plain object.');
  }
  if (!Object.hasOwn(input, 'candidateModel') || !Object.hasOwn(input, 'baselineModel') ||
      !Object.hasOwn(input, 'candidateSamples') || !Object.hasOwn(input, 'baselineSamples')) {
    throw new Error('Evaluation payload is missing a required field.');
  }

  const candidateModel = typeof input.candidateModel === 'string' ? input.candidateModel.trim() : '';
  const baselineModel = typeof input.baselineModel === 'string' ? input.baselineModel.trim() : '';
  if (!/^[a-z0-9][a-z0-9._:-]{0,99}$/i.test(candidateModel) ||
      !/^[a-z0-9][a-z0-9._:-]{0,99}$/i.test(baselineModel)) {
    throw new Error('Candidate and baseline model identifiers must be valid short identifiers.');
  }
  if (candidateModel === baselineModel) throw new Error('Candidate and baseline models must differ.');

  validateSamples(input.candidateSamples, 'candidateSamples');
  validateSamples(input.baselineSamples, 'baselineSamples');
  const limits = validateLimits(input.limits);

  const decision = evaluateModelPromotion(input.candidateSamples, input.baselineSamples, limits);
  const record: ModelEvaluationRecord = {
    id: `eval_${randomUUID()}`,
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
    records: (bounded === 0 ? [] : history.slice(-bounded)).map((record) => ({
      ...record,
      decision: JSON.parse(JSON.stringify(record.decision)) as ModelPromotionDecision,
    })),
  };
}

export function resetModelEvaluationHistoryForTests(): void {
  history.length = 0;
  dropped = 0;
}
