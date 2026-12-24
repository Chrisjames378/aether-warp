import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveConnectorHealth } from '../server/integrationHealth';

const base = { id: 'supabase-primary', provider: 'Supabase', capability: 'mission-state-read', enabled: true, configured: true, checkedAt: '2026-12-25T10:00:00.000Z' };

test('disabled connectors are not treated as missing configuration', () => {
  const result = resolveConnectorHealth({ ...base, enabled: false, configured: false });
  assert.equal(result.state, 'disabled'); assert.equal(result.verification, 'not-run');
});

test('missing configuration is distinct from configured but unverified', () => {
  assert.equal(resolveConnectorHealth({ ...base, configured: false }).state, 'missing-config');
  assert.equal(resolveConnectorHealth(base).state, 'configured-unverified');
});

test('configuration alone never claims a successful connection', () => {
  const result = resolveConnectorHealth(base);
  assert.equal(result.state, 'configured-unverified'); assert.equal(result.verification, 'not-run');
});

test('a recent successful verification marks the connector healthy', () => {
  const result = resolveConnectorHealth({ ...base, lastVerifiedAt: '2026-12-25T09:59:00.000Z' });
  assert.equal(result.state, 'healthy'); assert.equal(result.verification, 'passed');
});

test('a successful verification older than 24 hours is stale, not healthy', () => {
  const result = resolveConnectorHealth({ ...base, lastVerifiedAt: '2026-12-24T09:59:59.999Z' });
  assert.equal(result.state, 'stale'); assert.equal(result.verification, 'passed');
  assert.match(result.detail, /older than 24 hours/i);
});

test('a verification exactly 24 hours old remains within the freshness window', () => {
  const result = resolveConnectorHealth({ ...base, lastVerifiedAt: '2026-12-24T10:00:00.000Z' });
  assert.equal(result.state, 'healthy');
});

test('a future verification timestamp cannot establish current health', () => {
  const result = resolveConnectorHealth({ ...base, lastVerifiedAt: '2026-12-25T10:00:01.000Z' });
  assert.equal(result.state, 'configured-unverified'); assert.match(result.detail, /system clock/i);
});

test('an invalid current-check timestamp cannot establish healthy status', () => {
  const result = resolveConnectorHealth({ ...base, checkedAt: 'not-a-date', lastVerifiedAt: '2026-12-25T09:59:00.000Z' });
  assert.equal(result.state, 'configured-unverified');
  assert.equal(result.verification, 'not-run');
  assert.match(result.detail, /current check timestamp/i);
});

test('a missing current-check timestamp cannot establish healthy status', () => {
  const result = resolveConnectorHealth({ ...base, checkedAt: '', lastVerifiedAt: '2026-12-25T09:59:00.000Z' });
  assert.equal(result.state, 'configured-unverified');
});

test('a newer failure degrades a previously verified connector', () => {
  const result = resolveConnectorHealth({ ...base, lastVerifiedAt: '2026-12-25T09:00:00.000Z', lastFailureAt: '2026-12-25T09:30:00.000Z' });
  assert.equal(result.state, 'degraded'); assert.equal(result.verification, 'failed');
});

test('an older failure does not override a later successful verification', () => {
  const result = resolveConnectorHealth({ ...base, lastVerifiedAt: '2026-12-25T09:30:00.000Z', lastFailureAt: '2026-12-25T09:00:00.000Z' });
  assert.equal(result.state, 'healthy');
});

test('policy blocks take precedence over successful verification', () => {
  const result = resolveConnectorHealth({ ...base, blocked: true, lastVerifiedAt: '2026-12-25T09:59:00.000Z' });
  assert.equal(result.state, 'blocked');
});

test('invalid verification timestamps cannot establish a healthy state', () => {
  const result = resolveConnectorHealth({ ...base, lastVerifiedAt: 'not-a-date' });
  assert.equal(result.state, 'configured-unverified');
});

test('health output contains no provider credentials or raw error payloads', () => {
  const result = resolveConnectorHealth({ ...base, lastFailureAt: '2026-12-25T09:59:00.000Z' });
  const serialized = JSON.stringify(result);
  assert.doesNotMatch(serialized, /password|secret|token|connection string/i);
  assert.match(result.detail, /verification failed/i);
});