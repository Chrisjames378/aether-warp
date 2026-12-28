import assert from 'node:assert/strict';
import test from 'node:test';
import type { NextFunction, Request, Response } from 'express';
import { authorizeWorkspaceApiRequest, authorizeWorkspaceWebSocketRequest, createWorkspaceAuthorizationMiddleware, readWorkspaceSessionCookie, resolveApiRouteAccess } from '../server/workspaceAuthorization';

const authConfig = { projectUrl: 'https://example.supabase.co', publishableKey: 'sb_publishable_test' };
const response = (payload: unknown, ok = true) => ({ ok, status: ok ? 200 : 401, json: async () => payload });
const fetcher = async (_url: string, init: { headers: Record<string, string> }) => {
  if (init.headers.Authorization === 'Bearer operator-token') return response({ id: '123e4567-e89b-42d3-a456-426614174000', app_metadata: { role: 'operator' } });
  if (init.headers.Authorization === 'Bearer admin-token') return response({ id: '123e4567-e89b-42d3-a456-426614174001', app_metadata: { roles: ['admin'] } });
  return response({}, false);
};

test('route resolver handles exact, parameterized and query-bearing paths', () => {
  assert.equal(resolveApiRouteAccess('GET', '/health'), 'public');
  assert.equal(resolveApiRouteAccess('POST', '/api/mission/config?from=ui'), 'operator');
  assert.equal(resolveApiRouteAccess('POST', '/api/webhook/test/25'), 'admin');
  assert.equal(resolveApiRouteAccess('GET', '/api/not-reviewed'), null);
  assert.equal(resolveApiRouteAccess('GET', '/api/mission/status/extra'), null);
});

test('route resolver rejects encoded, backslash and duplicate-slash aliases', () => {
  assert.equal(resolveApiRouteAccess('GET', '/api\\mission\\status'), null);
  assert.equal(resolveApiRouteAccess('GET', '/api%2fmission%2fstatus'), null);
  assert.equal(resolveApiRouteAccess('GET', '/api//mission/status'), null);
  assert.equal(resolveApiRouteAccess('GET', 'https://example.test/api/mission/status'), null);
});

test('public and dedicated service-token routes are delegated without user-token confusion', async () => {
  assert.deepEqual(await authorizeWorkspaceApiRequest({ method: 'GET', path: '/health' }), { status: 'allow', access: 'public' });
  assert.deepEqual(await authorizeWorkspaceApiRequest({ method: 'GET', path: '/api/model-call-telemetry' }), { status: 'delegated', access: 'service-token' });
});

test('protected API routes accept a verified HttpOnly access cookie', async () => {
  const decision = await authorizeWorkspaceApiRequest({
    method: 'GET', path: '/api/mission/status',
    cookieHeader: 'theme=dark; aether_access_token=operator-token',
    authConfig, fetcher,
  });
  assert.equal(decision.status, 'allow');
  if (decision.status === 'allow') assert.equal(decision.identity?.userId, '123e4567-e89b-42d3-a456-426614174000');
});

test('protected routes fail closed for missing configuration and missing bearer tokens', async () => {
  const missingToken = await authorizeWorkspaceApiRequest({ method: 'GET', path: '/api/mission/status', authConfig });
  assert.equal(missingToken.status, 'deny');
  if (missingToken.status === 'deny') assert.equal(missingToken.httpStatus, 401);
  const missingConfig = await authorizeWorkspaceApiRequest({ method: 'GET', path: '/api/mission/status', authorizationHeader: 'Bearer operator-token' });
  assert.equal(missingConfig.status, 'deny');
  if (missingConfig.status === 'deny') assert.equal(missingConfig.httpStatus, 503);
});

test('protected routes require fresh server-verified identity and role', async () => {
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

function mockRequest(method: string, routePath: string, authorization?: string): Request {
  return { method, path: routePath, get: (name: string) => name.toLowerCase() === 'authorization' ? authorization : undefined } as unknown as Request;
}
function mockResponse() {
  const state: { statusCode?: number; body?: unknown; headers: Record<string, string>; locals: Record<string, unknown> } = { headers: {}, locals: {} };
  const res = {
    locals: state.locals,
    setHeader: (name: string, value: string) => { state.headers[name] = value; return res; },
    status: (value: number) => { state.statusCode = value; return res; },
    json: (value: unknown) => { state.body = value; return res; },
  } as unknown as Response;
  return { res, state };
}

test('session cookie parser rejects duplicates, malformed and oversized values', () => {
  assert.equal(readWorkspaceSessionCookie('aether_access_token=valid.token'), 'valid.token');
  assert.equal(readWorkspaceSessionCookie('theme=dark; aether_access_token=abc%2Edef'), 'abc.def');
  assert.equal(readWorkspaceSessionCookie('aether_access_token=one; aether_access_token=two'), null);
  assert.equal(readWorkspaceSessionCookie('aether_access_token=%ZZ'), null);
  assert.equal(readWorkspaceSessionCookie('x'.repeat(16_385)), null);
});

test('WebSocket authorization requires exact configured origin and valid identity', async () => {
  const base = { path: '/ws/telemetry', origin: 'https://aether.example', expectedOrigin: 'https://aether.example', authConfig, fetcher };
  const valid = await authorizeWorkspaceWebSocketRequest({ ...base, cookieHeader: 'aether_access_token=operator-token' });
  assert.equal(valid.status, 'allow');
  const badOrigin = await authorizeWorkspaceWebSocketRequest({ ...base, origin: 'https://evil.example', cookieHeader: 'aether_access_token=operator-token' });
  assert.equal(badOrigin.status, 'deny');
  const malformedExpectedOrigin = await authorizeWorkspaceWebSocketRequest({ ...base, expectedOrigin: 'https://aether.example/path', cookieHeader: 'aether_access_token=operator-token' });
  assert.equal(malformedExpectedOrigin.status, 'deny');
  const missing = await authorizeWorkspaceWebSocketRequest({ ...base });
  assert.equal(missing.status, 'deny');
  const queryPath = await authorizeWorkspaceWebSocketRequest({ ...base, path: '/ws/telemetry?token=operator-token', cookieHeader: 'aether_access_token=operator-token' });
  assert.equal(queryPath.status, 'deny');
});

test('Express middleware is inert until explicitly enabled', () => {
  let nextCalls = 0;
  const { res, state } = mockResponse();
  createWorkspaceAuthorizationMiddleware({ enabled: false })(mockRequest('GET', '/api/mission/status'), res, (() => { nextCalls += 1; }) as NextFunction);
  assert.equal(nextCalls, 1);
  assert.equal(state.statusCode, undefined);
});

test('Express middleware rejects unauthenticated protected requests when enabled', async () => {
  let nextCalls = 0;
  const { res, state } = mockResponse();
  createWorkspaceAuthorizationMiddleware({ enabled: true, authConfig })(
    mockRequest('GET', '/api/mission/status'), res, (() => { nextCalls += 1; }) as NextFunction,
  );
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(nextCalls, 0);
  assert.equal(state.statusCode, 401);
  assert.equal(state.headers['WWW-Authenticate'], 'Bearer');
});

test('Express middleware preserves dedicated service-token handler verification', async () => {
  let nextCalls = 0;
  const { res, state } = mockResponse();
  createWorkspaceAuthorizationMiddleware({ enabled: true })(
    mockRequest('GET', '/api/model-call-telemetry'), res, (() => { nextCalls += 1; }) as NextFunction,
  );
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(nextCalls, 1);
  assert.equal(state.statusCode, undefined);
});
