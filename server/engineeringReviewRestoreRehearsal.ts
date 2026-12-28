import type { EngineeringReviewBackupAnchor, EngineeringReviewBackupArtifact } from './engineeringReviewBackupStore';
import type { EngineeringReviewBackupRecoveryResult } from './engineeringReviewBackupRecovery';

export type EngineeringReviewRestoreDestinationState =
  | 'empty'
  | 'matching-anchor'
  | 'occupied'
  | 'unknown';

export interface EngineeringReviewRestoreRehearsalStep {
  id: 'confirm-isolation' | 'confirm-target-state' | 'stage-disposable-copy'
    | 'verify-readback' | 'independent-review';
  instruction: string;
  requiredEvidence: string;
}

export interface EngineeringReviewRestoreRehearsalPlan {
  status: 'ready-for-isolated-rehearsal' | 'blocked';
  execution: 'plan-only';
  mayWriteApplicationData: false;
  mayOverwriteExistingData: false;
  destinationState: EngineeringReviewRestoreDestinationState;
  steps: EngineeringReviewRestoreRehearsalStep[];
  errors: string[];
}

function sameAnchor(
  actual: EngineeringReviewBackupAnchor | null | undefined,
  artifact: EngineeringReviewBackupArtifact,
): boolean {
  return actual !== null && actual !== undefined
    && actual.projectId === artifact.projectId
    && actual.sequence === artifact.sequence
    && actual.checkpointDigest === artifact.checkpointDigest
    && actual.updatedAt === artifact.createdAt;
}

/**
 * Produces a manual, non-executing rehearsal plan. It never writes, deletes,
 * imports, or mutates application data. A ready result is not production
 * restore authorization and does not establish that a provider is available.
 */
export function planEngineeringReviewBackupRestoreRehearsal(input: {
  artifact: EngineeringReviewBackupArtifact;
  recovery: EngineeringReviewBackupRecoveryResult;
  destination: {
    projectId: string;
    environment: 'isolated-nonproduction' | 'production' | 'unknown';
    state: EngineeringReviewRestoreDestinationState;
    anchor?: EngineeringReviewBackupAnchor | null;
  };
  mode: 'isolated-rehearsal';
  operatorConfirmed: boolean;
}): EngineeringReviewRestoreRehearsalPlan {
  const errors: string[] = [];
  const artifact = input?.artifact;
  const recovery = input?.recovery;
  const destination = input?.destination;

  if (input?.mode !== 'isolated-rehearsal') {
    errors.push('Only isolated rehearsal mode is permitted.');
  }
  if (input?.operatorConfirmed !== true) {
    errors.push('Explicit operator confirmation is required.');
  }
  if (!recovery || recovery.valid !== true || recovery.status !== 'verified') {
    errors.push('Backup recovery verification must succeed before a rehearsal can be planned.');
  }
  if (!artifact || !recovery || recovery.payloadSha256 !== artifact.payloadSha256
    || recovery.byteLength !== artifact.byteLength) {
    errors.push('Verified recovery metadata must match the exact backup artifact.');
  }
  if (!destination || destination.environment !== 'isolated-nonproduction') {
    errors.push('The destination must be explicitly identified as isolated non-production.');
  }
  if (!artifact || !destination || destination.projectId !== artifact.projectId) {
    errors.push('Backup and destination project IDs must match exactly.');
  }
  if (destination?.state === 'occupied' || destination?.state === 'unknown') {
    errors.push('Destination state is occupied or unknown; overwrite is prohibited.');
  } else if (destination?.state === 'matching-anchor'
    && (!artifact || !sameAnchor(destination.anchor, artifact))) {
    errors.push('Destination anchor does not exactly match the verified backup checkpoint.');
  } else if (destination?.state === 'empty' && destination.anchor != null) {
    errors.push('An empty destination must not already contain an anchor.');
  } else if (destination?.state !== 'empty' && destination?.state !== 'matching-anchor') {
    errors.push('Destination must be empty or have the exact matching checkpoint anchor.');
  }

  const steps: EngineeringReviewRestoreRehearsalStep[] = errors.length > 0 ? [] : [
    {
      id: 'confirm-isolation',
      instruction: 'Have an operator independently confirm this is a disposable, isolated non-production environment.',
      requiredEvidence: 'Environment identity and isolation controls recorded by the operator.',
    },
    {
      id: 'confirm-target-state',
      instruction: 'Re-check that the target is empty, or already anchored to this exact project, sequence, digest and timestamp.',
      requiredEvidence: 'Fresh destination inventory and anchor read-back.',
    },
    {
      id: 'stage-disposable-copy',
      instruction: 'If a rehearsal import is performed later, use a disposable copy only; never point it at production or overwrite existing records.',
      requiredEvidence: 'Disposable-copy identifier and pre-import snapshot reference.',
    },
    {
      id: 'verify-readback',
      instruction: 'After any separately authorised rehearsal import, export the result again and compare project scope, event chain, checkpoint fingerprints and payload hashes.',
      requiredEvidence: 'Post-import export, verifier result and exact hash comparison.',
    },
    {
      id: 'independent-review',
      instruction: 'Obtain independent human review of discrepancies and record the rehearsal outcome; do not infer engineering approval.',
      requiredEvidence: 'Reviewer identities, findings, limitations and disposition.',
    },
  ];

  return {
    status: errors.length === 0 ? 'ready-for-isolated-rehearsal' : 'blocked',
    execution: 'plan-only',
    mayWriteApplicationData: false,
    mayOverwriteExistingData: false,
    destinationState: destination?.state ?? 'unknown',
    steps,
    errors,
  };
}
