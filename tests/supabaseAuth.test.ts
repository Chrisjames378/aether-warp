import assert from 'node:assert/strict';
import testCase from 'node:test';
import {
  isWorkspaceRoleAllowed,
  readBearerToken,
  verifySupabaseAccessToken,
  type AuthFetch,
} from '../server/supabaseAuth';

const config = {
  projectUrl: 'https://example-project.supabase.co',
  publishableKey: 'sb_publishable_test_key',
};

function mockFetch(payload: unknown, status = 200, capture?: { url?: string; headers?: Record<string, string> }): AuthFetch {
  return async (url, init) => {
    if (capture) {
      capture.url = url;
      capture.headers = init.headers;
    }
    return { ok: status >= 200 && status < 300, status, json: async () => payload };
  };
}

testCase('reads only a well-formed bearer token', () => {
  assert.equal(readBearerToken('Bearer eyJhbGciOi.test.signature'), 'eyJhbGciOi.test.signature');
  assert.equal(readBearerToken('Basic abc'), null);
  assert.equal(readBearerToken('Bearer token with spaces'), null);
  assert.equal(readBearerToken(`Bearer ${'x'.repeat(9000)}`), null);
});

testCase('verifies identity through the Auth user endpoint with no-store and publishable key', async () => {
  const capture: { url?: string; headers?: Record<string, string> } = {};
  const identity = await verifySupabaseAccessToken(
    'access-token',
    config,
    mockFetch({ id: '123e4567-e89b-42d3-a456-426614174000', app_metadata: { role: 'operator' }, user_metadata: { role: 'admin' } }, 200, capture),
  );
  assert.deepEqual(identity, { userId: '123e4567-e89b-42d3-a456-426614174000', role: 'operator' });
  assert.equal(capture.url, 'https://example-project.supabase.co/auth/v1/user');
  assert.equal(capture.headers?.apikey, config.publishableKey);
  assert.equal(capture.headers?.Authorization, 'Bearer access-token');
});

testCase('never grants elevated roles from editable user_metadata', async () => {
  const identity = await verifySupabaseAccessToken(
    'access-token',
    config,
    mockFetch({ id: '123e4567-e89b-42d3-a456-426614174000', user_metadata: { role: 'admin', roles: ['operator'] } }),
  );
  assert.equal(identity?.role, 'authenticated');
});

testCase('rejects invalid tokens, failed Auth lookups, malformed users and unsafe project URLs', async () => {
  assert.equal(await verifySupabaseAccessToken('', config, mockFetch({})), null);
  assert.equal(await verifySupabaseAccessToken('bad', config, mockFetch({}, 401)), null);
  assert.equal(await verifySupabaseAccessToken('ok', config, mockFetch({ id: 'not-a-uuid' })), null);
  assert.equal(await verifySupabaseAccessToken('ok', { ...config, projectUrl: 'http://example-project.supabase.co' }, mockFetch({})), null);
});

testCase('fails closed when the Auth endpoint throws or returns invalid JSON', async () => {
  const throwing: AuthFetch = async () => { throw new Error('network unavailable'); };
  const malformed: AuthFetch = async () => ({ ok: true, status: 200, json: async () => { throw new Error('invalid json'); } });
  assert.equal(await verifySupabaseAccessToken('ok', config, throwing), null);
  assert.equal(await verifySupabaseAccessToken('ok', config, malformed), null);
});

testCase('enforces the role hierarchy for protected workspace routes', () => {
  assert.equal(isWorkspaceRoleAllowed('authenticated', 'authenticated-read'), true);
  assert.equal(isWorkspaceRoleAllowed('authenticated', 'operator'), false);
  assert.equal(isWorkspaceRoleAllowed('operator', 'operator'), true);
  assert.equal(isWorkspaceRoleAllowed('operator', 'admin'), false);
  assert.equal(isWorkspaceRoleAllowed('admin', 'admin'), true);
});
