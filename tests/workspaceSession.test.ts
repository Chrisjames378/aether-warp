import assert from 'node:assert/strict';
import testCase from 'node:test';
import {
  clearWorkspaceAccessCookie,
  clearWorkspaceSessionCookies,
  isAllowedWorkspaceOrigin,
  readWorkspaceRefreshCookie,
  requestSupabasePasswordGrant,
  requestSupabaseRefreshGrant,
  revokeSupabaseSession,
  serializeWorkspaceSessionCookies,
  type SupabaseGrantFetch,
} from '../server/workspaceSession';

const config = { projectUrl: 'https://example.supabase.co', publishableKey: 'sb_publishable_test' };
const grant = (access = 'a'.repeat(40), refresh = 'r'.repeat(40)) => ({
  ok: true, status: 200, json: async () => ({ access_token: access, refresh_token: refresh, expires_in: 3600 }),
});
const fetcher: SupabaseGrantFetch = async (url, init) => {
  assert.match(url, /\/auth\/v1\/token\?grant_type=/);
  assert.equal(init.method, 'POST');
  assert.equal(init.cache, 'no-store');
  return grant();
};

testCase('session endpoints require exact HTTPS same-origin requests outside localhost', () => {
  assert.equal(isAllowedWorkspaceOrigin('https://aether.example', 'https://aether.example'), true);
  assert.equal(isAllowedWorkspaceOrigin('https://evil.example', 'https://aether.example'), false);
  assert.equal(isAllowedWorkspaceOrigin('https://aether.example.attacker.test', 'https://aether.example'), false);
  assert.equal(isAllowedWorkspaceOrigin('https://aether.example/path', 'https://aether.example'), false);
  assert.equal(isAllowedWorkspaceOrigin('http://aether.example', 'http://aether.example'), false);
  assert.equal(isAllowedWorkspaceOrigin('http://localhost:3000', 'http://localhost:3000'), true);
  assert.equal(isAllowedWorkspaceOrigin(undefined, 'https://aether.example'), false);
});

testCase('password grant validates input and requests a no-store Supabase token response', async () => {
  const tokens = await requestSupabasePasswordGrant(config, 'pilot@example.com', 'example-password', fetcher);
  assert.equal(tokens.accessToken, 'a'.repeat(40));
  assert.throws(() => requestSupabasePasswordGrant(config, 'not-an-email', 'x', fetcher));
  assert.throws(() => requestSupabasePasswordGrant(config, 'pilot@example.com', '', fetcher));
});

testCase('refresh grant rejects malformed tokens and accepts rotated token pairs', async () => {
  const tokens = await requestSupabaseRefreshGrant(config, 'r'.repeat(40), fetcher);
  assert.equal(tokens.refreshToken, 'r'.repeat(40));
  assert.throws(() => requestSupabaseRefreshGrant(config, 'short', fetcher));
});

testCase('session grants fail closed on rejected or malformed provider responses', async () => {
  const rejected: SupabaseGrantFetch = async () => ({ ok: false, status: 400, json: async () => ({ message: 'invalid credentials' }) });
  const malformed: SupabaseGrantFetch = async () => ({ ok: true, status: 200, json: async () => ({ access_token: 'x', refresh_token: 'y', expires_in: 3600 }) });
  await assert.rejects(() => requestSupabasePasswordGrant(config, 'pilot@example.com', 'password', rejected));
  await assert.rejects(() => requestSupabasePasswordGrant(config, 'pilot@example.com', 'password', malformed));
});

testCase('clearing an expired access cookie preserves the separate refresh cookie', () => {
  const cleared = clearWorkspaceAccessCookie(true);
  assert.match(cleared, /^aether_access_token=/);
  assert.match(cleared, /Max-Age=0/);
  assert.match(cleared, /HttpOnly/);
  assert.match(cleared, /Secure/);
  assert.doesNotMatch(cleared, /refresh_token/);
});

testCase('session cookies are HttpOnly, SameSite Strict, scoped to root and Secure on HTTPS', () => {
  const cookies = serializeWorkspaceSessionCookies({ accessToken: 'a'.repeat(40), refreshToken: 'r'.repeat(40), expiresIn: 3600 }, true);
  assert.equal(cookies.length, 2);
  for (const cookie of cookies) {
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /SameSite=Strict/);
    assert.match(cookie, /Path=\//);
    assert.match(cookie, /Secure/);
  }
  assert.match(cookies[0], /Max-Age=3600/);
  assert.match(cookies[1], /Max-Age=2592000/);
  assert.ok(clearWorkspaceSessionCookies(true).every((cookie) => /Max-Age=0/.test(cookie) && /Secure/.test(cookie)));
});

testCase('logout revokes only the current Supabase session', async () => {
  let calledUrl = '';
  const revokeFetcher: SupabaseGrantFetch = async (url, init) => {
    calledUrl = url;
    assert.equal(init.headers.Authorization, `Bearer ${'a'.repeat(40)}`);
    return { ok: true, status: 204, json: async () => ({}) };
  };
  assert.equal(await revokeSupabaseSession(config, 'a'.repeat(40), revokeFetcher), true);
  assert.match(calledUrl, /scope=local/);
});

testCase('refresh cookie parser rejects duplicate, malformed and oversized cookie headers', () => {
  assert.equal(readWorkspaceRefreshCookie('aether_refresh_token=refresh%2Etoken'), 'refresh.token');
  assert.equal(readWorkspaceRefreshCookie('aether_refresh_token=one; aether_refresh_token=two'), null);
  assert.equal(readWorkspaceRefreshCookie('aether_refresh_token=%ZZ'), null);
  assert.equal(readWorkspaceRefreshCookie('x'.repeat(16_385)), null);
});
