import { sign, verify, type KeyObject } from 'node:crypto';

const SHA256 = /^[a-f0-9]{64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface EngineeringReviewAuditCheckpoint {
  version: 1;
  projectId: string;
  sequence: number;
  chainHeadHash: string;
  issuedAt: string;
  keyId: string;
  signature: string;
}

type CheckpointPayload = Omit<EngineeringReviewAuditCheckpoint, 'signature'>;

function canonicalPayload(payload: CheckpointPayload): string {
  return JSON.stringify({
    version: payload.version,
    projectId: payload.projectId,
    sequence: payload.sequence,
    chainHeadHash: payload.chainHeadHash,
    issuedAt: payload.issuedAt,
    keyId: payload.keyId,
  });
}

function validatePayload(payload: CheckpointPayload): void {
  if (payload.version !== 1) throw new Error('Unsupported audit checkpoint version.');
  if (!UUID.test(payload.projectId)) throw new Error('Checkpoint project ID must be a UUID.');
  if (!Number.isSafeInteger(payload.sequence) || payload.sequence < 1) {
    throw new Error('Checkpoint sequence must be a positive safe integer.');
  }
  if (!SHA256.test(payload.chainHeadHash)) throw new Error('Checkpoint chain head must be a SHA-256 digest.');
  if (typeof payload.issuedAt !== 'string'
    || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(payload.issuedAt)
    || Number.isNaN(Date.parse(payload.issuedAt))) {
    throw new Error('Checkpoint issue time must be a valid UTC ISO-8601 timestamp.');
  }
  if (typeof payload.keyId !== 'string' || !/^[A-Za-z0-9._:-]{1,128}$/.test(payload.keyId)) {
    throw new Error('Checkpoint key ID is invalid.');
  }
}

export function signEngineeringReviewAuditCheckpoint(
  payload: CheckpointPayload,
  privateKey: KeyObject,
): EngineeringReviewAuditCheckpoint {
  validatePayload(payload);
  if (privateKey.asymmetricKeyType !== 'ed25519') throw new Error('Audit checkpoint signing requires an Ed25519 private key.');
  const signature = sign(null, Buffer.from(canonicalPayload(payload), 'utf8'), privateKey).toString('base64');
  return { ...payload, signature };
}

export function verifyEngineeringReviewAuditCheckpoint(
  checkpoint: EngineeringReviewAuditCheckpoint,
  publicKey: KeyObject,
): boolean {
  try {
    const { signature, ...payload } = checkpoint;
    validatePayload(payload);
    if (publicKey.asymmetricKeyType !== 'ed25519' || typeof signature !== 'string'
      || !/^[A-Za-z0-9+/]+={0,2}$/.test(signature)) return false;
    return verify(
      null,
      Buffer.from(canonicalPayload(payload), 'utf8'),
      publicKey,
      Buffer.from(signature, 'base64'),
    );
  } catch {
    return false;
  }
}

/**
 * Ed25519 checkpoint primitives only. Private-key custody, rotation, external
 * timestamping, independent storage, and publication are deployment concerns.
 * A signature authenticates a checkpoint; it does not prove source evidence true.
 */
