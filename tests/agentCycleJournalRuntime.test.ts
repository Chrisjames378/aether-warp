import test from 'node:test';
import assert from 'node:assert/strict';
import { startAgentCycle, startAgentCycleStage } from '../server/agentCycleJournal';
import { AgentCycleJournalCoordinator } from '../server/agentCycleJournalCoordinator';
import { AgentCycleJournalRuntime } from '../server/agentCycleJournalRuntime';
import { InMemoryAgentCycleJournalStore } from '../server/agentCycleJournalStore';

const t0 = '2026-12-26T00:00:00.000Z';

test('local runtime persists before advancing its confirmed snapshot', async () => {
  let persisted = [] as ReturnType<typeof startAgentCycle>;
  const runtime = new AgentCycleJournalRuntime({
    backend: 'local',
    initialJournal: [],
    persistLocal: (next) => { persisted = next; },
  });
  await runtime.initialize();
  const next = await runtime.update((journal) => startAgentCycle(journal, 'runtime-local-01', t0));
  assert.deepEqual(persisted, next);
  assert.deepEqual(runtime.snapshot(), next);
});

test('local runtime retains prior snapshot when persistence fails', async () => {
  let shouldFail = false;
  const runtime = new AgentCycleJournalRuntime({
    backend: 'local',
    initialJournal: [],
    persistLocal: () => { if (shouldFail) throw new Error('disk unavailable'); },
  });
  await runtime.initialize();
  const initial = runtime.snapshot();
  shouldFail = true;
  await assert.rejects(
    () => runtime.update((journal) => startAgentCycle(journal, 'runtime-local-fail', t0)),
    /disk unavailable/,
  );
  assert.deepEqual(runtime.snapshot(), initial);
});

test('Cloudflare runtime uses remote history and persists every update by CAS', async () => {
  const store = new InMemoryAgentCycleJournalStore();
  const coordinator = new AgentCycleJournalCoordinator(store);
  const runtime = new AgentCycleJournalRuntime({
    backend: 'cloudflare',
    initialJournal: [],
    coordinator,
  });
  await runtime.initialize();
  const next = await runtime.update((journal) => startAgentCycle(journal, 'runtime-remote-01', t0));
  assert.equal((await store.read()).revision, 1);
  assert.deepEqual((await store.read()).journal, next);
});

test('Cloudflare runtime recovers running remote cycles as interrupted before becoming ready', async () => {
  const running = startAgentCycleStage(
    startAgentCycle([], 'runtime-recovery-01', t0),
    'runtime-recovery-01',
    'Mission Planner',
  );
  const store = new InMemoryAgentCycleJournalStore(running);
  const runtime = new AgentCycleJournalRuntime({
    backend: 'cloudflare',
    initialJournal: [],
    coordinator: new AgentCycleJournalCoordinator(store),
  });
  const recovered = await runtime.initialize();
  assert.equal(recovered[0].status, 'interrupted');
  assert.equal(recovered[0].activeStage, null);
  assert.equal((await store.read()).revision, 1);
});

test('Cloudflare runtime refuses startup when the remote journal cannot be read', async () => {
  const coordinator = new AgentCycleJournalCoordinator({
    read: async () => { throw new Error('remote unavailable'); },
    compareAndSwap: async () => { throw new Error('remote unavailable'); },
  });
  const runtime = new AgentCycleJournalRuntime({
    backend: 'cloudflare',
    initialJournal: [],
    coordinator,
  });
  await assert.rejects(() => runtime.initialize(), /remote unavailable/);
});

test('Cloudflare runtime refuses updates before initialization', async () => {
  const runtime = new AgentCycleJournalRuntime({
    backend: 'cloudflare',
    initialJournal: [],
    coordinator: new AgentCycleJournalCoordinator(new InMemoryAgentCycleJournalStore()),
  });
  await assert.rejects(
    () => runtime.update((journal) => journal),
    /must initialize/,
  );
});

test('cycle admission rejects a second running cycle from a concurrent writer', async () => {
  const running = startAgentCycle([], 'runtime-active-cycle', t0);
  assert.throws(
    () => startAgentCycle(running, 'runtime-second-cycle', t0),
    /already running/,
  );
});
