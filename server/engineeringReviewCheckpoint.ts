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

export interface EngineeringReviewCheckpointTrustedKey {
  keyId: string;
  publicKey: KeyObject;
  validFrom: string;
  validUntil?: string;
  revokedAt?: string;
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

function isUtcTimestamp(value: unknown): value is string {
  return typeof value === 'string'
    && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)
    && !Number.isNaN(Date.parse(value));
}

function validatePayload(payload: CheckpointPayload): void {
  if (payload.version !== 1) throw new Error('Unsupported audit checkpoint version.');
  if (!UUID.test(payload.projectId)) throw new Error('Checkpoint project ID must be a UUID.');
  if (!Number.isSafeInteger(payload.sequence) || payload.sequence < 1) {
    throw new Error('Checkpoint sequence must be a positive safe integer.');
  }
  if (!SHA256.test(payload.chainHeadHash)) throw new Error('Checkpoint chain head must be a SHA-256 digest.');
  if (!isUtcTimestamp(payload.issuedAt)) {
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
  if (privateKey.type !== 'private' || privateKey.asymmetricKeyType !== 'ed25519') throw new Error('Audit checkpoint signing requires an Ed25519 private key.');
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
    if (publicKey.type !== 'public' || publicKey.asymmetricKeyType !== 'ed25519'
      || typeof signature !== 'string' || !/^[A-Za-z0-9+/]{86}==$/.test(signature)) return false;
    const signatureBytes = Buffer.from(signature, 'base64');
    if (signatureBytes.length !== 64 || signatureBytes.toString('base64') !== signature) return false;
    return verify(
      null,
      Buffer.from(canonicalPayload(payload), 'utf8'),
      publicKey,
      signatureBytes,
    );
  } catch {
    return false;
  }
}

/**
 * Resolves a checkpoint's key ID against a caller-managed public-key trust
 * store and enforces the key's declared validity/revocation window.
 * The trust store must be obtained from an independently controlled source.
 */
export function verifyEngineeringReviewAuditCheckpointWithTrustStore(
  checkpoint: EngineeringReviewAuditCheckpoint,
  trustedKeys: EngineeringReviewCheckpointTrustedKey[],
): boolean {
  try {
    const matches = trustedKeys.filter((entry) => entry.keyId === checkpoint.keyId);
    if (matches.length !== 1) return false;
    const entry = matches[0];
    if (entry.publicKey.type !== 'public' || entry.publicKey.asymmetricKeyType !== 'ed25519'
      || !isUtcTimestamp(entry.validFrom)
      || (entry.validUntil !== undefined && !isUtcTimestamp(entry.validUntil))
      || (entry.revokedAt !== undefined && !isUtcTimestamp(entry.revokedAt))) return false;
    const issued = Date.parse(checkpoint.issuedAt);
    if (issued < Date.parse(entry.validFrom)) return false;
    if (entry.validUntil !== undefined && issued >= Date.parse(entry.validUntil)) return false;
    if (entry.revokedAt !== undefined && issued >= Date.parse(entry.revokedAt)) return false;
    return verifyEngineeringReviewAuditCheckpoint(checkpoint, entry.publicKey);
  } catch {
    return false;
  }
}

/**
 * Ed25519 primitives and caller-supplied trust-store validation only.
 * Private-key custody, KMS/HSM integration, trusted timestamps, independent
 * trust-store publication and production wiring remain deployment concerns.
 * A signature authenticates checkpoint bytes; it does not prove evidence true.
 */
