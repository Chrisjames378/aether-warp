import test from 'node:test';
import assert from 'node:assert/strict';
import { allowWebhookRequest, resetWebhookRateLimits } from '../server/webhookRateLimit.ts';

test('webhook rate limiter allows the configured burst then rejects excess requests', () => {
  resetWebhookRateLimits();
  for (let i = 0; i < 30; i += 1) assert.equal(allowWebhookRequest('client-a', 1_000), true);
  assert.equal(allowWebhookRequest('client-a', 1_000), false);
});

test('webhook rate limiter isolates keys and resets after the window', () => {
  resetWebhookRateLimits();
  for (let i = 0; i < 30; i += 1) allowWebhookRequest('client-a', 1_000);
  assert.equal(allowWebhookRequest('client-b', 1_000), true);
  assert.equal(allowWebhookRequest('client-a', 61_000), true);
});

test('webhook rate limiter rejects empty keys', () => {
  resetWebhookRateLimits();
  assert.equal(allowWebhookRequest('  ', 1_000), false);
});
