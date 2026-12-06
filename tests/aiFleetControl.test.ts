import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getAiFleetSnapshot,
  isProviderCircuitOpen,
  recordProviderAttempt,
  resetAiFleetTelemetry,
} from '../server/aiFleetControl.ts';

test('fleet telemetry tracks successful attempts and rolling latency', () => {
  resetAiFleetTelemetry();
  recordProviderAttempt({
    provider: 'OpenAI', modelId: 'openai-gpt-4o-mini', success: true,
    latencyMs: 120, at: '2026-12-06T00:00:00.000Z',
  });
  recordProviderAttempt({
    provider: 'OpenAI', modelId: 'openai-gpt-4o-mini', success: true,
    latencyMs: 220, at: '2026-12-06T00:00:01.000Z',
  });
  const snapshot = getAiFleetSnapshot();
  assert.equal(snapshot.totals.attempts, 2);
  assert.equal(snapshot.totals.successes, 2);
  assert.equal(snapshot.providers[0].averageLatencyMs, 170);
  assert.equal(snapshot.providers[0].successRate, 100);
});

test('provider circuit opens after repeated failures and resets after success', () => {
  resetAiFleetTelemetry();
  for (let i = 0; i < 4; i += 1) {
    recordProviderAttempt({
      provider: 'Groq', modelId: 'groq-llama-3.3-70b', success: false,
      latencyMs: 40, statusCode: 503, at: new Date().toISOString(),
    });
  }
  assert.equal(isProviderCircuitOpen('Groq'), true);
  recordProviderAttempt({
    provider: 'Groq', modelId: 'groq-llama-3.3-70b', success: true,
    latencyMs: 80, at: new Date().toISOString(),
  });
  assert.equal(isProviderCircuitOpen('Groq'), false);
});

test('snapshot bounds recent attempt history and reports open circuit totals', () => {
  resetAiFleetTelemetry();
  for (let i = 0; i < 105; i += 1) {
    recordProviderAttempt({
      provider: 'DeepSeek', modelId: 'deepseek-chat', success: i > 4,
      latencyMs: i, statusCode: 502, at: new Date().toISOString(),
    });
  }
  const snapshot = getAiFleetSnapshot();
  assert.equal(snapshot.recentAttempts.length, 20);
  assert.equal(snapshot.totals.attempts, 105);
  assert.equal(snapshot.totals.openCircuits, 0);
});

test('provider circuit expires deterministically after its cooldown', () => {
  resetAiFleetTelemetry();
  const now = 1_800_000_000_000;
  for (let i = 0; i < 4; i += 1) {
    recordProviderAttempt({
      provider: 'Anthropic', modelId: 'anthropic-claude-sonnet', success: false,
      latencyMs: 30, statusCode: 503, at: new Date(now).toISOString(),
    }, now);
  }
  assert.equal(isProviderCircuitOpen('Anthropic', now + 59_999), true);
  assert.equal(isProviderCircuitOpen('Anthropic', now + 60_000), false);
});

test('invalid latency values cannot poison fleet aggregate metrics', () => {
  resetAiFleetTelemetry();
  recordProviderAttempt({
    provider: 'Mistral', modelId: 'mistral-large', success: true,
    latencyMs: Number.NaN, at: new Date().toISOString(),
  });
  const snapshot = getAiFleetSnapshot();
  assert.equal(snapshot.providers[0].averageLatencyMs, 0);
  assert.equal(Number.isFinite(snapshot.providers[0].averageLatencyMs), true);
});


test('request-specific failures do not increment the provider circuit failure streak', () => {
  resetAiFleetTelemetry();
  for (let i = 0; i < 8; i += 1) {
    recordProviderAttempt({
      provider: 'OpenAI', modelId: 'openai-gpt-4o-mini', success: false,
      latencyMs: 15, statusCode: 400, countsTowardCircuit: false,
      at: new Date().toISOString(),
    });
  }
  const snapshot = getAiFleetSnapshot();
  assert.equal(snapshot.totals.failures, 8);
  assert.equal(snapshot.providers[0].consecutiveFailures, 0);
  assert.equal(isProviderCircuitOpen('OpenAI'), false);
});

test('non-counting failures do not erase a transient provider failure streak', () => {
  resetAiFleetTelemetry();
  const now = 1_800_000_000_000;
  recordProviderAttempt({
    provider: 'Groq', modelId: 'groq-llama-3.3-70b', success: false,
    latencyMs: 30, statusCode: 503, countsTowardCircuit: true,
    at: new Date(now).toISOString(),
  }, now);
  for (let i = 0; i < 5; i += 1) {
    recordProviderAttempt({
      provider: 'Groq', modelId: 'groq-llama-3.3-70b', success: false,
      latencyMs: 20, statusCode: 400, countsTowardCircuit: false,
      at: new Date(now + i + 1).toISOString(),
    }, now + i + 1);
  }
  assert.equal(isProviderCircuitOpen('Groq', now + 10), false);
  for (let i = 0; i < 3; i += 1) {
    recordProviderAttempt({
      provider: 'Groq', modelId: 'groq-llama-3.3-70b', success: false,
      latencyMs: 30, statusCode: 503, countsTowardCircuit: true,
      at: new Date(now + 20 + i).toISOString(),
    }, now + 20 + i);
  }
  assert.equal(isProviderCircuitOpen('Groq', now + 30), true);
});
