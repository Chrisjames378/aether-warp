import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import test from 'node:test';
import {
  createEngineeringReviewAuditEvent,
  GENESIS_REVIEW_AUDIT_HASH,
} from '../server/engineeringReviewAudit';
import { signEngineeringReviewAuditCheckpoint } from '../server/engineeringReviewCheckpoint';
import { fingerprintEngineeringReviewCheckpoint } from '../server/engineeringReviewCheckpointHistory';
import { verifyEngineeringReviewAuditRecovery } from '../server/engineeringReviewAuditRecovery';

const projectId = '33333333-3333-4333-8333-333333333333';
const reviewerIds = [
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222',
] as const;
const review = {
  requirementId: 'aegis-1:REQ:GEOMETRY',
  decision: 'defer' as const,
  reviewerIds,
  evidenceRefs: ['evidence-1'],
  rationale: 'Awaiting independent geometry review.',
  recordedBy: 'human' as const,
  authenticatedIdentity: false as const,
};

test('recovery preflight validates a signed checkpoint bound to a valid audit export and external anchor', () => {
  const pair = generateKeyPairSync('ed25519');
  const key = {
    keyId: 'recovery-key',
    publicKey: pair.publicKey,
    validFrom: '2026-01-01T00:00:00.000Z',
  };
  const event = createEngineeringReviewAuditEvent({
    eventId: '44444444-4444-4444-8444-444444444444',
    projectId,
    review,
    actorIds: reviewerIds,
    occurredAt: '2026-12-28T00:00:00.000Z',
    idempotencyKey: 'recovery-event-key-0001',
  }, GENESIS_REVIEW_AUDIT_HASH);
  const checkpoint = signEngineeringReviewAuditCheckpoint({
    version: 1,
    projectId,
    sequence: 1,
    chainHeadHash: event.eventHash,
    issuedAt: '2026-12-28T00:01:00.000Z',
    keyId: key.keyId,
  }, pair.privateKey);
  const anchor = {
    sequence: 1,
    checkpointDigest: fingerprintEngineeringReviewCheckpoint(checkpoint),
  };
  const result = verifyEngineeringReviewAuditRecovery([event], [checkpoint], [key], anchor);
  assert.equal(result.valid, true);
  assert.equal(result.localIntegrityValid, true);
  assert.equal(result.independentlyAnchored, true);
  assert.equal(result.verifiedEventCount, 1);
  assert.equal(result.verifiedCheckpointCount, 1);
});

test('recovery preflight reports local integrity but refuses to claim rollback protection without an anchor', () => {
  const pair = generateKeyPairSync('ed25519');
  const key = { keyId: 'recovery-key', publicKey: pair.publicKey, validFrom: '2026-01-01T00:00:00.000Z' };
  const event = createEngineeringReviewAuditEvent({
    eventId: '44444444-4444-4444-8444-444444444444', projectId, review,
    actorIds: reviewerIds, occurredAt: '2026-12-28T00:00:00.000Z',
    idempotencyKey: 'recovery-event-key-0001',
  });
  const checkpoint = signEngineeringReviewAuditCheckpoint({
    version: 1, projectId, sequence: 1, chainHeadHash: event.eventHash,
    issuedAt: '2026-12-28T00:01:00.000Z', keyId: key.keyId,
  }, pair.privateKey);
  const result = verifyEngineeringReviewAuditRecovery([event], [checkpoint], [key]);
  assert.equal(result.valid, false);
  assert.equal(result.localIntegrityValid, true);
  assert.equal(result.independentlyAnchored, false);
  assert.ok(result.errors.some((error) => /independent latest-checkpoint anchor/i.test(error)));
});

test('recovery preflight rejects checkpoint head mismatch and invalid audit export', () => {
  const pair = generateKeyPairSync('ed25519');
  const key = { keyId: 'recovery-key', publicKey: pair.publicKey, validFrom: '2026-01-01T00:00:00.000Z' };
  const event = createEngineeringReviewAuditEvent({
    eventId: '44444444-4444-4444-8444-444444444444', projectId, review,
    actorIds: reviewerIds, occurredAt: '2026-12-28T00:00:00.000Z',
    idempotencyKey: 'recovery-event-key-0001',
  });
  const checkpoint = signEngineeringReviewAuditCheckpoint({
    version: 1, projectId, sequence: 1, chainHeadHash: 'f'.repeat(64),
    issuedAt: '2026-12-28T00:01:00.000Z', keyId: key.keyId,
  }, pair.privateKey);
  const anchor = { sequence: 1, checkpointDigest: fingerprintEngineeringReviewCheckpoint(checkpoint) };
  const result = verifyEngineeringReviewAuditRecovery([event], [checkpoint], [key], anchor);
  assert.equal(result.valid, false);
  assert.equal(result.localIntegrityValid, false);
  assert.ok(result.errors.some((error) => /does not bind/i.test(error)));
});

test('recovery preflight fails closed on empty backup inputs', () => {
  const result = verifyEngineeringReviewAuditRecovery([], [], []);
  assert.equal(result.valid, false);
  assert.equal(result.verifiedEventCount, 0);
  assert.equal(result.verifiedCheckpointCount, 0);
});

test('recovery separates local integrity from a mismatched independent anchor', () => {
  const pair = generateKeyPairSync('ed25519');
  const key = { keyId: 'recovery-key', publicKey: pair.publicKey, validFrom: '2026-01-01T00:00:00.000Z' };
  const event = createEngineeringReviewAuditEvent({
    eventId: '44444444-4444-4444-8444-444444444444', projectId, review,
    actorIds: reviewerIds, occurredAt: '2026-12-28T00:00:00.000Z',
    idempotencyKey: 'recovery-event-key-0001',
  });
  const checkpoint = signEngineeringReviewAuditCheckpoint({
    version: 1, projectId, sequence: 1, chainHeadHash: event.eventHash,
    issuedAt: '2026-12-28T00:01:00.000Z', keyId: key.keyId,
  }, pair.privateKey);
  const result = verifyEngineeringReviewAuditRecovery([event], [checkpoint], [key], {
    sequence: 1, checkpointDigest: 'f'.repeat(64),
  });
  assert.equal(result.localIntegrityValid, true);
  assert.equal(result.independentlyAnchored, false);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) => /does not match the independently stored/i.test(error)));
});

test('recovery preflight fails closed rather than throwing on malformed non-array inputs', () => {
  const result = verifyEngineeringReviewAuditRecovery(
    null as unknown as never,
    undefined as unknown as never,
    [] as never,
  );
  assert.equal(result.valid, false);
  assert.equal(result.localIntegrityValid, false);
  assert.equal(result.independentlyAnchored, false);
});
