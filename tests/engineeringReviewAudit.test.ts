import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createEngineeringReviewAuditEvent,
  GENESIS_REVIEW_AUDIT_HASH,
  verifyEngineeringReviewAuditChain,
} from '../server/engineeringReviewAudit';

const reviewers = [
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222',
] as const;
const projectId = '33333333-3333-4333-8333-333333333333';
const review = {
  requirementId: 'aegis-1:REQ:GEOMETRY',
  decision: 'defer' as const,
  reviewerIds: reviewers,
  evidenceRefs: ['evidence-1'],
  rationale: 'Awaiting independent geometry review.',
  recordedBy: 'human' as const,
  authenticatedIdentity: false as const,
};
function event(eventId: string, idempotencyKey: string, previousHash = GENESIS_REVIEW_AUDIT_HASH) {
  return createEngineeringReviewAuditEvent({
    eventId, projectId, review, actorIds: reviewers,
    occurredAt: '2026-12-28T00:00:00.000Z', idempotencyKey,
  }, previousHash);
}

test('review audit chain links events and verifies canonical event hashes', () => {
  const first = event('44444444-4444-4444-8444-444444444444', 'review-submit-key-0001');
  const second = event('55555555-5555-4555-8555-555555555555', 'review-submit-key-0002', first.eventHash);
  assert.deepEqual(verifyEngineeringReviewAuditChain([first, second]), {
    valid: true, errors: [], verifiedCount: 2,
  });
});

test('review audit chain detects payload tampering and broken links', () => {
  const first = event('44444444-4444-4444-8444-444444444444', 'review-submit-key-0001');
  const second = event('55555555-5555-4555-8555-555555555555', 'review-submit-key-0002', first.eventHash);
  const tampered = { ...second, review: { ...second.review, rationale: 'Changed after submission.' } };
  const result = verifyEngineeringReviewAuditChain([first, tampered]);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((message) => /hash does not match/i.test(message)));
});

test('review audit event rejects duplicate reviewers, mismatched actors and unsafe idempotency keys', () => {
  assert.throws(() => createEngineeringReviewAuditEvent({
    eventId: '44444444-4444-4444-8444-444444444444', projectId, review,
    actorIds: [reviewers[0], reviewers[0]], occurredAt: '2026-12-28T00:00:00.000Z',
    idempotencyKey: 'review-submit-key-0001',
  }), /two distinct UUID reviewer identities/i);
  assert.throws(() => createEngineeringReviewAuditEvent({
    eventId: '44444444-4444-4444-8444-444444444444', projectId, review,
    actorIds: [reviewers[1], reviewers[0]], occurredAt: '2026-12-28T00:00:00.000Z',
    idempotencyKey: 'review-submit-key-0001',
  }), /exactly match/i);
  assert.throws(() => createEngineeringReviewAuditEvent({
    eventId: '44444444-4444-4444-8444-444444444444', projectId, review,
    actorIds: reviewers, occurredAt: '2026-12-28T00:00:00.000Z', idempotencyKey: 'short',
  }), /idempotency key/i);
});

test('review audit chain rejects duplicate event IDs and idempotency keys', () => {
  const first = event('44444444-4444-4444-8444-444444444444', 'review-submit-key-0001');
  const duplicate = event('44444444-4444-4444-8444-444444444444', 'review-submit-key-0001', first.eventHash);
  const result = verifyEngineeringReviewAuditChain([first, duplicate]);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((message) => /duplicates an event ID/i.test(message)));
  assert.ok(result.errors.some((message) => /duplicates an idempotency key/i.test(message)));
});

test('review audit verifier rejects mixed-project chains', () => {
  const first = event('44444444-4444-4444-8444-444444444444', 'review-submit-key-0001');
  const second = createEngineeringReviewAuditEvent({
    eventId: '55555555-5555-4555-8555-555555555555',
    projectId: '66666666-6666-4666-8666-666666666666',
    review,
    actorIds: reviewers,
    occurredAt: '2026-12-28T00:00:00.000Z',
    idempotencyKey: 'review-submit-key-0002',
  }, first.eventHash);
  const result = verifyEngineeringReviewAuditChain([first, second]);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((message) => /different project chain/i.test(message)));
});

test('review audit verifier revalidates reviewer identity and timestamp fields', () => {
  const first = event('44444444-4444-4444-8444-444444444444', 'review-submit-key-0001');
  const forged = {
    ...first,
    actorIds: [reviewers[0], '77777777-7777-4777-8777-777777777777'] as const,
    occurredAt: 'not-a-timestamp',
  };
  const result = verifyEngineeringReviewAuditChain([forged]);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((message) => /invalid identity, timestamp/i.test(message)));
});
