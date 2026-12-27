import assert from 'node:assert/strict';
import test from 'node:test';
import { buildFleetRequirementRegister } from '../src/shared/engineeringRequirements';
import { validateAuthenticatedIndependentReview } from '../server/engineeringReviewAuth';

test('authenticated reviews require two distinct verified operator identities matching the record', () => {
  const requirement = buildFleetRequirementRegister().requirements[0];
  const review = {
    requirementId: requirement.id,
    decision: 'defer' as const,
    reviewerIds: ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'] as const,
    evidenceRefs: ['ev-1'],
    rationale: 'Awaiting independently reviewed CAD evidence.',
    recordedBy: 'human' as const,
    authenticatedIdentity: false as const,
  };
  const source = {
    id: 'ev-1',
    uri: 'https://example.org/evidence',
    sha256: 'a'.repeat(64),
    evidenceClass: 'measured' as const,
    revision: 'rev-1',
    vesselId: requirement.vesselId,
    requirementId: requirement.id,
  };
  const reviewers = [
    { userId: review.reviewerIds[0], role: 'operator' as const },
    { userId: review.reviewerIds[1], role: 'admin' as const },
  ];
  assert.deepEqual(validateAuthenticatedIndependentReview(review, reviewers, [source]), []);
  assert.ok(validateAuthenticatedIndependentReview(review, [reviewers[0]], [source]).some((item) => /two independently verified/i.test(item)));
  assert.ok(validateAuthenticatedIndependentReview(review, [{ ...reviewers[0], userId: reviewers[0].userId }, reviewers[0]], [source]).some((item) => /distinct authenticated/i.test(item)));
  assert.ok(validateAuthenticatedIndependentReview(review, [{ ...reviewers[0], role: 'authenticated' as const }, reviewers[1]], [source]).some((item) => /operator or admin/i.test(item)));
  assert.ok(validateAuthenticatedIndependentReview({ ...review, reviewerIds: ['spoofed', reviewers[1].userId] }, reviewers, [source]).some((item) => /exactly match/i.test(item)));
  assert.ok(validateAuthenticatedIndependentReview(review, reviewers, []).some((item) => /exactly one registered source/i.test(item)));
});
