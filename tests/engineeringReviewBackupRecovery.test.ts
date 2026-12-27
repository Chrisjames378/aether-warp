import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import test from 'node:test';
import {
  createEngineeringReviewAuditEvent,
  GENESIS_REVIEW_AUDIT_HASH,
} from '../server/engineeringReviewAudit';
import { signEngineeringReviewAuditCheckpoint } from '../server/engineeringReviewCheckpoint';
import { fingerprintEngineeringReviewCheckpoint } from '../server/engineeringReviewCheckpointHistory';
import {
  prepareEngineeringReviewBackupArtifact,
  type EngineeringReviewBackupAnchor,
} from '../server/engineeringReviewBackupStore';
import { verifyEngineeringReviewBackupForRecovery } from '../server/engineeringReviewBackupRecovery';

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

function fixture() {
  const pair = generateKeyPairSync('ed25519');
  const key = { keyId: 'backup-recovery-key', publicKey: pair.publicKey, validFrom: '2026-01-01T00:00:00.000Z' };
  const event = createEngineeringReviewAuditEvent({
    eventId: '44444444-4444-4444-8444-444444444444',
    projectId,
    review,
    actorIds: reviewerIds,
    occurredAt: '2026-12-28T00:00:00.000Z',
    idempotencyKey: 'backup-recovery-event-0001',
  }, GENESIS_REVIEW_AUDIT_HASH);
  const checkpoint = signEngineeringReviewAuditCheckpoint({
    version: 1,
    projectId,
    sequence: 1,
    chainHeadHash: event.eventHash,
    issuedAt: '2026-12-28T00:01:00.000Z',
    keyId: key.keyId,
  }, pair.privateKey);
  const payload = new TextEncoder().encode(JSON.stringify({
    schemaVersion: 1,
    events: [event],
    checkpoints: [checkpoint],
  }));
  const write = prepareEngineeringReviewBackupArtifact({
    projectId,
    sequence: 1,
    checkpointDigest: fingerprintEngineeringReviewCheckpoint(checkpoint),
    bytes: payload,
    createdAt: '2026-12-28T00:02:00.000Z',
  });
  const anchor: EngineeringReviewBackupAnchor = {
    projectId,
    sequence: 1,
    checkpointDigest: write.artifact.checkpointDigest,
    updatedAt: '2026-12-28T00:02:00.000Z',
  };
  return { pair, key, payload, write, anchor };
}

test('backup recovery verifies exact bytes, project anchor, signed history and event chain', () => {
  const f = fixture();
  const result = verifyEngineeringReviewBackupForRecovery({
    artifact: f.write.artifact,
    bytes: f.payload,
    trustedKeys: [f.key],
    independentAnchor: f.anchor,
  });
  assert.equal(result.status, 'verified');
  assert.equal(result.valid, true);
  assert.equal(result.recovery?.verifiedEventCount, 1);
  assert.equal(result.recovery?.verifiedCheckpointCount, 1);
});

test('backup recovery rejects altered payload bytes before parsing', () => {
  const f = fixture();
  const altered = new Uint8Array(f.payload);
  altered[altered.length - 2] ^= 1;
  const result = verifyEngineeringReviewBackupForRecovery({
    artifact: f.write.artifact,
    bytes: altered,
    trustedKeys: [f.key],
    independentAnchor: f.anchor,
  });
  assert.equal(result.status, 'invalid-artifact');
  assert.equal(result.valid, false);
});

test('backup recovery rejects a different project or checkpoint anchor', () => {
  const f = fixture();
  const result = verifyEngineeringReviewBackupForRecovery({
    artifact: f.write.artifact,
    bytes: f.payload,
    trustedKeys: [f.key],
    independentAnchor: { ...f.anchor, sequence: 2 },
  });
  assert.equal(result.status, 'anchor-mismatch');
  assert.equal(result.valid, false);
});

test('backup recovery rejects an anchor timestamp that differs from artifact creation time', () => {
  const f = fixture();
  const result = verifyEngineeringReviewBackupForRecovery({
    artifact: f.write.artifact,
    bytes: f.payload,
    trustedKeys: [f.key],
    independentAnchor: { ...f.anchor, updatedAt: '2026-12-28T00:03:00.000Z' },
  });
  assert.equal(result.status, 'anchor-mismatch');
  assert.equal(result.valid, false);
});

test('backup recovery rejects invalid UTF-8 and malformed JSON', () => {
  const f = fixture();
  const invalid = new Uint8Array([0xc3, 0x28]);
  const write = prepareEngineeringReviewBackupArtifact({
    projectId, sequence: 1, checkpointDigest: f.write.artifact.checkpointDigest,
    bytes: invalid, createdAt: '2026-12-28T00:02:00.000Z',
  });
  const invalidResult = verifyEngineeringReviewBackupForRecovery({
    artifact: write.artifact,
    bytes: invalid,
    trustedKeys: [f.key],
    independentAnchor: f.anchor,
  });
  assert.equal(invalidResult.status, 'invalid-json');
  const malformed = new TextEncoder().encode('{not-json');
  const malformedWrite = prepareEngineeringReviewBackupArtifact({
    projectId, sequence: 1, checkpointDigest: f.write.artifact.checkpointDigest,
    bytes: malformed, createdAt: '2026-12-28T00:02:00.000Z',
  });
  const malformedResult = verifyEngineeringReviewBackupForRecovery({
    artifact: malformedWrite.artifact,
    bytes: malformed,
    trustedKeys: [f.key],
    independentAnchor: f.anchor,
  });
  assert.equal(malformedResult.status, 'invalid-json');
});

test('backup recovery rejects unsupported and empty envelope shapes', () => {
  const f = fixture();
  const bytes = new TextEncoder().encode(JSON.stringify({ schemaVersion: 2, events: [], checkpoints: [] }));
  const write = prepareEngineeringReviewBackupArtifact({
    projectId, sequence: 1, checkpointDigest: f.write.artifact.checkpointDigest,
    bytes, createdAt: '2026-12-28T00:02:00.000Z',
  });
  const result = verifyEngineeringReviewBackupForRecovery({
    artifact: write.artifact,
    bytes,
    trustedKeys: [f.key],
    independentAnchor: f.anchor,
  });
  assert.equal(result.status, 'invalid-envelope');
  assert.equal(result.valid, false);
});

test('backup recovery fails closed when checkpoint history is signed by an untrusted key', () => {
  const f = fixture();
  const wrongPair = generateKeyPairSync('ed25519');
  const result = verifyEngineeringReviewBackupForRecovery({
    artifact: f.write.artifact,
    bytes: f.payload,
    trustedKeys: [{
      keyId: f.key.keyId,
      publicKey: wrongPair.publicKey,
      validFrom: '2026-01-01T00:00:00.000Z',
    }],
    independentAnchor: f.anchor,
  });
  assert.equal(result.status, 'recovery-failed');
  assert.equal(result.valid, false);
});
