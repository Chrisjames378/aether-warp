import assert from 'node:assert/strict';
import testCase from 'node:test';
import { BoundedRateLimiter } from '../server/boundedRateLimiter';

testCase('enforces a sliding window and reports retry time', () => {
  const limiter = new BoundedRateLimiter({ limit: 2, windowMs: 1_000, sweepEvery: 99 });
  assert.deepEqual(limiter.consume('operator-a', 100), { allowed: true, remaining: 1, retryAfterMs: 0 });
  assert.deepEqual(limiter.consume('operator-a', 200), { allowed: true, remaining: 0, retryAfterMs: 0 });
  assert.deepEqual(limiter.consume('operator-a', 300), { allowed: false, remaining: 0, retryAfterMs: 800 });
  assert.deepEqual(limiter.consume('operator-a', 1_100), { allowed: true, remaining: 0, retryAfterMs: 0 });
});

testCase('bounds memory when unique client keys churn', () => {
  const limiter = new BoundedRateLimiter({ limit: 3, windowMs: 60_000, maxKeys: 2, sweepEvery: 99 });
  limiter.consume('a', 1);
  limiter.consume('b', 2);
  limiter.consume('c', 3);
  assert.equal(limiter.size, 2);
  assert.equal(limiter.consume('c', 4).allowed, true);
});

testCase('sweeps expired inactive buckets', () => {
  const limiter = new BoundedRateLimiter({ limit: 1, windowMs: 100, maxKeys: 10, sweepEvery: 2 });
  limiter.consume('old', 1);
  limiter.consume('trigger-sweep', 2);
  limiter.consume('another', 102);
  // The fourth operation triggers the periodic sweep before creating a fresh bucket.
  assert.equal(limiter.consume('old', 103).allowed, true);
  assert.equal(limiter.size, 2);
});

testCase('rejects invalid keys, timestamps and configuration', () => {
  assert.throws(() => new BoundedRateLimiter({ limit: 0, windowMs: 10 }));
  const limiter = new BoundedRateLimiter({ limit: 1, windowMs: 10 });
  assert.throws(() => limiter.consume('', 1));
  assert.throws(() => limiter.consume('x', Number.NaN));
});
