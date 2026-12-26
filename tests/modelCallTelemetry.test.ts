import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getModelCallTelemetry,
  recordModelCallFailure,
  recordModelCallSuccess,
  resetModelCallTelemetryForTests,
} from '../server/modelCallTelemetry';
import type { HybridCallResult } from '../server/hybridRouter';

function result(overrides: Partial<HybridCallResult> = {}): HybridCallResult {
  return {
    text: 'private output must not be retained',
    modelId: 'openai-gpt-6.2-sol',
    provider: 'OpenAI',
    tokens: 120,
    costUsd: 0.002,
    latencyMs: 250,
    ...overrides,
  };
}

test('records provider-reported token usage without retaining prompts or outputs', () => {
  resetModelCallTelemetryForTests();
  recordModelCallSuccess(result({ inputTokens: 80, outputTokens: 40 }));
  const snapshot = getModelCallTelemetry();
  assert.equal(snapshot.retained, 1);
  assert.equal(snapshot.events[0].usageSource, 'provider-reported');
  assert.equal(snapshot.events[0].inputTokens, 80);
  assert.equal(snapshot.events[0].outputTokens, 40);
  assert.equal(snapshot.events[0].estimatedCostUsd, 0.002);
  assert.equal(JSON.stringify(snapshot).includes('private output'), false);
  assert.equal('text' in snapshot.events[0], false);
});

test('marks inferred token counts and cost as estimates, not provider charges', () => {
  resetModelCallTelemetryForTests();
  recordModelCallSuccess(result());
  const event = getModelCallTelemetry().events[0];
  assert.equal(event.usageSource, 'estimated');
  assert.equal(event.inputTokens, null);
  assert.equal(event.outputTokens, null);
  assert.equal(event.estimatedCostUsd, 0.002);
});

test('records failures without error messages, prompts or credentials', () => {
  resetModelCallTelemetryForTests();
  recordModelCallFailure('openai-gpt-6.2-sol', 'OpenAI', 90, new Error('secret prompt and api-key-value'));
  const event = getModelCallTelemetry().events[0];
  assert.equal(event.status, 'error');
  assert.equal(event.errorClass, 'Error');
  assert.equal(event.estimatedCostUsd, null);
  assert.equal(JSON.stringify(event).includes('secret prompt'), false);
  assert.equal(JSON.stringify(event).includes('api-key-value'), false);
});

test('groups fallback attempt events by request ID without exposing request content', () => {
  resetModelCallTelemetryForTests();
  const requestId = 'c7e31a31-8c0d-4b19-a9ef-70b8a2ef1a00';
  recordModelCallFailure('openai-gpt-6.2-sol', 'OpenAI', 90, new Error('private provider detail'), requestId);
  recordModelCallSuccess(result({ inputTokens: 80, outputTokens: 40 }), requestId);
  const events = getModelCallTelemetry().events;
  assert.equal(events.length, 2);
  assert.deepEqual(events.map((event) => event.requestId), [requestId, requestId]);
  assert.deepEqual(events.map((event) => event.status), ['error', 'success']);
  assert.equal(JSON.stringify(events).includes('private provider detail'), false);
});

test('rejects malformed numeric metrics and unsafe correlation metadata', () => {
  resetModelCallTelemetryForTests();
  const malformed = result({
    tokens: -4,
    inputTokens: -2,
    outputTokens: 2.5,
    costUsd: -0.5,
    latencyMs: Number.NaN,
  });
  recordModelCallSuccess(malformed, 'request id containing private data');
  const event = getModelCallTelemetry().events[0];
  assert.equal(event.requestId, undefined);
  assert.equal(event.tokens, null);
  assert.equal(event.inputTokens, null);
  assert.equal(event.outputTokens, null);
  assert.equal(event.usageSource, 'unavailable');
  assert.equal(event.estimatedCostUsd, null);
  assert.equal(event.latencyMs, 0);
});

test('sanitizes unusual error names before telemetry retention', () => {
  resetModelCallTelemetryForTests();
  const unsafeError = Object.assign(new Error('do not retain'), { name: 'Error: private details' });
  recordModelCallFailure('model', 'provider', 1, unsafeError);
  assert.equal(getModelCallTelemetry().events[0].errorClass, 'UnknownError');
});

test('bounds retained events and reports dropped telemetry', () => {
  resetModelCallTelemetryForTests();
  for (let i = 0; i < 505; i++) recordModelCallSuccess(result({ latencyMs: i }));
  const snapshot = getModelCallTelemetry(500);
  assert.equal(snapshot.capacity, 500);
  assert.equal(snapshot.retained, 500);
  assert.equal(snapshot.dropped, 5);
  assert.equal(snapshot.events[0].latencyMs, 5);
  assert.equal(getModelCallTelemetry(0).events.length, 0);
});
