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
    return (error as { name: string }).name.slice(0, 80);
  }
  return 'UnknownError';
}

export function recordModelCallSuccess(result: HybridCallResult, requestId?: string): void {
  const hasProviderUsage =
    Number.isFinite(result.inputTokens) && Number.isFinite(result.outputTokens);
  append({
    id: randomUUID(),
    ...(requestId ? { requestId } : {}),
    occurredAt: new Date().toISOString(),
    modelId: result.modelId,
    provider: result.provider,
    status: 'success',
    latencyMs: Math.max(0, result.latencyMs),
    tokens: Number.isFinite(result.tokens) ? result.tokens : null,
    inputTokens: hasProviderUsage ? result.inputTokens! : null,
    outputTokens: hasProviderUsage ? result.outputTokens! : null,
    usageSource: hasProviderUsage ? 'provider-reported' : Number.isFinite(result.tokens) ? 'estimated' : 'unavailable',
    estimatedCostUsd: Number.isFinite(result.costUsd) ? result.costUsd : null,
    costBasis: result.costBasis ?? null,
  });
}

export function recordModelCallFailure(modelId: string, provider: string, latencyMs: number, error: unknown, requestId?: string): void {
  append({
    id: randomUUID(),
    ...(requestId ? { requestId } : {}),
    occurredAt: new Date().toISOString(),
    modelId,
    provider,
    status: 'error',
    latencyMs: Math.max(0, Number.isFinite(latencyMs) ? latencyMs : 0),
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
