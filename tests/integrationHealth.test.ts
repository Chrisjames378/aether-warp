import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveConnectorHealth } from '../server/integrationHealth';

const base = {
  id: 'supabase-primary',
  provider: 'Supabase',
  capability: 'mission-state-read',
  enabled: true,
  configured: true,
  checkedAt: '2026-12-25T10:00:00.000Z',
};

test('disabled connectors are not treated as missing configuration', () => {
  const result = resolveConnectorHealth({ ...base, enabled: false, configured: false });
  assert.equal(result.state, 'disabled');
  assert.equal(result.verification, 'not-run');
});

test('missing configuration is distinct from configured but unverified', () => {
  const missing = resolveConnectorHealth({ ...base, configured: false });
  const unverified = resolveConnectorHealth(base);
  assert.equal(missing.state, 'missing-config');
  assert.equal(unverified.state, 'configured-unverified');
});

test('configuration alone never claims a successful connection', () => {
  const result = resolveConnectorHealth(base);
  assert.equal(result.state, 'configured-unverified');
  assert.equal(result.verification, 'not-run');
});

test('a successful verification marks the connector healthy', () => {
  const result = resolveConnectorHealth({
    ...base,
    lastVerifiedAt: '2026-12-25T09:59:00.000Z',
  });
  assert.equal(result.state, 'healthy');
  assert.equal(result.verification, 'passed');
});

test('a newer failure degrades a previously verified connector', () => {
  const result = resolveConnectorHealth({
    ...base,
    lastVerifiedAt: '2026-12-25T09:00:00.000Z',
    lastFailureAt: '2026-12-25T09:30:00.000Z',
  });
  assert.equal(result.state, 'degraded');
  assert.equal(result.verification, 'failed');
});

test('an older failure does not override a later successful verification', () => {
  const result = resolveConnectorHealth({
    ...base,
    lastVerifiedAt: '2026-12-25T09:30:00.000Z',
    lastFailureAt: '2026-12-25T09:00:00.000Z',
  });
  assert.equal(result.state, 'healthy');
});

test('policy blocks take precedence over successful verification', () => {
  const result = resolveConnectorHealth({
    ...base,
    blocked: true,
    lastVerifiedAt: '2026-12-25T09:59:00.000Z',
  });
  assert.equal(result.state, 'blocked');
});

test('invalid timestamps cannot establish a healthy state', () => {
  const result = resolveConnectorHealth({
    ...base,
    lastVerifiedAt: 'not-a-date',
  });
  assert.equal(result.state, 'configured-unverified');
});

test('health output contains no provider credentials or raw error payloads', () => {
  const result = resolveConnectorHealth({
    ...base,
    lastFailureAt: '2026-12-25T09:59:00.000Z',
  });
  const serialized = JSON.stringify(result);
  assert.doesNotMatch(serialized, /password|secret|token|connection string/i);
  assert.match(result.detail, /verification failed/i);
});
