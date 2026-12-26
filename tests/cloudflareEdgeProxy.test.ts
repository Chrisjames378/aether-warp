import assert from 'node:assert/strict';
import test from 'node:test';
import { createEdgeProxy } from '../cloudflare/worker';

test('edge health route does not call the upstream', async () => {
  let called = false;
  const proxy = createEdgeProxy({ fetcher: async () => { called = true; return new Response('unexpected'); } });
  const response = await proxy.fetch(new Request('https://app.aether-warp.workers.dev/.well-known/aether-warp-edge'));
  const payload = await response.json();
  assert.equal(response.status, 200);
  assert.equal(payload.status, 'ok');
  assert.equal(payload.upstream, 'https://aether-warp.vercel.app');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(called, false);
});

test('proxy forwards path, query and authorization to the fixed origin', async () => {
  let captured: RequestInfo | URL | undefined;
  const proxy = createEdgeProxy({ fetcher: async (request) => { captured = request; return new Response('ok'); } });
  const response = await proxy.fetch(new Request('https://app.aether-warp.workers.dev/api/system/readiness?detail=1', { headers: { authorization: 'Bearer example-token' } }));
  assert.equal(response.status, 200);
  assert.equal(captured instanceof Request ? captured.url : String(captured), 'https://aether-warp.vercel.app/api/system/readiness?detail=1');
  assert.equal(captured instanceof Request ? captured.headers.get('authorization') : null, 'Bearer example-token');
  assert.equal(captured instanceof Request ? captured.headers.get('x-forwarded-host') : null, 'app.aether-warp.workers.dev');
});

test('proxy rewrites same-origin absolute redirects to the free hostname', async () => {
  const proxy = createEdgeProxy({ fetcher: async () => new Response(null, { status: 302, headers: { location: 'https://aether-warp.vercel.app/sign-in?next=%2Fconsole' } }) });
  const response = await proxy.fetch(new Request('https://app.aether-warp.workers.dev/console'));
  assert.equal(response.headers.get('location'), 'https://app.aether-warp.workers.dev/sign-in?next=%2Fconsole');
});

test('upstream failures return a generic non-cacheable 502', async () => {
  const proxy = createEdgeProxy({ fetcher: async () => { throw new Error('secret upstream detail'); } });
  const response = await proxy.fetch(new Request('https://app.aether-warp.workers.dev/'));
  const payload = await response.json();
  assert.equal(response.status, 502);
  assert.equal(payload.error, 'AETHER-WARP upstream is temporarily unavailable.');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(JSON.stringify(payload).includes('secret upstream detail'), false);
});

test('rejects non-HTTPS or path-scoped upstream origins', () => {
  assert.throws(() => createEdgeProxy({ origin: 'http://example.com' }), /bare HTTPS origin/);
  assert.throws(() => createEdgeProxy({ origin: 'https://example.com/path' }), /bare HTTPS origin/);
});