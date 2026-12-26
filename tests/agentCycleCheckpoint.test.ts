import test from 'node:test';
import assert from 'node:assert/strict';
import { persistAgentCycleCheckpoint } from '../server/agentCycleCheckpoint';

test('checkpoint guard completes only after the persistence callback succeeds', () => {
  let writes = 0;
  persistAgentCycleCheckpoint(() => { writes += 1; });
  assert.equal(writes, 1);
});

test('checkpoint guard propagates a clear fail-closed error when persistence fails', () => {
  const storageError = new Error('disk unavailable');
  assert.throws(
    () => persistAgentCycleCheckpoint(() => { throw storageError; }),
    (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.match(error.message, /cycle halted.*checkpoint.*could not be persisted/i);
      assert.equal(error.cause, storageError);
      return true;
    },
  );
});
