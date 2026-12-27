import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import {
  ENGINEERING_REVIEW_BACKUP_MAX_BYTES,
  prepareEngineeringReviewBackupArtifact,
  publishEngineeringReviewBackup,
  type EngineeringReviewBackupAnchor,
  type EngineeringReviewBackupStore,
} from '../server/engineeringReviewBackupStore';

const projectId = '33333333-3333-4333-8333-333333333333';
const checkpointDigest = 'a'.repeat(64);
const bytes = new TextEncoder().encode('{"schemaVersion":1,"events":[]}');

class MemoryBackupStore implements EngineeringReviewBackupStore {
  readonly objects = new Map<string, Uint8Array>();
  anchor: EngineeringReviewBackupAnchor | null = null;
  failReadback = false;
  forceCasFailure = false;

  async writeImmutableBackup(write: { artifact: { storageKey: string }; bytes: Uint8Array }) {
    const current = this.objects.get(write.artifact.storageKey);
    if (current) {
      if (createHash('sha256').update(current).digest('hex')
        !== createHash('sha256').update(write.bytes).digest('hex')) {
        throw new Error('Immutable key collision.');
      }
      return 'already-exists' as const;
    }
    this.objects.set(write.artifact.storageKey, new Uint8Array(write.bytes));
    return 'created' as const;
  }

  async readBackup(key: string) {
    if (this.failReadback) return null;
    const value = this.objects.get(key);
    return value ? new Uint8Array(value) : null;
  }

  async readAnchor() {
    return this.anchor ? { ...this.anchor } : null;
  }

  async compareAndSetAnchor(
    _projectId: string,
    expected: EngineeringReviewBackupAnchor | null,
    next: EngineeringReviewBackupAnchor,
  ) {
    if (this.forceCasFailure) return false;
    if (JSON.stringify(this.anchor) !== JSON.stringify(expected)) return false;
    this.anchor = { ...next };
    return true;
  }
}

function createWrite(sequence = 1) {
  return prepareEngineeringReviewBackupArtifact({
    projectId,
    sequence,
    checkpointDigest,
    bytes,
    createdAt: '2026-12-28T12:00:00.000Z',
  });
}

test('backup artifact binds project, sequence, checkpoint and exact payload bytes', () => {
  const write = createWrite();
  assert.equal(write.artifact.byteLength, bytes.byteLength);
  assert.equal(write.artifact.payloadSha256, createHash('sha256').update(bytes).digest('hex'));
  assert.match(write.artifact.storageKey, new RegExp(projectId));
  assert.notEqual(write.bytes, bytes);
});

test('backup publication writes and reads immutable bytes before advancing anchor', async () => {
  const store = new MemoryBackupStore();
  const result = await publishEngineeringReviewBackup(store, createWrite());
  assert.equal(result.status, 'published');
  assert.equal(store.objects.size, 1);
  assert.equal(store.anchor?.sequence, 1);
  const retry = await publishEngineeringReviewBackup(store, createWrite());
  assert.equal(retry.status, 'already-published');
});

test('backup publication never advances anchor when readback fails', async () => {
  const store = new MemoryBackupStore();
  store.failReadback = true;
  const result = await publishEngineeringReviewBackup(store, createWrite());
  assert.equal(result.status, 'backup-readback-failed');
  assert.equal(store.anchor, null);
});

test('backup publication leaves an immutable candidate unanchored on compare-and-set conflict', async () => {
  const store = new MemoryBackupStore();
  store.forceCasFailure = true;
  const result = await publishEngineeringReviewBackup(store, createWrite());
  assert.equal(result.status, 'anchor-conflict');
  assert.equal(store.objects.size, 1);
  assert.equal(store.anchor, null);
});

test('backup publication rejects sequence skips and stale sequences', async () => {
  const store = new MemoryBackupStore();
  const skipped = await publishEngineeringReviewBackup(store, createWrite(2));
  assert.equal(skipped.status, 'anchor-conflict');
  await publishEngineeringReviewBackup(store, createWrite(1));
  const stale = await publishEngineeringReviewBackup(store, createWrite(1));
  assert.equal(stale.status, 'already-published');
});

test('backup artifact rejects invalid metadata and oversized payloads', () => {
  assert.throws(() => prepareEngineeringReviewBackupArtifact({
    projectId: 'not-a-uuid', sequence: 1, checkpointDigest, bytes,
    createdAt: '2026-12-28T12:00:00.000Z',
  }), /UUID/i);
  assert.throws(() => prepareEngineeringReviewBackupArtifact({
    projectId, sequence: 0, checkpointDigest, bytes,
    createdAt: '2026-12-28T12:00:00.000Z',
  }), /sequence/i);
  assert.throws(() => prepareEngineeringReviewBackupArtifact({
    projectId, sequence: 1, checkpointDigest: 'bad', bytes,
    createdAt: '2026-12-28T12:00:00.000Z',
  }), /digest/i);
  assert.throws(() => prepareEngineeringReviewBackupArtifact({
    projectId, sequence: 1, checkpointDigest,
    bytes: new Uint8Array(ENGINEERING_REVIEW_BACKUP_MAX_BYTES + 1),
    createdAt: '2026-12-28T12:00:00.000Z',
  }), /25 MiB/i);
});

test('publication rejects a tampered artifact payload before calling storage', async () => {
  const store = new MemoryBackupStore();
  const write = createWrite();
  write.bytes[0] ^= 0xff;
  await assert.rejects(() => publishEngineeringReviewBackup(store, write), /does not match/i);
  assert.equal(store.objects.size, 0);
});
