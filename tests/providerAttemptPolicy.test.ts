import test from 'node:test';
import assert from 'node:assert/strict';
import { canAttemptProvider, DEFAULT_MAX_PROVIDER_ATTEMPTS } from '../server/providerAttemptPolicy';

test('provider failover has a conservative default attempt ceiling', () => {
  assert.equal(DEFAULT_MAX_PROVIDER_ATTEMPTS, 4);
  assert.equal(canAttemptProvider(0), true);
  assert.equal(canAttemptProvider(3), true);
  assert.equal(canAttemptProvider(4), false);
});

test('provider failover accepts explicit bounded limits', () => {
  assert.equal(canAttemptProvider(5, 6), true);
  assert.equal(canAttemptProvider(6, 6), false);
  assert.throws(() => canAttemptProvider(-1), /non-negative safe integer/);
  assert.throws(() => canAttemptProvider(0, 0), /integer from 1 to 12/);
  assert.throws(() => canAttemptProvider(0, 13), /integer from 1 to 12/);
  assert.throws(() => canAttemptProvider(Number.MAX_SAFE_INTEGER + 1), /non-negative safe integer/);
});
