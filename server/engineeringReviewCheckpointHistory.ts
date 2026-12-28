import { createHash } from 'node:crypto';
import {
  verifyEngineeringReviewAuditCheckpointWithTrustStore,
  type EngineeringReviewAuditCheckpoint,
  type EngineeringReviewCheckpointTrustedKey,
} from './engineeringReviewCheckpoint';

export interface EngineeringReviewCheckpointAnchor {
  sequence: number;
  checkpointDigest: string;
}

export interface EngineeringReviewCheckpointHistoryResult {
  valid: boolean;
  verifiedCount: number;
  errors: string[];
  latest?: EngineeringReviewCheckpointAnchor;
}

const SHA256 = /^[a-f0-9]{64}$/;

export function fingerprintEngineeringReviewCheckpoint(
  checkpoint: EngineeringReviewAuditCheckpoint,
): string {
  return createHash('sha256')
    .update(JSON.stringify({
      version: checkpoint.version,
      projectId: checkpoint.projectId,
      sequence: checkpoint.sequence,
      chainHeadHash: checkpoint.chainHeadHash,
      issuedAt: checkpoint.issuedAt,
      keyId: checkpoint.keyId,
      signature: checkpoint.signature,
    }), 'utf8')
    .digest('hex');
}

/**
 * Verifies a supplied checkpoint history and, when provided, pins its latest
 * entry to an independently stored anchor. A local, unanchored list cannot
 * prove that older entries have not been removed or replaced wholesale.
 */
export function verifyEngineeringReviewCheckpointHistory(
  checkpoints: EngineeringReviewAuditCheckpoint[],
  trustedKeys: EngineeringReviewCheckpointTrustedKey[],
  expectedAnchor?: EngineeringReviewCheckpointAnchor,
): EngineeringReviewCheckpointHistoryResult {
  const errors: string[] = [];
  if (!Array.isArray(checkpoints) || checkpoints.length === 0) {
    return { valid: false, verifiedCount: 0, errors: ['Checkpoint history must not be empty.'] };
  }

  const projectId = checkpoints[0]?.projectId;
  let previousSequence = 0;
  let previousIssuedAt = Number.NEGATIVE_INFINITY;
  let verifiedCount = 0;

  checkpoints.forEach((checkpoint, index) => {
    if (checkpoint.projectId !== projectId) {
      errors.push(`Checkpoint ${index} belongs to a different project.`);
    }
    if (checkpoint.sequence !== previousSequence + 1) {
      errors.push(`Checkpoint ${index} sequence is not contiguous.`);
    }
    const issuedAt = Date.parse(checkpoint.issuedAt);
    if (!Number.isFinite(issuedAt) || issuedAt < previousIssuedAt) {
      errors.push(`Checkpoint ${index} issue time moved backwards or is invalid.`);
    }
    if (!verifyEngineeringReviewAuditCheckpointWithTrustStore(checkpoint, trustedKeys)) {
      errors.push(`Checkpoint ${index} signature or signing-key trust validation failed.`);
    } else {
      verifiedCount += 1;
    }
    previousSequence = checkpoint.sequence;
    previousIssuedAt = issuedAt;
  });

  const last = checkpoints[checkpoints.length - 1];
  const latest = last ? {
    sequence: last.sequence,
    checkpointDigest: fingerprintEngineeringReviewCheckpoint(last),
  } : undefined;

  if (expectedAnchor) {
    if (!Number.isSafeInteger(expectedAnchor.sequence) || expectedAnchor.sequence < 1
      || !SHA256.test(expectedAnchor.checkpointDigest)) {
      errors.push('Expected checkpoint anchor is malformed.');
    } else if (!latest || latest.sequence !== expectedAnchor.sequence
      || latest.checkpointDigest !== expectedAnchor.checkpointDigest) {
      errors.push('Checkpoint history does not match the independently stored latest anchor.');
    }
  }

  return {
    valid: errors.length === 0 && verifiedCount === checkpoints.length,
    verifiedCount: errors.length === 0 ? verifiedCount : 0,
    errors,
    ...(latest ? { latest } : {}),
  };
}
