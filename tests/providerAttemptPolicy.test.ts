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

import { MAX_PROVIDER_ATTEMPTS, resolveProviderAttemptLimit } from '../server/providerAttemptPolicy';

test('budgeted workflows allow one provider attempt until failed-attempt usage is measurable', () => {
  assert.equal(resolveProviderAttemptLimit(DEFAULT_MAX_PROVIDER_ATTEMPTS, true), 1);
  assert.equal(resolveProviderAttemptLimit(MAX_PROVIDER_ATTEMPTS, true), 1);
});

test('non-budgeted workflows retain their configured bounded failover limit', () => {
  assert.equal(resolveProviderAttemptLimit(DEFAULT_MAX_PROVIDER_ATTEMPTS, false), DEFAULT_MAX_PROVIDER_ATTEMPTS);
  assert.equal(resolveProviderAttemptLimit(7, false), 7);
});

test('workflow provider-attempt limits reject invalid values', () => {
  for (const limit of [0, -1, 1.5, Number.NaN, MAX_PROVIDER_ATTEMPTS + 1]) {
    assert.throws(() => resolveProviderAttemptLimit(limit, true), /attempt limit/);
  }
});
