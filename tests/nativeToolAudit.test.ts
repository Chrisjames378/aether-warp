import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getNativeToolAuditSnapshot,
  isNativeToolAuditAuthorized,
  recordNativeToolAudit,
  resetNativeToolAuditForTests,
} from '../server/nativeToolAudit';
import type { NativeToolAuditEvent } from '../server/nativeAgentTools';

const event = (index: number): NativeToolAuditEvent => ({
  role: 'Propulsion Physicist',
  toolName: 'physics_solver',
  outcome: 'success',
  durationMs: index,
  occurredAt: '2026-12-22T00:00:00.000Z',
});

test('native tool audit retains only bounded metadata and returns defensive snapshots', () => {
  resetNativeToolAuditForTests();
  recordNativeToolAudit(event(12));
  const snapshot = getNativeToolAuditSnapshot();
  assert.equal(snapshot.capacity, 500);
  assert.equal(snapshot.retained, 1);
  assert.equal(snapshot.dropped, 0);
  assert.equal(snapshot.events[0].durationMs, 12);
  assert.equal('arguments' in snapshot.events[0], false);
  assert.equal('result' in snapshot.events[0], false);
  snapshot.events[0].toolName = 'tampered';
  assert.equal(getNativeToolAuditSnapshot().events[0].toolName, 'physics_solver');
});

test('native tool audit evicts oldest events at capacity and bounds reads', () => {
  resetNativeToolAuditForTests();
  for (let i = 0; i < 503; i += 1) recordNativeToolAudit(event(i));
  const snapshot = getNativeToolAuditSnapshot(2);
  assert.equal(snapshot.retained, 500);
  assert.equal(snapshot.dropped, 3);
  assert.equal(snapshot.events.length, 2);
  assert.equal(snapshot.events[0].durationMs, 501);
  assert.equal(snapshot.events[1].durationMs, 502);
});

test('native tool audit sanitizes malformed metadata values', () => {
  resetNativeToolAuditForTests();
  recordNativeToolAudit({
    ...event(1),
    toolName: 'invalid tool name with spaces',
    durationMs: Number.NaN,
    occurredAt: 'not-a-date',
  });
  const stored = getNativeToolAuditSnapshot().events[0];
  assert.equal(stored.toolName, 'unknown_tool');
  assert.equal(stored.durationMs, 0);
  assert.ok(Number.isFinite(Date.parse(stored.occurredAt)));
});

test('native tool audit rejects unrecognized outcome values', () => {
  resetNativeToolAuditForTests();
  recordNativeToolAudit({
    ...event(1),
    outcome: 'unexpected' as NativeToolAuditEvent['outcome'],
  });
  assert.equal(getNativeToolAuditSnapshot().events[0].outcome, 'error');
});

test('native tool audit does not preserve unrecognized agent roles', () => {
  resetNativeToolAuditForTests();
  recordNativeToolAudit({ ...event(1), role: 'Untrusted Role' as NativeToolAuditEvent['role'] });
  assert.equal(getNativeToolAuditSnapshot().events[0].role, 'Unknown');
});

test('native tool audit safely handles null and hostile runtime field types', () => {
  resetNativeToolAuditForTests();
  recordNativeToolAudit(null as unknown as NativeToolAuditEvent);
  recordNativeToolAudit({
    ...event(2),
    toolName: Symbol('bad-name') as unknown as string,
    occurredAt: Symbol('bad-date') as unknown as string,
    durationMs: '12' as unknown as number,
  });
  const snapshot = getNativeToolAuditSnapshot();
  assert.equal(snapshot.retained, 2);
  assert.equal(snapshot.events[0].role, 'Unknown');
  assert.equal(snapshot.events[0].toolName, 'unknown_tool');
  assert.equal(snapshot.events[0].outcome, 'error');
  assert.equal(snapshot.events[0].durationMs, 0);
  assert.ok(Number.isFinite(Date.parse(snapshot.events[1].occurredAt)));
});

test('native tool audit authorization requires a strong configured bearer token', () => {
  const token = 'a'.repeat(48);
  assert.equal(isNativeToolAuditAuthorized(undefined, token), false);
  assert.equal(isNativeToolAuditAuthorized('Basic abc', token), false);
  assert.equal(isNativeToolAuditAuthorized('Bearer ', token), false);
  assert.equal(isNativeToolAuditAuthorized('Bearer wrong-token', token), false);
  assert.equal(isNativeToolAuditAuthorized(`Bearer ${token} extra`, token), false);
  assert.equal(isNativeToolAuditAuthorized(`Bearer ${token}`, undefined), false);
  assert.equal(isNativeToolAuditAuthorized(`Bearer ${token}`, 'short'), false);
  assert.equal(isNativeToolAuditAuthorized(`Bearer ${token}`, token), true);
});

test('native tool audit authorization rejects whitespace and malformed bearer credentials', () => {
  const token = 'b'.repeat(48);
  assert.equal(isNativeToolAuditAuthorized(`Bearer ${token} extra`, token), false);
  assert.equal(isNativeToolAuditAuthorized(`Bearer ${token} `, token), false);
  assert.equal(isNativeToolAuditAuthorized(`Bearer ${token}\n`, token), false);
  assert.equal(isNativeToolAuditAuthorized(`Bearer ${token}\tmore`, token), false);
  assert.equal(isNativeToolAuditAuthorized(`Bearer bad token`, token), false);
  assert.equal(isNativeToolAuditAuthorized(`Bearer ${token}`, ` ${token}`), false);
  assert.equal(isNativeToolAuditAuthorized(`Bearer ${token}`, `bad token${'b'.repeat(39)}`), false);
});

test('native tool audit authorization accepts case-insensitive bearer scheme', () => {
  const token = 'c'.repeat(48);
  assert.equal(isNativeToolAuditAuthorized(`bearer ${token}`, token), true);
  assert.equal(isNativeToolAuditAuthorized(`BEARER ${token}`, token), true);
});

test('native tool audit returns no events for a zero limit', () => {
  resetNativeToolAuditForTests();
  recordNativeToolAudit(event(1));
  recordNativeToolAudit(event(2));
  const snapshot = getNativeToolAuditSnapshot(0);
  assert.equal(snapshot.retained, 2);
  assert.equal(snapshot.events.length, 0);
});
