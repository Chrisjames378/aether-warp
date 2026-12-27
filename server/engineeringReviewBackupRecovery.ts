import { createHash } from 'node:crypto';
import {
  ENGINEERING_REVIEW_BACKUP_MAX_BYTES,
  type EngineeringReviewBackupAnchor,
  type EngineeringReviewBackupArtifact,
} from './engineeringReviewBackupStore';
import type { EngineeringReviewAuditEvent } from './engineeringReviewAudit';
import type {
  EngineeringReviewAuditCheckpoint,
  EngineeringReviewCheckpointTrustedKey,
} from './engineeringReviewCheckpoint';
import {
  verifyEngineeringReviewAuditRecovery,
  type EngineeringReviewAuditRecoveryResult,
} from './engineeringReviewAuditRecovery';

const SHA256 = /^[a-f0-9]{64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface EngineeringReviewBackupEnvelopeV1 {
  schemaVersion: 1;
  events: EngineeringReviewAuditEvent[];
  checkpoints: EngineeringReviewAuditCheckpoint[];
}

export interface EngineeringReviewBackupRecoveryResult {
  status: 'verified' | 'invalid-artifact' | 'invalid-json' | 'invalid-envelope'
    | 'anchor-mismatch' | 'recovery-failed';
  valid: boolean;
  payloadSha256?: string;
  byteLength: number;
  recovery?: EngineeringReviewAuditRecoveryResult;
  errors: string[];
}

function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function isUtcTimestamp(value: unknown): value is string {
  return typeof value === 'string'
    && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)
    && Number.isFinite(Date.parse(value));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}

function validateArtifact(artifact: EngineeringReviewBackupArtifact, bytes: Uint8Array): string[] {
  const errors: string[] = [];
  if (!isRecord(artifact)) return ['Backup artifact metadata must be a plain object.'];
  if (artifact.schemaVersion !== 1) errors.push('Unsupported backup artifact schema version.');
  if (typeof artifact.projectId !== 'string' || !UUID.test(artifact.projectId)) {
    errors.push('Backup artifact project ID must be a UUID.');
  }
  if (!Number.isSafeInteger(artifact.sequence) || artifact.sequence < 1) {
    errors.push('Backup artifact sequence must be a positive safe integer.');
  }
  if (typeof artifact.checkpointDigest !== 'string' || !SHA256.test(artifact.checkpointDigest)) {
    errors.push('Backup checkpoint digest must be SHA-256.');
  }
  if (typeof artifact.payloadSha256 !== 'string' || !SHA256.test(artifact.payloadSha256)
    || artifact.payloadSha256 !== sha256(bytes)) {
    errors.push('Backup payload SHA-256 does not match the supplied bytes.');
  }
  if (artifact.byteLength !== bytes.byteLength) errors.push('Backup byte length does not match the supplied bytes.');
  if (!isUtcTimestamp(artifact.createdAt)) errors.push('Backup creation time is invalid.');
  if (typeof artifact.storageKey !== 'string'
    || artifact.storageKey !== `engineering-review/${artifact.projectId}/${String(artifact.sequence).padStart(12, '0')}-${artifact.checkpointDigest}-${artifact.payloadSha256}.json`) {
    errors.push('Backup storage key does not match its project, sequence and digests.');
  }
  return errors;
}

/**
 * Bounded, read-only restore preflight. It verifies the exact artifact bytes,
 * parses the versioned export, checks its project/sequence against a separately
 * supplied anchor, then verifies the signed checkpoint history and audit chain.
 * It never writes storage or restores application/database state.
 */
export function verifyEngineeringReviewBackupForRecovery(input: {
  artifact: EngineeringReviewBackupArtifact;
  bytes: Uint8Array;
  trustedKeys: EngineeringReviewCheckpointTrustedKey[];
  independentAnchor: EngineeringReviewBackupAnchor;
}): EngineeringReviewBackupRecoveryResult {
  const bytes = input?.bytes;
  const byteLength = bytes instanceof Uint8Array ? bytes.byteLength : 0;
  if (!(bytes instanceof Uint8Array) || byteLength === 0
    || byteLength > ENGINEERING_REVIEW_BACKUP_MAX_BYTES) {
    return {
      status: 'invalid-artifact', valid: false, byteLength,
      errors: ['Backup payload must be non-empty and no larger than 25 MiB.'],
    };
  }

  const artifactErrors = validateArtifact(input.artifact, bytes);
  if (artifactErrors.length > 0) {
    return { status: 'invalid-artifact', valid: false, byteLength, errors: artifactErrors };
  }

  const anchor = input.independentAnchor;
  if (!isRecord(anchor)
    || anchor.projectId !== input.artifact.projectId
    || anchor.sequence !== input.artifact.sequence
    || anchor.checkpointDigest !== input.artifact.checkpointDigest
    || anchor.updatedAt !== input.artifact.createdAt
    || !isUtcTimestamp(anchor.updatedAt)) {
    return {
      status: 'anchor-mismatch', valid: false, byteLength,
      payloadSha256: input.artifact.payloadSha256,
      errors: ['Backup metadata does not match the separately supplied project anchor.'],
    };
  }

  let parsed: unknown;
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    parsed = JSON.parse(text) as unknown;
  } catch {
    return {
      status: 'invalid-json', valid: false, byteLength,
      payloadSha256: input.artifact.payloadSha256,
      errors: ['Backup payload is not valid UTF-8 JSON.'],
    };
  }

  if (!isRecord(parsed) || parsed.schemaVersion !== 1
    || !Array.isArray(parsed.events) || !Array.isArray(parsed.checkpoints)
    || parsed.events.length === 0 || parsed.checkpoints.length === 0) {
    return {
      status: 'invalid-envelope', valid: false, byteLength,
      payloadSha256: input.artifact.payloadSha256,
      errors: ['Backup envelope must contain schemaVersion 1 and non-empty events and checkpoints arrays.'],
    };
  }

  const events = parsed.events as EngineeringReviewAuditEvent[];
  const checkpoints = parsed.checkpoints as EngineeringReviewAuditCheckpoint[];
  const eventProjectId = isRecord(events[0]) ? events[0].projectId : undefined;
  const checkpoint = checkpoints[checkpoints.length - 1];
  if (eventProjectId !== input.artifact.projectId
    || !isRecord(checkpoint)
    || checkpoint.projectId !== input.artifact.projectId
    || checkpoint.sequence !== input.artifact.sequence) {
    return {
      status: 'anchor-mismatch', valid: false, byteLength,
      payloadSha256: input.artifact.payloadSha256,
      errors: ['Backup event/checkpoint project or latest sequence does not match the artifact metadata.'],
    };
  }

  try {
    const recovery = verifyEngineeringReviewAuditRecovery(
      events,
      checkpoints,
      input.trustedKeys,
      {
        sequence: anchor.sequence,
        checkpointDigest: anchor.checkpointDigest,
      },
    );
    return {
      status: recovery.valid ? 'verified' : 'recovery-failed',
      valid: recovery.valid,
      byteLength,
      payloadSha256: input.artifact.payloadSha256,
      recovery,
      errors: recovery.errors,
    };
  } catch {
    return {
      status: 'recovery-failed', valid: false, byteLength,
      payloadSha256: input.artifact.payloadSha256,
      errors: ['Backup contains malformed audit or checkpoint records and could not be verified.'],
    };
  }
}
