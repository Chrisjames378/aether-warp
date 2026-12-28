import assert from 'node:assert/strict';
import test from 'node:test';
import { authorizeWorkspaceApiRequest, resolveApiRouteAccess } from '../server/workspaceAuthorization';

const authConfig = { projectUrl: 'https://example.supabase.co', publishableKey: 'sb_publishable_test' };
const response = (payload: unknown, ok = true) => ({
  ok, status: ok ? 200 : 401, json: async () => payload,
});
const fetcher = async (_url: string, init: { headers: Record<string, string> }) => {
  const token = init.headers.Authorization;
  if (token === 'Bearer operator-token') return response({ id: '123e4567-e89b-42d3-a456-426614174000', app_metadata: { role: 'operator' } });
  if (token === 'Bearer admin-token') return response({ id: '123e4567-e89b-42d3-a456-426614174001', app_metadata: { roles: ['admin'] } });
  return response({}, false);
};

test('route resolver handles exact, parameterized and query-bearing paths', () => {
  assert.equal(resolveApiRouteAccess('GET', '/health'), 'public');
  assert.equal(resolveApiRouteAccess('POST', '/api/mission/config?from=ui'), 'operator');
  assert.equal(resolveApiRouteAccess('POST', '/api/webhook/test/25'), 'admin');
  assert.equal(resolveApiRouteAccess('GET', '/api/not-reviewed'), null);
  assert.equal(resolveApiRouteAccess('GET', '/api/mission/status/extra'), null);
});

test('route resolver rejects encoded, backslash and duplicate-slash path aliases', () => {
  assert.equal(resolveApiRouteAccess('GET', '/api\\\\mission\\\\status'), null);
  assert.equal(resolveApiRouteAccess('GET', '/api%2fmission%2fstatus'), null);
  assert.equal(resolveApiRouteAccess('GET', '/api//mission/status'), null);
  assert.equal(resolveApiRouteAccess('GET', 'https://example.test/api/mission/status'), null);
});

test('public and dedicated service-token routes are delegated without user-token confusion', async () => {
  assert.deepEqual(await authorizeWorkspaceApiRequest({ method: 'GET', path: '/health' }), { status: 'allow', access: 'public' });
  assert.deepEqual(await authorizeWorkspaceApiRequest({ method: 'GET', path: '/api/model-call-telemetry' }), { status: 'delegated', access: 'service-token' });
});

test('protected routes fail closed for missing configuration and missing bearer tokens', async () => {
  const missingToken = await authorizeWorkspaceApiRequest({ method: 'GET', path: '/api/mission/status', authConfig });
  assert.equal(missingToken.status, 'deny');
  if (missingToken.status === 'deny') assert.equal(missingToken.httpStatus, 401);
  const missingConfig = await authorizeWorkspaceApiRequest({ method: 'GET', path: '/api/mission/status', authorizationHeader: 'Bearer operator-token' });
  assert.equal(missingConfig.status, 'deny');
  if (missingConfig.status === 'deny') assert.equal(missingConfig.httpStatus, 503);
});

test('protected routes require a fresh server-verified Supabase identity and role', async () => {
  const invalid = await authorizeWorkspaceApiRequest({ method: 'GET', path: '/api/mission/status', authorizationHeader: 'Bearer invalid', authConfig, fetcher });
  assert.equal(invalid.status, 'deny');
  if (invalid.status === 'deny') assert.equal(invalid.httpStatus, 401);

  const operatorRead = await authorizeWorkspaceApiRequest({ method: 'GET', path: '/api/mission/status', authorizationHeader: 'Bearer operator-token', authConfig, fetcher });
  assert.equal(operatorRead.status, 'allow');
  if (operatorRead.status === 'allow') assert.equal(operatorRead.identity?.role, 'operator');

  const operatorAdmin = await authorizeWorkspaceApiRequest({ method: 'POST', path: '/api/mission/reset', authorizationHeader: 'Bearer operator-token', authConfig, fetcher });
  assert.equal(operatorAdmin.status, 'deny');
  if (operatorAdmin.status === 'deny') assert.equal(operatorAdmin.httpStatus, 403);

  const adminWrite = await authorizeWorkspaceApiRequest({ method: 'POST', path: '/api/mission/reset', authorizationHeader: 'Bearer admin-token', authConfig, fetcher });
  assert.equal(adminWrite.status, 'allow');
  if (adminWrite.status === 'allow') assert.equal(adminWrite.identity?.role, 'admin');
});

test('unknown routes fail closed rather than inheriting a permissive default', async () => {
  const decision = await authorizeWorkspaceApiRequest({ method: 'POST', path: '/api/unclassified', authorizationHeader: 'Bearer operator-token', authConfig, fetcher });
  assert.equal(decision.status, 'deny');
  if (decision.status === 'deny') assert.equal(decision.httpStatus, 404);
});
