import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import test from 'node:test';
import {
  signEngineeringReviewAuditCheckpoint,
  verifyEngineeringReviewAuditCheckpoint,
  verifyEngineeringReviewAuditCheckpointWithTrustStore,
} from '../server/engineeringReviewCheckpoint';

const payload = {
  version: 1 as const,
  projectId: '33333333-3333-4333-8333-333333333333',
  sequence: 12,
  chainHeadHash: 'a'.repeat(64),
  issuedAt: '2026-12-28T00:00:00.000Z',
  keyId: 'audit-checkpoint-key-2026-01',
};

test('Ed25519 audit checkpoint verifies with its public key', () => {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const checkpoint = signEngineeringReviewAuditCheckpoint(payload, privateKey);
  assert.equal(verifyEngineeringReviewAuditCheckpoint(checkpoint, publicKey), true);
});

test('audit checkpoint rejects payload tampering and wrong public key', () => {
  const pair = generateKeyPairSync('ed25519');
  const other = generateKeyPairSync('ed25519');
  const checkpoint = signEngineeringReviewAuditCheckpoint(payload, pair.privateKey);
  assert.equal(verifyEngineeringReviewAuditCheckpoint({
    ...checkpoint, chainHeadHash: 'b'.repeat(64),
  }, pair.publicKey), false);
  assert.equal(verifyEngineeringReviewAuditCheckpoint(checkpoint, other.publicKey), false);
  assert.equal(verifyEngineeringReviewAuditCheckpoint({ ...checkpoint, signature: 'AAAA' }, pair.publicKey), false);
});

test('audit checkpoint refuses malformed metadata and non-Ed25519 keys', () => {
  const pair = generateKeyPairSync('ed25519');
  assert.throws(() => signEngineeringReviewAuditCheckpoint({
    ...payload, sequence: 0,
  }, pair.privateKey), /positive safe integer/i);
  assert.equal(verifyEngineeringReviewAuditCheckpoint({
    ...signEngineeringReviewAuditCheckpoint(payload, pair.privateKey),
    issuedAt: 'not-a-time',
  }, pair.publicKey), false);
  const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 });
  assert.throws(() => signEngineeringReviewAuditCheckpoint(payload, rsa.privateKey), /Ed25519/i);
  assert.throws(() => signEngineeringReviewAuditCheckpoint(payload, pair.publicKey), /private key/i);
  const valid = signEngineeringReviewAuditCheckpoint(payload, pair.privateKey);
  assert.equal(verifyEngineeringReviewAuditCheckpoint(valid, pair.privateKey), false);
});

test('trust store verifies only the matching active key and declared validity window', () => {
  const pair = generateKeyPairSync('ed25519');
  const checkpoint = signEngineeringReviewAuditCheckpoint(payload, pair.privateKey);
  const trusted = {
    keyId: payload.keyId,
    publicKey: pair.publicKey,
    validFrom: '2026-01-01T00:00:00.000Z',
    validUntil: '2027-01-01T00:00:00.000Z',
  };
  assert.equal(verifyEngineeringReviewAuditCheckpointWithTrustStore(checkpoint, [trusted]), true);
  assert.equal(verifyEngineeringReviewAuditCheckpointWithTrustStore(checkpoint, [{
    ...trusted, publicKey: pair.privateKey,
  }]), false);
  assert.equal(verifyEngineeringReviewAuditCheckpointWithTrustStore(checkpoint, [{
    ...trusted, validFrom: '2027-01-01T00:00:00.000Z',
  }]), false);
  assert.equal(verifyEngineeringReviewAuditCheckpointWithTrustStore(checkpoint, [{
    ...trusted, revokedAt: '2026-12-01T00:00:00.000Z',
  }]), false);
  assert.equal(verifyEngineeringReviewAuditCheckpointWithTrustStore(checkpoint, [trusted, trusted]), false);
});

test('trust store rejects unknown keys and malformed key records', () => {
  const pair = generateKeyPairSync('ed25519');
  const checkpoint = signEngineeringReviewAuditCheckpoint(payload, pair.privateKey);
  assert.equal(verifyEngineeringReviewAuditCheckpointWithTrustStore(checkpoint, []), false);
  assert.equal(verifyEngineeringReviewAuditCheckpointWithTrustStore(checkpoint, [{
    keyId: payload.keyId, publicKey: pair.publicKey, validFrom: 'invalid',
  }]), false);
});
