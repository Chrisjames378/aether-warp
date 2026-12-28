import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import test from 'node:test';
import { signEngineeringReviewAuditCheckpoint } from '../server/engineeringReviewCheckpoint';
import {
  fingerprintEngineeringReviewCheckpoint,
  verifyEngineeringReviewCheckpointHistory,
} from '../server/engineeringReviewCheckpointHistory';

test('checkpoint history verifies contiguous signatures and an external latest anchor', () => {
  const pair = generateKeyPairSync('ed25519');
  const key = {
    keyId: 'history-key',
    publicKey: pair.publicKey,
    validFrom: '2026-01-01T00:00:00.000Z',
  };
  const first = signEngineeringReviewAuditCheckpoint({
    version: 1,
    projectId: '33333333-3333-4333-8333-333333333333',
    sequence: 1,
    chainHeadHash: 'a'.repeat(64),
    issuedAt: '2026-12-28T00:00:00.000Z',
    keyId: key.keyId,
  }, pair.privateKey);
  const second = signEngineeringReviewAuditCheckpoint({
    ...{
      version: 1 as const,
      projectId: first.projectId,
      sequence: 2,
      chainHeadHash: 'b'.repeat(64),
      issuedAt: '2026-12-28T00:01:00.000Z',
      keyId: key.keyId,
    },
  }, pair.privateKey);
  const anchor = { sequence: 2, checkpointDigest: fingerprintEngineeringReviewCheckpoint(second) };
  const result = verifyEngineeringReviewCheckpointHistory([first, second], [key], anchor);
  assert.equal(result.valid, true);
  assert.equal(result.verifiedCount, 2);
});

test('checkpoint history rejects rollback, gaps, forks and mismatched external anchors', () => {
  const pair = generateKeyPairSync('ed25519');
  const key = { keyId: 'history-key', publicKey: pair.publicKey, validFrom: '2026-01-01T00:00:00.000Z' };
  const base = {
    version: 1 as const,
    projectId: '33333333-3333-4333-8333-333333333333',
    chainHeadHash: 'a'.repeat(64),
    issuedAt: '2026-12-28T00:00:00.000Z',
    keyId: key.keyId,
  };
  const one = signEngineeringReviewAuditCheckpoint({ ...base, sequence: 1 }, pair.privateKey);
  const two = signEngineeringReviewAuditCheckpoint({
    ...base, sequence: 2, chainHeadHash: 'b'.repeat(64), issuedAt: '2026-12-28T00:01:00.000Z',
  }, pair.privateKey);
  const three = signEngineeringReviewAuditCheckpoint({
    ...base, sequence: 3, chainHeadHash: 'c'.repeat(64), issuedAt: '2026-12-28T00:02:00.000Z',
  }, pair.privateKey);

  assert.equal(verifyEngineeringReviewCheckpointHistory([one, three], [key]).valid, false);
  assert.equal(verifyEngineeringReviewCheckpointHistory([one, two], [key], {
    sequence: 3, checkpointDigest: fingerprintEngineeringReviewCheckpoint(three),
  }).valid, false);
  assert.equal(verifyEngineeringReviewCheckpointHistory([two, one], [key]).valid, false);
  assert.equal(verifyEngineeringReviewCheckpointHistory([one, two], [key, key]).valid, false);
});

test('checkpoint history rejects cross-project and backwards-time records', () => {
  const pair = generateKeyPairSync('ed25519');
  const key = { keyId: 'history-key', publicKey: pair.publicKey, validFrom: '2026-01-01T00:00:00.000Z' };
  const first = signEngineeringReviewAuditCheckpoint({
    version: 1, projectId: '33333333-3333-4333-8333-333333333333', sequence: 1,
    chainHeadHash: 'a'.repeat(64), issuedAt: '2026-12-28T00:01:00.000Z', keyId: key.keyId,
  }, pair.privateKey);
  const second = signEngineeringReviewAuditCheckpoint({
    version: 1, projectId: '44444444-4444-4444-8444-444444444444', sequence: 2,
    chainHeadHash: 'b'.repeat(64), issuedAt: '2026-12-28T00:00:00.000Z', keyId: key.keyId,
  }, pair.privateKey);
  const result = verifyEngineeringReviewCheckpointHistory([first, second], [key]);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((error) => error.includes('different project')));
  assert.ok(result.errors.some((error) => error.includes('moved backwards')));
});

test('empty checkpoint history fails closed', () => {
  assert.equal(verifyEngineeringReviewCheckpointHistory([], []).valid, false);
});
