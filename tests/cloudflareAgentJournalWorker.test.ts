import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { AgentCycleJournalObject } from '../cloudflare/agent-journal-worker/src/index';

class FakeStorage {
  values = new Map<string, unknown>();
  tail: Promise<void> = Promise.resolve();
  async transaction<T>(fn: (tx: { get<V = unknown>(key: string): Promise<V | undefined>; put(key: string, value: unknown): Promise<void> }) => Promise<T>): Promise<T> {
    const next = this.tail.then(() => fn({
      get: async <V = unknown>(key: string) => this.values.get(key) as V | undefined,
      put: async (key: string, value: unknown) => { this.values.set(key, value); },
      delete: async (key: string) => this.values.delete(key),
    }));
    this.tail = next.then(() => undefined, () => undefined);
    return next;
  }
}
const TOKEN = 'test-only-secret-token-at-least-32-characters';
function env(storage = new FakeStorage()) {
  const object = new AgentCycleJournalObject({ storage });
  return {
    storage,
    JOURNAL_AUTH_TOKEN: TOKEN,
    AGENT_CYCLE_JOURNAL: {
      idFromName: (name: string) => ({ name }),
      get: () => ({ fetch: (request: Request) => object.fetch(request) }),
    },
  };
}
function request(method: string, token = TOKEN, body?: unknown, headers: Record<string, string> = {}) {
  return new Request('https://journal.example/v1/agent-cycle-journal', {
    method,
    headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

test('Worker rejects missing and invalid credentials before touching storage', async () => {
  const target = env();
  assert.equal((await worker.fetch(request('GET', 'wrong'), target)).status, 401);
  assert.equal((await worker.fetch(request('GET', ''), { ...target, JOURNAL_AUTH_TOKEN: '' })).status, 503);
});

test('Worker provides authenticated snapshot and compare-and-swap writes', async () => {
  const target = env();
  const read = await worker.fetch(request('GET'), target);
  assert.equal(read.status, 200);
  assert.deepEqual(await read.json(), { revision: 0, journal: [] });
  const write = await worker.fetch(request('POST', TOKEN, { expectedRevision: 0, journal: [] }), target);
  assert.equal(write.status, 200);
  const stale = await worker.fetch(request('POST', TOKEN, { expectedRevision: 0, journal: [] }), target);
  assert.equal(stale.status, 409);
});

test('Worker enforces method, route and JSON content type', async () => {
  const target = env();
  assert.equal((await worker.fetch(new Request('https://journal.example/nope'), target)).status, 404);
  assert.equal((await worker.fetch(request('DELETE'), target)).status, 405);
  assert.equal((await worker.fetch(request('POST', TOKEN, {}, { 'content-type': 'text/plain' }), target)).status, 415);
});

test('Durable Object rejects invalid persisted state instead of resetting it', async () => {
  const target = env();
  target.storage.values.set('revision:v1', 1);
  target.storage.values.set('journal:v1', [{ cycleId: 'broken' }]);
  const response = await worker.fetch(request('GET'), target);
  assert.equal(response.status, 503);
});


test('Durable lease grants exclusive ownership and renews only for the current fencing token', async () => {
  let now = 1_000_000;
  const storage = new FakeStorage();
  const object = new AgentCycleJournalObject({ storage }, () => now);
  const leaseRequest = (body: unknown) => new Request('https://journal.example/internal/lease', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  const first = await object.fetch(leaseRequest({ action: 'acquire', ownerId: 'backend-owner-0001', ttlMs: 10_000 }));
  assert.equal(first.status, 200);
  const firstLease = (await first.json() as { lease: { fencingToken: number; expiresAt: number } }).lease;
  assert.equal(firstLease.fencingToken, 1);
  assert.equal(firstLease.expiresAt, now + 10_000);

  const blocked = await object.fetch(leaseRequest({ action: 'acquire', ownerId: 'backend-owner-0002', ttlMs: 10_000 }));
  assert.equal(blocked.status, 409);

  const heartbeat = await object.fetch(leaseRequest({
    action: 'heartbeat', ownerId: 'backend-owner-0001', fencingToken: firstLease.fencingToken, ttlMs: 20_000,
  }));
  assert.equal(heartbeat.status, 200);
  assert.equal((await heartbeat.json() as { lease: { expiresAt: number } }).lease.expiresAt, now + 20_000);

  now += 20_001;
  const takeover = await object.fetch(leaseRequest({ action: 'acquire', ownerId: 'backend-owner-0002', ttlMs: 10_000 }));
  assert.equal(takeover.status, 200);
  const secondLease = (await takeover.json() as { lease: { fencingToken: number } }).lease;
  assert.equal(secondLease.fencingToken, 2);

  const staleHeartbeat = await object.fetch(leaseRequest({
    action: 'heartbeat', ownerId: 'backend-owner-0001', fencingToken: firstLease.fencingToken,
  }));
  assert.equal(staleHeartbeat.status, 409);
  const staleRelease = await object.fetch(leaseRequest({
    action: 'release', ownerId: 'backend-owner-0001', fencingToken: firstLease.fencingToken,
  }));
  assert.equal(staleRelease.status, 409);
});

test('Durable lease validates owner identity, fencing token and TTL bounds', async () => {
  const storage = new FakeStorage();
  const object = new AgentCycleJournalObject({ storage });
  const invalid = new Request('https://journal.example/internal/lease', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'acquire', ownerId: 'short', ttlMs: 1 }),
  });
  assert.equal((await object.fetch(invalid)).status, 400);
});
