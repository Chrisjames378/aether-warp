import assert from 'node:assert/strict';
import test from 'node:test';
import {
  planEngineeringReviewBackupRestoreRehearsal,
} from '../server/engineeringReviewRestoreRehearsal';
import type { EngineeringReviewBackupArtifact } from '../server/engineeringReviewBackupStore';
import type { EngineeringReviewBackupRecoveryResult } from '../server/engineeringReviewBackupRecovery';

const artifact: EngineeringReviewBackupArtifact = {
  schemaVersion: 1,
  projectId: '33333333-3333-4333-8333-333333333333',
  sequence: 7,
  checkpointDigest: 'a'.repeat(64),
  payloadSha256: 'b'.repeat(64),
  byteLength: 512,
  createdAt: '2026-12-28T00:02:00.000Z',
  storageKey: 'engineering-review/33333333-3333-4333-8333-333333333333/000000000007-'
    + 'a'.repeat(64) + '-' + 'b'.repeat(64) + '.json',
};
const recovery: EngineeringReviewBackupRecoveryResult = {
  status: 'verified',
  valid: true,
  payloadSha256: artifact.payloadSha256,
  byteLength: artifact.byteLength,
  errors: [],
};
const anchor = {
  projectId: artifact.projectId,
  sequence: artifact.sequence,
  checkpointDigest: artifact.checkpointDigest,
  updatedAt: artifact.createdAt,
};

function input(overrides: Record<string, unknown> = {}) {
  return {
    artifact,
    recovery,
    destination: {
      projectId: artifact.projectId,
      environment: 'isolated-nonproduction' as const,
      state: 'empty' as const,
    },
    mode: 'isolated-rehearsal' as const,
    operatorConfirmed: true,
    ...overrides,
  };
}

test('plans isolated rehearsal for a verified backup and empty isolated destination', () => {
  const result = planEngineeringReviewBackupRestoreRehearsal(input());
  assert.equal(result.status, 'ready-for-isolated-rehearsal');
  assert.equal(result.execution, 'plan-only');
  assert.equal(result.mayWriteApplicationData, false);
  assert.equal(result.mayOverwriteExistingData, false);
  assert.equal(result.steps.length, 5);
  assert.deepEqual(result.errors, []);
});

test('allows an exact matching anchor as an idempotent rehearsal target', () => {
  const result = planEngineeringReviewBackupRestoreRehearsal(input({
    destination: {
      projectId: artifact.projectId,
      environment: 'isolated-nonproduction',
      state: 'matching-anchor',
      anchor,
    },
  }));
  assert.equal(result.status, 'ready-for-isolated-rehearsal');
});

test('blocks unverified recovery', () => {
  const result = planEngineeringReviewBackupRestoreRehearsal(input({
    recovery: { ...recovery, status: 'recovery-failed', valid: false },
  }));
  assert.equal(result.status, 'blocked');
  assert.equal(result.steps.length, 0);
});

test('blocks recovery metadata that does not match the artifact', () => {
  const result = planEngineeringReviewBackupRestoreRehearsal(input({
    recovery: { ...recovery, payloadSha256: 'c'.repeat(64) },
  }));
  assert.equal(result.status, 'blocked');
});

test('requires explicit operator confirmation', () => {
  const result = planEngineeringReviewBackupRestoreRehearsal(input({ operatorConfirmed: false }));
  assert.equal(result.status, 'blocked');
});

test('rejects production and unknown destination environments', () => {
  for (const environment of ['production', 'unknown']) {
    const result = planEngineeringReviewBackupRestoreRehearsal(input({
      destination: {
        projectId: artifact.projectId,
        environment,
        state: 'empty',
      },
    }));
    assert.equal(result.status, 'blocked');
  }
});

test('rejects a destination belonging to another project', () => {
  const result = planEngineeringReviewBackupRestoreRehearsal(input({
    destination: {
      projectId: '44444444-4444-4444-8444-444444444444',
      environment: 'isolated-nonproduction',
      state: 'empty',
    },
  }));
  assert.equal(result.status, 'blocked');
});

test('rejects occupied and unknown destination states', () => {
  for (const state of ['occupied', 'unknown']) {
    const result = planEngineeringReviewBackupRestoreRehearsal(input({
      destination: {
        projectId: artifact.projectId,
        environment: 'isolated-nonproduction',
        state,
      },
    }));
    assert.equal(result.status, 'blocked');
  }
});

test('rejects a matching-anchor claim unless every anchor field matches', () => {
  const result = planEngineeringReviewBackupRestoreRehearsal(input({
    destination: {
      projectId: artifact.projectId,
      environment: 'isolated-nonproduction',
      state: 'matching-anchor',
      anchor: { ...anchor, updatedAt: '2026-12-28T00:03:00.000Z' },
    },
  }));
  assert.equal(result.status, 'blocked');
});

test('rejects an anchor attached to a destination declared empty', () => {
  const result = planEngineeringReviewBackupRestoreRehearsal(input({
    destination: {
      projectId: artifact.projectId,
      environment: 'isolated-nonproduction',
      state: 'empty',
      anchor,
    },
  }));
  assert.equal(result.status, 'blocked');
});
