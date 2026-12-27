import { createHash } from 'node:crypto';
import type { IndependentReviewRecord } from '../src/shared/engineeringRequirements';

export const GENESIS_REVIEW_AUDIT_HASH = '0'.repeat(64);
const SHA256 = /^[a-f0-9]{64}$/;

export interface EngineeringReviewAuditEvent {
  eventId: string;
  projectId: string;
  review: IndependentReviewRecord;
  actorIds: readonly [string, string];
  occurredAt: string;
  idempotencyKey: string;
  previousHash: string;
  eventHash: string;
}

export type ReviewAuditEventInput = Omit<EngineeringReviewAuditEvent, 'previousHash' | 'eventHash'>;

function isUuid(value: unknown): value is string {
  return typeof value === 'string'
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function stableJson(value: unknown): string {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    const encoded = JSON.stringify(value);
    if (encoded === undefined) throw new Error('Audit payload contains an unsupported value.');
    return encoded;
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('Audit payload contains a non-finite number.');
    const encoded = JSON.stringify(value);
    if (encoded === undefined) throw new Error('Audit payload contains an unsupported number.');
    return encoded;
  }
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (Object.getPrototypeOf(record) !== Object.prototype && Object.getPrototypeOf(record) !== null) {
      throw new Error('Audit payload must contain plain JSON objects only.');
    }
    return `{${Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${stableJson(record[key])}`).join(',')}}`;
  }
  throw new Error('Audit payload contains a non-JSON value.');
}

function hashEvent(event: Omit<EngineeringReviewAuditEvent, 'eventHash'>): string {
  return createHash('sha256').update(stableJson(event), 'utf8').digest('hex');
}

export function createEngineeringReviewAuditEvent(
  input: ReviewAuditEventInput,
  previousHash = GENESIS_REVIEW_AUDIT_HASH,
): EngineeringReviewAuditEvent {
  if (!isUuid(input.eventId) || !isUuid(input.projectId)) throw new Error('Audit event and project IDs must be UUIDs.');
  if (!Array.isArray(input.actorIds) || input.actorIds.length !== 2
    || !isUuid(input.actorIds[0]) || !isUuid(input.actorIds[1])
    || input.actorIds[0] === input.actorIds[1]) {
    throw new Error('Audit event requires two distinct UUID reviewer identities.');
  }
  if (input.actorIds[0] !== input.review.reviewerIds[0] || input.actorIds[1] !== input.review.reviewerIds[1]) {
    throw new Error('Audit actors must exactly match the review reviewer IDs.');
  }
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(input.occurredAt)
    || Number.isNaN(Date.parse(input.occurredAt))) {
    throw new Error('Audit timestamp must be a valid UTC ISO-8601 timestamp.');
  }
  if (typeof input.idempotencyKey !== 'string' || !/^[A-Za-z0-9._:-]{16,128}$/.test(input.idempotencyKey)) {
    throw new Error('Audit idempotency key must contain 16–128 safe characters.');
  }
  if (!SHA256.test(previousHash)) throw new Error('Previous audit hash must be a SHA-256 digest.');
  const unhashed = { ...input, previousHash };
  return { ...unhashed, eventHash: hashEvent(unhashed) };
}

export function verifyEngineeringReviewAuditChain(
  events: readonly EngineeringReviewAuditEvent[],
): { valid: boolean; errors: string[]; verifiedCount: number } {
  const errors: string[] = [];
  let previousHash = GENESIS_REVIEW_AUDIT_HASH;
  const eventIds = new Set<string>();
  const idempotencyKeys = new Set<string>();
  let chainProjectId: string | null = null;
  for (let index = 0; index < events.length; index += 1) {
    const event = events[index];
    if (eventIds.has(event.eventId)) errors.push(`Event ${index} duplicates an event ID.`);
    if (idempotencyKeys.has(event.idempotencyKey)) errors.push(`Event ${index} duplicates an idempotency key.`);
    eventIds.add(event.eventId);
    idempotencyKeys.add(event.idempotencyKey);
    if (chainProjectId === null) chainProjectId = event.projectId;
    else if (event.projectId !== chainProjectId) errors.push(`Event ${index} belongs to a different project chain.`);
    if (event.previousHash !== previousHash) errors.push(`Event ${index} does not link to the preceding audit hash.`);
    let expectedHash = '';
    try {
      expectedHash = createEngineeringReviewAuditEvent({
        eventId: event.eventId,
        projectId: event.projectId,
        review: event.review,
        actorIds: event.actorIds,
        occurredAt: event.occurredAt,
        idempotencyKey: event.idempotencyKey,
      }, event.previousHash).eventHash;
    } catch {
      errors.push(`Event ${index} contains invalid identity, timestamp, linkage, or payload fields.`);
    }
    if (!SHA256.test(event.eventHash) || event.eventHash !== expectedHash) {
      errors.push(`Event ${index} hash does not match its content.`);
    }
    previousHash = event.eventHash;
  }
  return { valid: errors.length === 0, errors, verifiedCount: errors.length === 0 ? events.length : 0 };
}

/**
 * Deterministic hash-chain primitives only. This module does not persist events,
 * authenticate callers, enforce database uniqueness, sign hashes, or prevent a
 * privileged database operator from rewriting the entire chain.
 */
