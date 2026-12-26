import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { AgentCycleJournalObject } from '../cloudflare/agent-journal-worker/src/index';
import { startAgentCycle } from '../server/agentCycleJournal';
import { CloudflareWorkerAgentCycleJournalStore } from '../server/cloudflareWorkerAgentCycleJournalStore';

class Storage {
  private values = new Map<string, unknown>();
  private tail: Promise<void> = Promise.resolve();

  async transaction<T>(run: (tx: {
    get<V = unknown>(key: string): Promise<V | undefined>;
    put(key: string, value: unknown): Promise<void>;
  }) => Promise<T>): Promise<T> {
    const result = this.tail.then(() => run({
      get: async <V = unknown>(key: string) => this.values.get(key) as V | undefined,
      put: async (key: string, value: unknown) => { this.values.set(key, value); },
    }));
    this.tail = result.then(() => undefined, () => undefined);
    return result;
  }
}

const TOKEN = 'integration-test-token-with-at-least-32-characters';
const ORIGIN = 'https://journal.example.workers.dev';

function createBridge() {
  const durableObject = new AgentCycleJournalObject({ storage: new Storage() });
  const env = {
    JOURNAL_AUTH_TOKEN: TOKEN,
    AGENT_CYCLE_JOURNAL: {
      idFromName: (name: string) => ({ name }),
      get: () => ({ fetch: (request: Request) => durableObject.fetch(request) }),
    },
  };
  const fetcher: typeof fetch = (input, init) => worker.fetch(new Request(input, init), env);
  return new CloudflareWorkerAgentCycleJournalStore({
    workerUrl: ORIGIN,
    authToken: TOKEN,
    fetcher,
  });
}

test('Worker and Vercel-side client interoperate across read, write and stale conflict', async () => {
  const client = createBridge();
  const initial = await client.read();
  assert.deepEqual(initial, { revision: 0, journal: [] });
  await client.acquireLease('end-to-end-owner-001');

  const cycle = startAgentCycle(initial.journal, 'end-to-end-cycle-001', '2026-12-26T00:00:00.000Z');
  const committed = await client.compareAndSwap(initial.revision, cycle);
  assert.equal(committed.committed, true);
  assert.equal(committed.snapshot.revision, 1);
  assert.equal(committed.snapshot.journal[0].cycleId, 'end-to-end-cycle-001');

  const stale = await client.compareAndSwap(initial.revision, []);
  assert.equal(stale.committed, false);
  assert.equal(stale.snapshot.revision, 1);

  const reread = await client.read();
  assert.deepEqual(reread, committed.snapshot);
});
