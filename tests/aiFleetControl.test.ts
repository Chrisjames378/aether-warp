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
