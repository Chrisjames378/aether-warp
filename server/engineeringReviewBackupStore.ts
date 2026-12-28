import { createHash } from 'node:crypto';

const SHA256 = /^[a-f0-9]{64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const ENGINEERING_REVIEW_BACKUP_MAX_BYTES = 25 * 1024 * 1024;

export interface EngineeringReviewBackupAnchor {
  projectId: string;
  sequence: number;
  checkpointDigest: string;
  updatedAt: string;
}

export interface EngineeringReviewBackupArtifact {
  schemaVersion: 1;
  projectId: string;
  sequence: number;
  checkpointDigest: string;
  payloadSha256: string;
  byteLength: number;
  createdAt: string;
  storageKey: string;
}

export interface EngineeringReviewBackupWrite {
  artifact: EngineeringReviewBackupArtifact;
  bytes: Uint8Array;
}

export interface EngineeringReviewBackupStore {
  /** Must be immutable: an existing key with different bytes must be rejected. */
  writeImmutableBackup(write: EngineeringReviewBackupWrite): Promise<'created' | 'already-exists'>;
  readBackup(storageKey: string): Promise<Uint8Array | null>;
  readAnchor(projectId: string): Promise<EngineeringReviewBackupAnchor | null>;
  /** Atomic compare-and-set. Null means the anchor must not yet exist. */
  compareAndSetAnchor(
    projectId: string,
    expected: EngineeringReviewBackupAnchor | null,
    next: EngineeringReviewBackupAnchor,
  ): Promise<boolean>;
}

export interface EngineeringReviewBackupPublishResult {
  status: 'published' | 'already-published' | 'anchor-conflict' | 'backup-readback-failed';
  artifact: EngineeringReviewBackupArtifact;
  anchor: EngineeringReviewBackupAnchor | null;
}

function digest(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function isUtcTimestamp(value: unknown): value is string {
  return typeof value === 'string'
    && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)
    && Number.isFinite(Date.parse(value));
}

function sameAnchor(
  left: EngineeringReviewBackupAnchor | null,
  right: EngineeringReviewBackupAnchor,
): boolean {
  return left !== null
    && left.projectId === right.projectId
    && left.sequence === right.sequence
    && left.checkpointDigest === right.checkpointDigest
    && left.updatedAt === right.updatedAt;
}

function sameBytes(left: Uint8Array, right: Uint8Array): boolean {
  return left.byteLength === right.byteLength && digest(left) === digest(right);
}

/**
 * Builds deterministic immutable backup metadata. The caller must provide
 * bytes from a previously verified audit export; this helper does not verify
 * signatures or evidence truth.
 */
export function prepareEngineeringReviewBackupArtifact(input: {
  projectId: string;
  sequence: number;
  checkpointDigest: string;
  bytes: Uint8Array;
  createdAt: string;
}): EngineeringReviewBackupWrite {
  if (!UUID.test(input.projectId)) throw new Error('Backup project ID must be a UUID.');
  if (!Number.isSafeInteger(input.sequence) || input.sequence < 1) {
    throw new Error('Backup sequence must be a positive safe integer.');
  }
  if (!SHA256.test(input.checkpointDigest)) throw new Error('Backup checkpoint digest must be SHA-256.');
  if (!(input.bytes instanceof Uint8Array) || input.bytes.byteLength === 0
    || input.bytes.byteLength > ENGINEERING_REVIEW_BACKUP_MAX_BYTES) {
    throw new Error('Backup payload must be non-empty and no larger than 25 MiB.');
  }
  if (!isUtcTimestamp(input.createdAt)) throw new Error('Backup creation time must be valid UTC ISO-8601.');
  const payloadSha256 = digest(input.bytes);
  const storageKey = `engineering-review/${input.projectId}/${String(input.sequence).padStart(12, '0')}-${input.checkpointDigest}-${payloadSha256}.json`;
  return {
    artifact: {
      schemaVersion: 1,
      projectId: input.projectId,
      sequence: input.sequence,
      checkpointDigest: input.checkpointDigest,
      payloadSha256,
      byteLength: input.bytes.byteLength,
      createdAt: input.createdAt,
      storageKey,
    },
    bytes: new Uint8Array(input.bytes),
  };
}

/**
 * Publishes immutable bytes before atomically advancing the independent
 * project anchor. If compare-and-set loses a race, the immutable object remains
 * as an unanchored candidate and must not be treated as the latest backup.
 *
 * Storage adapter implementations must provide durable read-after-write and
 * truly atomic compare-and-set semantics. No provider is wired here.
 */
export async function publishEngineeringReviewBackup(
  store: EngineeringReviewBackupStore,
  write: EngineeringReviewBackupWrite,
): Promise<EngineeringReviewBackupPublishResult> {
  const { artifact, bytes } = write;
  if (!UUID.test(artifact.projectId)
    || !Number.isSafeInteger(artifact.sequence) || artifact.sequence < 1
    || !SHA256.test(artifact.checkpointDigest)
    || !SHA256.test(artifact.payloadSha256)
    || artifact.byteLength !== bytes.byteLength
    || artifact.payloadSha256 !== digest(bytes)
    || !isUtcTimestamp(artifact.createdAt)
    || artifact.storageKey !== `engineering-review/${artifact.projectId}/${String(artifact.sequence).padStart(12, '0')}-${artifact.checkpointDigest}-${artifact.payloadSha256}.json`) {
    throw new Error('Backup artifact metadata does not match its payload.');
  }

  const current = await store.readAnchor(artifact.projectId);
  const next: EngineeringReviewBackupAnchor = {
    projectId: artifact.projectId,
    sequence: artifact.sequence,
    checkpointDigest: artifact.checkpointDigest,
    updatedAt: artifact.createdAt,
  };

  if (sameAnchor(current, next)) {
    const existing = await store.readBackup(artifact.storageKey);
    if (existing && sameBytes(existing, bytes)) {
      return { status: 'already-published', artifact, anchor: current };
    }
    return { status: 'backup-readback-failed', artifact, anchor: current };
  }

  const expectedSequence = current ? current.sequence + 1 : 1;
  if (!Number.isSafeInteger(expectedSequence) || artifact.sequence !== expectedSequence) {
    return { status: 'anchor-conflict', artifact, anchor: current };
  }

  await store.writeImmutableBackup(write);
  const readback = await store.readBackup(artifact.storageKey);
  if (!readback || !sameBytes(readback, bytes)) {
    return { status: 'backup-readback-failed', artifact, anchor: current };
  }

  const advanced = await store.compareAndSetAnchor(artifact.projectId, current, next);
  if (advanced) return { status: 'published', artifact, anchor: next };

  const observed = await store.readAnchor(artifact.projectId);
  if (sameAnchor(observed, next)) {
    return { status: 'already-published', artifact, anchor: observed };
  }
  return { status: 'anchor-conflict', artifact, anchor: observed };
}
