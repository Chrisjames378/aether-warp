import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import testCase from 'node:test';
import { API_ROUTE_POLICY } from '../server/apiRoutePolicy';

const source = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');

function expressRoutes(): string[] {
  const routes: string[] = [];
  const pattern = /app\.(get|post|put|patch|delete)\(\s*(['"`])([^'"`]+)\2/g;
  for (const match of source.matchAll(pattern)) {
    const method = match[1].toUpperCase();
    const route = match[3];
    if (route === '*') continue; // SPA fallback, not an API route.
    routes.push(`${method} ${route}`);
  }
  return routes;
}

testCase('every Express API route has an explicit access classification', () => {
  const actual = expressRoutes().filter((route) => route.includes(' /api/') || route === 'GET /health');
  const declared = Object.keys(API_ROUTE_POLICY).filter((route) => route.startsWith('GET /api/')
    || route.startsWith('POST /api/') || route.startsWith('PUT /api/')
    || route.startsWith('PATCH /api/') || route.startsWith('DELETE /api/')
    || route === 'GET /health');
  assert.deepEqual([...actual].sort(), [...declared].sort(),
    'Update API_ROUTE_POLICY whenever server.ts adds, removes or changes an API route.');
});

testCase('only health is classified public and all writes require a protected policy', () => {
  const entries = Object.entries(API_ROUTE_POLICY);
  assert.deepEqual(entries.filter(([, access]) => access === 'public').map(([route]) => route).sort(), [
    'GET /api/auth/session',
    'GET /health',
    'POST /api/auth/login',
    'POST /api/auth/logout',
    'POST /api/auth/refresh',
  ]);
  for (const [route, access] of entries) {
    if (/^(POST|PUT|PATCH|DELETE) /.test(route)) {
      if (route.startsWith('POST /api/auth/')) {
        assert.equal(access, 'public', 'session bootstrap endpoints are public but must enforce same-origin checks and strict rate limits in their handlers');
      } else {
        assert.notEqual(access, 'public', `${route} must never be public`);
        assert.ok(['operator', 'admin', 'service-token', 'provider-webhook'].includes(access),
          `${route} requires an explicit protected write policy`);
      }
    }
  }
});

testCase('telemetry WebSocket is explicitly classified as authenticated', () => {
  assert.equal(API_ROUTE_POLICY['WS /ws/telemetry'], 'authenticated-read');
});
