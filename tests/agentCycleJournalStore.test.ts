import test from 'node:test';
import assert from 'node:assert/strict';
import { startAgentCycle } from '../server/agentCycleJournal';
import { InMemoryAgentCycleJournalStore } from '../server/agentCycleJournalStore';

const t0 = '2026-12-26T00:00:00.000Z';

test('journal store commits with monotonically increasing revisions', async () => {
  const store = new InMemoryAgentCycleJournalStore();
  const first = await store.read();
  assert.equal(first.revision, 0);
  const journal = startAgentCycle(first.journal, 'store-cycle-001', t0);
  const written = await store.compareAndSwap(first.revision, journal);
  assert.equal(written.committed, true);
  assert.equal(written.snapshot.revision, 1);
  assert.equal(written.snapshot.journal[0].cycleId, 'store-cycle-001');
});

test('journal store rejects stale concurrent writers without overwriting newer state', async () => {
  const store = new InMemoryAgentCycleJournalStore();
  const stale = await store.read();
  const firstJournal = startAgentCycle(stale.journal, 'store-cycle-002', t0);
  const secondJournal = startAgentCycle(stale.journal, 'store-cycle-003', t0);
  const firstWrite = await store.compareAndSwap(stale.revision, firstJournal);
  assert.equal(firstWrite.committed, true);
  const staleWrite = await store.compareAndSwap(stale.revision, secondJournal);
  assert.equal(staleWrite.committed, false);
  assert.deepEqual(staleWrite.snapshot.journal.map((entry) => entry.cycleId), ['store-cycle-002']);
});

test('journal store returns defensive snapshots', async () => {
  const store = new InMemoryAgentCycleJournalStore();
  const initial = await store.read();
  initial.journal.push({
    cycleId: 'store-cycle-004', status: 'running', startedAt: t0, updatedAt: t0,
    completedStages: [], activeStage: null,
  });
  assert.deepEqual((await store.read()).journal, []);
});

test('journal store rejects duplicate cycle IDs and invalid revisions', async () => {
  const store = new InMemoryAgentCycleJournalStore();
  const entry = startAgentCycle([], 'store-cycle-005', t0)[0];
  await assert.rejects(() => store.compareAndSwap(0, [entry, entry]), /duplicate cycle ID/);
  await assert.rejects(() => store.compareAndSwap(-1, []), /non-negative safe integer/);
  await assert.rejects(() => store.compareAndSwap(0, [{ cycleId: 'bad', status: 'running' } as never]), /invalid or duplicate cycle ID/);
});
