import test from 'node:test';
import assert from 'node:assert/strict';
import { startAgentCycle } from '../server/agentCycleJournal';
import {
  CloudflareDurableObjectAgentCycleJournalStore,
  DurableObjectJournalStorage,
  DurableObjectJournalTransaction,
} from '../server/cloudflareDurableObjectAgentCycleJournalStore';

class FakeDurableObjectStorage implements DurableObjectJournalStorage {
  private values = new Map<string, unknown>();
  private tail: Promise<void> = Promise.resolve();

  async get<T = unknown>(key: string): Promise<T | undefined> {
    return this.values.get(key) as T | undefined;
  }

  async transaction<T>(closure: (transaction: DurableObjectJournalTransaction) => Promise<T>): Promise<T> {
    const run = this.tail.then(() => closure({
      get: async <V = unknown>(key: string) => this.values.get(key) as V | undefined,
      put: async (key: string, value: unknown) => { this.values.set(key, value); },
    }));
    this.tail = run.then(() => undefined, () => undefined);
    return run;
  }

  corrupt(key: string, value: unknown): void {
    this.values.set(key, value);
  }
}

const t0 = '2026-12-26T00:00:00.000Z';

test('Durable Object adapter persists journal across adapter instances', async () => {
  const storage = new FakeDurableObjectStorage();
  const first = new CloudflareDurableObjectAgentCycleJournalStore(storage);
  const initial = await first.read();
  const journal = startAgentCycle(initial.journal, 'durable-cycle-001', t0);
  const write = await first.compareAndSwap(initial.revision, journal);
  assert.equal(write.committed, true);
  const restarted = new CloudflareDurableObjectAgentCycleJournalStore(storage);
  const recovered = await restarted.read();
  assert.equal(recovered.revision, 1);
  assert.equal(recovered.journal[0].cycleId, 'durable-cycle-001');
});

test('Durable Object adapter serializes competing compare-and-swap writers', async () => {
  const storage = new FakeDurableObjectStorage();
  const a = new CloudflareDurableObjectAgentCycleJournalStore(storage);
  const b = new CloudflareDurableObjectAgentCycleJournalStore(storage);
  const [snapshotA, snapshotB] = await Promise.all([a.read(), b.read()]);
  const [writeA, writeB] = await Promise.all([
    a.compareAndSwap(snapshotA.revision, startAgentCycle(snapshotA.journal, 'durable-cycle-002', t0)),
    b.compareAndSwap(snapshotB.revision, startAgentCycle(snapshotB.journal, 'durable-cycle-003', t0)),
  ]);
  assert.equal([writeA, writeB].filter((result) => result.committed).length, 1);
  assert.equal((await a.read()).revision, 1);
  assert.equal((await a.read()).journal.length, 1);
});

test('Durable Object adapter fails closed on corrupted persisted records', async () => {
  const storage = new FakeDurableObjectStorage();
  storage.corrupt('aether-warp:agent-cycle-journal:revision:v1', 4);
  storage.corrupt('aether-warp:agent-cycle-journal:records:v1', [{ cycleId: 'broken' }]);
  const store = new CloudflareDurableObjectAgentCycleJournalStore(storage);
  await assert.rejects(() => store.read(), /malformed/);
  await assert.rejects(() => store.compareAndSwap(4, []), /malformed/);
});

test('Durable Object adapter rejects malformed revisions and duplicate IDs', async () => {
  const storage = new FakeDurableObjectStorage();
  const store = new CloudflareDurableObjectAgentCycleJournalStore(storage);
  await assert.rejects(() => store.compareAndSwap(-1, []), /non-negative safe integer/);
  const duplicate = startAgentCycle([], 'durable-cycle-004', t0)[0];
  await assert.rejects(() => store.compareAndSwap(0, [duplicate, duplicate]), /duplicate cycle IDs/);
});
