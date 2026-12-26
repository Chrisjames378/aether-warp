import test from 'node:test';
import assert from 'node:assert/strict';
import {
  persistAgentCycleCheckpoint,
  persistAgentCycleCheckpointWithRollback,
} from '../server/agentCycleCheckpoint';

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

test('failed terminal checkpoint restores the previous in-memory journal snapshot', () => {
  const running = { status: 'running', activeStage: null };
  const completed = { status: 'completed', activeStage: null };
  let current = running;
  const storageError = new Error('disk full');

  assert.throws(
    () => persistAgentCycleCheckpointWithRollback(
      running,
      completed,
      (value) => { current = value; },
      () => { throw storageError; },
    ),
    /checkpoint could not be persisted/i,
  );
  assert.equal(current, running);
});

test('successful terminal checkpoint retains the completed snapshot', () => {
  const running = { status: 'running' };
  const completed = { status: 'completed' };
  let current = running;

  persistAgentCycleCheckpointWithRollback(
    running,
    completed,
    (value) => { current = value; },
    () => {},
  );
  assert.equal(current, completed);
});
