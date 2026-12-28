import test from 'node:test';
import assert from 'node:assert/strict';
import { finishAgentCycle, startAgentCycle } from '../server/agentCycleJournal';
import { AgentCycleJournalCoordinator } from '../server/agentCycleJournalCoordinator';
import { InMemoryAgentCycleJournalStore } from '../server/agentCycleJournalStore';

const t0 = '2026-12-26T00:00:00.000Z';

test('coordinator bootstraps an empty remote journal from local history once', async () => {
  const store = new InMemoryAgentCycleJournalStore();
  const local = startAgentCycle([], 'coordinator-bootstrap-01', t0);
  const coordinator = new AgentCycleJournalCoordinator(store);
  const initialized = await coordinator.initialize(local);
  assert.equal(initialized.revision, 1);
  assert.deepEqual(initialized.journal, local);
  assert.deepEqual(await coordinator.initialize(local), initialized);
});

test('coordinator uses remote history when local history is empty', async () => {
  const remote = startAgentCycle([], 'coordinator-remote-01', t0);
  const store = new InMemoryAgentCycleJournalStore(remote);
  const result = await new AgentCycleJournalCoordinator(store).initialize([]);
  assert.deepEqual(result.journal, remote);
  assert.equal(result.revision, 0);
});

test('coordinator refuses to overwrite divergent non-empty histories', async () => {
  const remote = startAgentCycle([], 'coordinator-remote-02', t0);
  const local = startAgentCycle([], 'coordinator-local-02', t0);
  const coordinator = new AgentCycleJournalCoordinator(new InMemoryAgentCycleJournalStore(remote));
  await assert.rejects(() => coordinator.initialize(local), /diverge/);
});

test('coordinator applies updates through compare-and-swap and returns committed revision', async () => {
  const coordinator = new AgentCycleJournalCoordinator(new InMemoryAgentCycleJournalStore());
  const initial = await coordinator.initialize([]);
  const updated = await coordinator.update((journal) => startAgentCycle(journal, 'coordinator-update-01', t0));
  assert.equal(updated.revision, initial.revision + 1);
  assert.equal(updated.journal[0].cycleId, 'coordinator-update-01');
});

test('coordinator never hides configured store failures behind local fallback', async () => {
  const store = {
    read: async () => { throw new Error('remote unavailable'); },
    compareAndSwap: async () => { throw new Error('remote unavailable'); },
  };
  const coordinator = new AgentCycleJournalCoordinator(store);
  await assert.rejects(() => coordinator.initialize([]), /remote unavailable/);
  await assert.rejects(() => coordinator.update((journal) => journal), /remote unavailable/);
});

test('coordinator validates transformed journal output', async () => {
  const coordinator = new AgentCycleJournalCoordinator(new InMemoryAgentCycleJournalStore());
  await coordinator.initialize([]);
  await assert.rejects(() => coordinator.update(() => [{ cycleId: 'bad' } as never]), /validation/);
});

test('concurrent coordinator updates preserve both cycle records through CAS retry', async () => {
  const store = new InMemoryAgentCycleJournalStore();
  const coordinatorA = new AgentCycleJournalCoordinator(store, 5);
  const coordinatorB = new AgentCycleJournalCoordinator(store, 5);
  await coordinatorA.initialize([]);
  const [left, right] = await Promise.all([
    coordinatorA.update((journal) => finishAgentCycle(startAgentCycle(journal, 'coordinator-concurrent-left', t0), 'coordinator-concurrent-left', 'completed', t0)),
    coordinatorB.update((journal) => finishAgentCycle(startAgentCycle(journal, 'coordinator-concurrent-right', t0), 'coordinator-concurrent-right', 'completed', t0)),
  ]);
  const latest = await store.read();
  assert.equal(latest.journal.length, 2);
  assert.deepEqual(new Set(latest.journal.map((entry) => entry.cycleId)), new Set([
    'coordinator-concurrent-left',
    'coordinator-concurrent-right',
  ]));
  assert.ok(left.revision >= 1);
  assert.ok(right.revision >= 1);
  assert.equal(latest.revision, 2);
});

test('coordinator stops after bounded repeated CAS conflicts', async () => {
  const seed = new InMemoryAgentCycleJournalStore();
  const coordinator = new AgentCycleJournalCoordinator({
    read: () => seed.read(),
    compareAndSwap: async (_revision, _journal) => ({
      committed: false,
      snapshot: { revision: 1, journal: [] },
    }),
  }, 2);
  await assert.rejects(
    () => coordinator.update((journal) => startAgentCycle(journal, 'coordinator-conflict-limit', t0)),
    /conflicted repeatedly/,
  );
});
