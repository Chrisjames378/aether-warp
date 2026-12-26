import { randomUUID } from 'node:crypto';
import type { HybridCallResult } from './hybridRouter';

const MAX_EVENTS = 500;

export interface ModelCallTelemetryEvent {
  id: string;
  requestId?: string;
  occurredAt: string;
  modelId: string;
  provider: string;
  status: 'success' | 'error';
  latencyMs: number;
  tokens: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  usageSource: 'provider-reported' | 'estimated' | 'unavailable';
  estimatedCostUsd: number | null;
  costBasis: HybridCallResult['costBasis'] | null;
  errorClass?: string;
}

const events: ModelCallTelemetryEvent[] = [];
let droppedEvents = 0;

function safeErrorClass(error: unknown): string {
  if (error && typeof error === 'object' && 'name' in error &&
      typeof (error as { name?: unknown }).name === 'string') {
    const name = (error as { name: string }).name;
    return /^[A-Za-z][A-Za-z0-9_$]{0,79}$/.test(name) ? name : 'UnknownError';
  }
  return 'UnknownError';
}

function finiteNonNegative(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

function safeTokenCount(value: unknown): value is number {
  return finiteNonNegative(value) && Number.isSafeInteger(value);
}

function safeRequestId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$/.test(value);
}

export function recordModelCallSuccess(result: HybridCallResult, requestId?: string): void {
  const hasProviderUsage = safeTokenCount(result.inputTokens) && safeTokenCount(result.outputTokens);
  const hasEstimatedTokens = safeTokenCount(result.tokens);
  append({
    id: randomUUID(),
    ...(safeRequestId(requestId) ? { requestId } : {}),
    occurredAt: new Date().toISOString(),
    modelId: result.modelId,
    provider: result.provider,
    status: 'success',
    latencyMs: finiteNonNegative(result.latencyMs) ? result.latencyMs : 0,
    tokens: hasProviderUsage ? result.inputTokens! + result.outputTokens! : hasEstimatedTokens ? result.tokens : null,
    inputTokens: hasProviderUsage ? result.inputTokens! : null,
    outputTokens: hasProviderUsage ? result.outputTokens! : null,
    usageSource: hasProviderUsage ? 'provider-reported' : hasEstimatedTokens ? 'estimated' : 'unavailable',
    estimatedCostUsd: finiteNonNegative(result.costUsd) ? result.costUsd : null,
    costBasis: result.costBasis ?? null,
  });
}

export function recordModelCallFailure(modelId: string, provider: string, latencyMs: number, error: unknown, requestId?: string): void {
  append({
    id: randomUUID(),
    ...(safeRequestId(requestId) ? { requestId } : {}),
    occurredAt: new Date().toISOString(),
    modelId,
    provider,
    status: 'error',
    latencyMs: finiteNonNegative(latencyMs) ? latencyMs : 0,
    tokens: null,
    inputTokens: null,
    outputTokens: null,
    usageSource: 'unavailable',
    estimatedCostUsd: null,
    costBasis: null,
    errorClass: safeErrorClass(error),
  });
}

function append(event: ModelCallTelemetryEvent): void {
  if (events.length >= MAX_EVENTS) {
    events.shift();
    droppedEvents += 1;
  }
  events.push(event);
}

export function getModelCallTelemetry(limit = 100): {
  capacity: number;
  retained: number;
  dropped: number;
  events: ModelCallTelemetryEvent[];
} {
  const bounded = Number.isFinite(limit) ? Math.max(0, Math.min(MAX_EVENTS, Math.floor(limit))) : 100;
  return {
    capacity: MAX_EVENTS,
    retained: events.length,
    dropped: droppedEvents,
    events: events.slice(bounded === 0 ? events.length : -bounded).map((event) => ({ ...event })),
  };
}

export function resetModelCallTelemetryForTests(): void {
  events.length = 0;
  droppedEvents = 0;
}
