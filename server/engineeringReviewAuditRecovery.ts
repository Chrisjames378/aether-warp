import {
  verifyEngineeringReviewAuditChain,
  type EngineeringReviewAuditEvent,
} from './engineeringReviewAudit';
import {
  type EngineeringReviewAuditCheckpoint,
  type EngineeringReviewCheckpointTrustedKey,
} from './engineeringReviewCheckpoint';
import {
  verifyEngineeringReviewCheckpointHistory,
  type EngineeringReviewCheckpointAnchor,
} from './engineeringReviewCheckpointHistory';

export interface EngineeringReviewAuditRecoveryResult {
  valid: boolean;
  localIntegrityValid: boolean;
  independentlyAnchored: boolean;
  verifiedEventCount: number;
  verifiedCheckpointCount: number;
  errors: string[];
}

/**
 * Recovery preflight for a supplied audit export. It validates the event
 * hash-chain, signed checkpoint history and that the latest checkpoint binds
 * the exact event-chain head. A caller-supplied independent anchor is required
 * before the result can be considered fully valid against rollback.
 *
 * This is a verifier only: it does not fetch backups, restore a database,
 * authenticate storage, or establish trusted time.
 */
export function verifyEngineeringReviewAuditRecovery(
  events: readonly EngineeringReviewAuditEvent[],
  checkpoints: EngineeringReviewAuditCheckpoint[],
  trustedKeys: EngineeringReviewCheckpointTrustedKey[],
  expectedAnchor?: EngineeringReviewCheckpointAnchor,
): EngineeringReviewAuditRecoveryResult {
  const errors: string[] = [];
  if (!Array.isArray(events) || events.length === 0) {
    errors.push('Audit export must contain at least one event.');
  }
  if (!Array.isArray(checkpoints) || checkpoints.length === 0) {
    errors.push('Audit export must contain at least one signed checkpoint.');
  }

  let chainValid = false;
  let verifiedEventCount = 0;
  if (Array.isArray(events) && events.length > 0) {
    try {
      const chain = verifyEngineeringReviewAuditChain(events);
      chainValid = chain.valid;
      verifiedEventCount = chain.verifiedCount;
      errors.push(...chain.errors.map((message) => `Audit chain: ${message}`));
    } catch {
      errors.push('Audit chain contains malformed records and could not be verified.');
    }
  }

  let checkpointHistoryValid = false;
  let verifiedCheckpointCount = 0;
  let latestCheckpoint: EngineeringReviewAuditCheckpoint | undefined;
  if (Array.isArray(checkpoints) && checkpoints.length > 0) {
    try {
      const history = verifyEngineeringReviewCheckpointHistory(
        checkpoints,
        trustedKeys,
        expectedAnchor,
      );
      checkpointHistoryValid = history.valid;
      verifiedCheckpointCount = history.verifiedCount;
      errors.push(...history.errors.map((message) => `Checkpoint history: ${message}`));
      latestCheckpoint = checkpoints[checkpoints.length - 1];
    } catch {
      errors.push('Checkpoint history contains malformed records and could not be verified.');
    }
  }

  if (events.length > 0 && latestCheckpoint) {
    const chainHead = events[events.length - 1]?.eventHash;
    const projectId = events[0]?.projectId;
    if (latestCheckpoint.chainHeadHash !== chainHead) {
      errors.push('Latest signed checkpoint does not bind the supplied audit-chain head.');
    }
    if (latestCheckpoint.projectId !== projectId) {
      errors.push('Latest signed checkpoint belongs to a different project than the audit export.');
    }
  }

  const localIntegrityValid = chainValid && checkpointHistoryValid
    && events.length > 0 && Boolean(latestCheckpoint)
    && !errors.some((message) => message.includes('does not bind')
      || message.includes('different project than'));

  const independentlyAnchored = expectedAnchor !== undefined
    && checkpointHistoryValid
    && localIntegrityValid;

  if (!expectedAnchor) {
    errors.push('Independent latest-checkpoint anchor is required to rule out rollback.');
  }

  return {
    valid: localIntegrityValid && independentlyAnchored && errors.length === 0,
    localIntegrityValid,
    independentlyAnchored,
    verifiedEventCount: localIntegrityValid ? verifiedEventCount : 0,
    verifiedCheckpointCount: checkpointHistoryValid ? verifiedCheckpointCount : 0,
    errors,
  };
}
