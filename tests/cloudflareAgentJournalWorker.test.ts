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
