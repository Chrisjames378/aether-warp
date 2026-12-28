import test from 'node:test';
import assert from 'node:assert/strict';
import { startAgentCycle } from '../server/agentCycleJournal';
import { CloudflareWorkerAgentCycleJournalStore } from '../server/cloudflareWorkerAgentCycleJournalStore';

const TOKEN = 'test-token-that-is-at-least-thirty-two-characters';
const URL = 'https://journal.example.workers.dev';
const t0 = '2026-12-26T00:00:00.000Z';

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  });
}

test('Worker client reads versioned snapshots and sends auth only server-side', async () => {
  let captured: RequestInit | undefined;
  const store = new CloudflareWorkerAgentCycleJournalStore({
    workerUrl: URL,
    authToken: TOKEN,
    fetcher: async (_input, init) => {
      captured = init;
      return response({ revision: 0, journal: [] });
    },
  });
  assert.deepEqual(await store.read(), { revision: 0, journal: [] });
  assert.equal(captured?.method, 'GET');
  assert.equal((captured?.headers as Record<string, string>).authorization, `Bearer ${TOKEN}`);
  assert.equal(captured?.cache, 'no-store');
  assert.equal(captured?.redirect, 'error');
});

test('Worker client writes and reports stale compare-and-swap conflicts', async () => {
  const entry = startAgentCycle([], 'worker-client-cycle-01', t0)[0];
  let call = 0;
  const store = new CloudflareWorkerAgentCycleJournalStore({
    workerUrl: URL,
    authToken: TOKEN,
    fetcher: async (input, init) => {
      const url = String(input);
      if (url.endsWith('/lease')) return response({ acquired: true, lease: { ownerId: 'client-owner-0001', fencingToken: 1, expiresAt: Date.now() + 30_000 } });
      call += 1;
      if (init?.method === 'POST') {
        const payload = JSON.parse(String(init.body));
        assert.equal(payload.expectedRevision, 0);
        assert.equal(payload.ownerId, 'client-owner-0001');
        assert.equal(payload.fencingToken, 1);
        assert.equal(payload.journal[0].cycleId, entry.cycleId);
        return call === 1
          ? response({ committed: true, snapshot: { revision: 1, journal: [entry] } })
          : response({ committed: false, snapshot: { revision: 2, journal: [entry] } }, 409);
      }
      return response({ revision: 0, journal: [] });
    },
  });
  await store.acquireLease('client-owner-0001');
  const committed = await store.compareAndSwap(0, [entry]);
  assert.equal(committed.committed, true);
  const conflict = await store.compareAndSwap(0, [entry]);
  assert.equal(conflict.committed, false);
  assert.equal(conflict.snapshot.revision, 2);
});

test('Worker client rejects unsafe URLs and weak credentials before networking', () => {
  for (const workerUrl of ['http://journal.example', 'https://user:pass@journal.example', 'https://journal.example/path', 'https://journal.example/?x=1']) {
    assert.throws(() => new CloudflareWorkerAgentCycleJournalStore({ workerUrl, authToken: TOKEN, fetcher: fetch }));
  }
  assert.throws(() => new CloudflareWorkerAgentCycleJournalStore({ workerUrl: URL, authToken: 'short', fetcher: fetch }));
});

test('Worker client fails closed on HTTP errors, malformed snapshots and invalid write receipts', async () => {
  const unavailable = new CloudflareWorkerAgentCycleJournalStore({
    workerUrl: URL, authToken: TOKEN, fetcher: async () => response({ error: 'unavailable' }, 503),
  });
  await assert.rejects(() => unavailable.read(), /HTTP 503/);
  const malformed = new CloudflareWorkerAgentCycleJournalStore({
    workerUrl: URL, authToken: TOKEN, fetcher: async () => response({ revision: 0, journal: [{ cycleId: 'bad' }] }),
  });
  await assert.rejects(() => malformed.read(), /invalid snapshot/);
  const inconsistent = new CloudflareWorkerAgentCycleJournalStore({
    workerUrl: URL, authToken: TOKEN,
    fetcher: async () => response({ committed: true, snapshot: { revision: 0, journal: [] } }),
  });
  const entry = startAgentCycle([], 'worker-client-cycle-02', t0)[0];
  const leasedInconsistent = new CloudflareWorkerAgentCycleJournalStore({
    workerUrl: URL, authToken: TOKEN,
    fetcher: async (input) => String(input).endsWith('/lease')
      ? response({ acquired: true, lease: { ownerId: 'client-inconsistent-01', fencingToken: 1, expiresAt: Date.now() + 30_000 } })
      : response({ committed: true, snapshot: { revision: 0, journal: [] } }),
  });
  await leasedInconsistent.acquireLease('client-inconsistent-01');
  await assert.rejects(() => leasedInconsistent.compareAndSwap(0, [entry]), /inconsistent/);
});

test('Worker client bounds timeouts and rejects oversized responses', async () => {
  assert.throws(() => new CloudflareWorkerAgentCycleJournalStore({
    workerUrl: URL, authToken: TOKEN, timeoutMs: 10, fetcher: fetch,
  }), /timeout/);
  const oversized = new CloudflareWorkerAgentCycleJournalStore({
    workerUrl: URL, authToken: TOKEN,
    fetcher: async () => new Response(' '.repeat(65 * 1024), {
      headers: { 'content-type': 'application/json' },
    }),
  });
  await assert.rejects(() => oversized.read(), /size limit/);
});


test('Worker client refuses writes until it owns a fenced lease', async () => {
  const store = new CloudflareWorkerAgentCycleJournalStore({
    workerUrl: URL, authToken: TOKEN, fetcher: async () => response({ error: 'unexpected' }, 400),
  });
  const entry = startAgentCycle([], 'worker-client-no-lease', t0)[0];
  await assert.rejects(() => store.compareAndSwap(0, [entry]), /require an active fenced lease/);
});


test('Worker client exposes explicit recovery only with an active lease and validates the receipt', async () => {
  let calls = 0;
  const store = new CloudflareWorkerAgentCycleJournalStore({
    workerUrl: URL, authToken: TOKEN,
    fetcher: async (input) => {
      const url = String(input);
      if (url.endsWith('/lease')) return response({ acquired: true, lease: { ownerId: 'client-recovery-001', fencingToken: 2, expiresAt: Date.now() + 30_000 } });
      if (url.endsWith('/recover')) {
        calls += 1;
        return response({ recoveredCycleIds: ['recover-cycle-01'], snapshot: { revision: 1, journal: [] } });
      }
      return response({ revision: 0, journal: [] });
    },
  });
  await assert.rejects(() => store.recoverAbandonedCycles(), /active journal lease/);
  await store.acquireLease('client-recovery-001');
  const receipt = await store.recoverAbandonedCycles('2026-12-26T00:01:00.000Z');
  assert.deepEqual(receipt.recoveredCycleIds, ['recover-cycle-01']);
  assert.equal(receipt.snapshot.revision, 1);
  assert.equal(calls, 1);
});
