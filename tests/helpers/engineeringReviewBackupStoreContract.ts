import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  prepareEngineeringReviewBackupArtifact,
  type EngineeringReviewBackupAnchor,
  type EngineeringReviewBackupStore,
} from '../../server/engineeringReviewBackupStore';

const PROJECT_A = '33333333-3333-4333-8333-333333333333';
const PROJECT_B = '44444444-4444-4444-8444-444444444444';
const DIGEST_A = 'a'.repeat(64);
const DIGEST_B = 'b'.repeat(64);
const TIME = '2026-12-28T12:00:00.000Z';

function writeFor(projectId: string, sequence: number, payload: string, digest: string) {
  return prepareEngineeringReviewBackupArtifact({
    projectId,
    sequence,
    checkpointDigest: digest,
    bytes: new TextEncoder().encode(payload),
    createdAt: TIME,
  });
}

/**
 * Reusable provider-adapter contract assertions. Run this against every real
 * adapter implementation before enabling it; the in-memory implementation is
 * only a local reference and cannot prove remote durability or IAM controls.
 */
export async function assertEngineeringReviewBackupStoreContract(
  createStore: () => EngineeringReviewBackupStore,
): Promise<void> {
  const store = createStore();
  const a = writeFor(PROJECT_A, 1, 'project-a-backup', DIGEST_A);
  const b = writeFor(PROJECT_B, 1, 'project-b-backup', DIGEST_B);

  assert.equal(await store.readAnchor(PROJECT_A), null);
  assert.equal(await store.readAnchor(PROJECT_B), null);

  assert.equal(await store.writeImmutableBackup(a), 'created');
  assert.equal(await store.writeImmutableBackup(b), 'created');
  const readA = await store.readBackup(a.artifact.storageKey);
  const readB = await store.readBackup(b.artifact.storageKey);
  assert.deepEqual(readA, a.bytes);
  assert.deepEqual(readB, b.bytes);
  assert.notDeepEqual(readA, readB);

  const conflictingBytes = new TextEncoder().encode('different-content-at-same-key');
  await assert.rejects(
    () => store.writeImmutableBackup({ ...a, bytes: conflictingBytes }),
    /immutable|collision|different|conflict/i,
  );

  const anchorA: EngineeringReviewBackupAnchor = {
    projectId: PROJECT_A, sequence: 1, checkpointDigest: DIGEST_A, updatedAt: TIME,
  };
  const anchorB: EngineeringReviewBackupAnchor = {
    projectId: PROJECT_B, sequence: 1, checkpointDigest: DIGEST_B, updatedAt: TIME,
  };
  assert.equal(await store.compareAndSetAnchor(PROJECT_A, null, anchorA), true);
  assert.equal(await store.compareAndSetAnchor(PROJECT_B, null, anchorB), true);
  assert.deepEqual(await store.readAnchor(PROJECT_A), anchorA);
  assert.deepEqual(await store.readAnchor(PROJECT_B), anchorB);

  const wrongProject = { ...anchorA, projectId: PROJECT_B, sequence: 2 };
  assert.equal(await store.compareAndSetAnchor(PROJECT_A, anchorA, wrongProject), false);
  assert.deepEqual(await store.readAnchor(PROJECT_A), anchorA);
  assert.deepEqual(await store.readAnchor(PROJECT_B), anchorB);

  const nextA: EngineeringReviewBackupAnchor = {
    projectId: PROJECT_A, sequence: 2, checkpointDigest: 'c'.repeat(64),
    updatedAt: '2026-12-28T12:01:00.000Z',
  };
  const nextA2: EngineeringReviewBackupAnchor = {
    ...nextA, checkpointDigest: 'd'.repeat(64),
  };
  const race = await Promise.all([
    store.compareAndSetAnchor(PROJECT_A, anchorA, nextA),
    store.compareAndSetAnchor(PROJECT_A, anchorA, nextA2),
  ]);
  assert.equal(race.filter(Boolean).length, 1, 'exactly one concurrent compare-and-set must win');
  const observed = await store.readAnchor(PROJECT_A);
  assert.ok(observed);
  assert.ok(
    observed.checkpointDigest === nextA.checkpointDigest
      || observed.checkpointDigest === nextA2.checkpointDigest,
  );
  assert.equal(observed.sequence, 2);
  assert.equal(observed.updatedAt, '2026-12-28T12:01:00.000Z');

  const hash = (value: Uint8Array) => createHash('sha256').update(value).digest('hex');
  assert.equal(hash(readA!), a.artifact.payloadSha256);
  assert.equal(hash(readB!), b.artifact.payloadSha256);
}
