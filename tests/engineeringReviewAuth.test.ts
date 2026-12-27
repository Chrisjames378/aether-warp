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


test('review authentication independently verifies two distinct Supabase access tokens', async () => {
  const { authenticateAndValidateIndependentReview } = await import('../server/engineeringReviewAuth');
  const { buildFleetRequirementRegister: buildRegister } = await import('../src/shared/engineeringRequirements');
  const req = buildRegister().requirements[0];
  const reviewerIds = [
    '123e4567-e89b-42d3-a456-426614174000',
    '223e4567-e89b-42d3-a456-426614174001',
  ] as const;
  const record = {
    requirementId: req.id,
    decision: 'defer' as const,
    reviewerIds,
    evidenceRefs: ['ev-auth'],
    rationale: 'Independent review pending.',
    recordedBy: 'human' as const,
    authenticatedIdentity: false as const,
  };
  const evidence = {
    id: 'ev-auth',
    uri: 'https://example.org/evidence',
    sha256: 'b'.repeat(64),
    evidenceClass: 'derived' as const,
    revision: 'r2',
    vesselId: req.vesselId,
    requirementId: req.id,
  };
  let calls = 0;
  const fetcher = async (_url: string, _init: unknown) => {
    const id = reviewerIds[calls++];
    return { ok: true, status: 200, json: async () => ({ id, app_metadata: { role: 'operator' } }) };
  };
  const result = await authenticateAndValidateIndependentReview(
    record,
    ['token-one', 'token-two'],
    { projectUrl: 'https://example-project.supabase.co', publishableKey: 'sb_publishable_test_key' },
    [evidence],
    fetcher,
  );
  assert.equal(result.valid, true);
  assert.deepEqual(result.errors, []);
  assert.equal(calls, 2);
  const duplicateToken = await authenticateAndValidateIndependentReview(
    record,
    ['same-token', 'same-token'],
    { projectUrl: 'https://example-project.supabase.co', publishableKey: 'sb_publishable_test_key' },
    [evidence],
    fetcher,
  );
  assert.equal(duplicateToken.valid, false);
  assert.match(duplicateToken.errors[0], /distinct reviewer access tokens/i);
});

test('review authentication fails closed when either Supabase identity lookup fails', async () => {
  const { authenticateAndValidateIndependentReview } = await import('../server/engineeringReviewAuth');
  const req = buildFleetRequirementRegister().requirements[0];
  const record = {
    requirementId: req.id,
    decision: 'defer' as const,
    reviewerIds: ['123e4567-e89b-42d3-a456-426614174000', '223e4567-e89b-42d3-a456-426614174001'] as const,
    evidenceRefs: ['ev-auth'],
    rationale: 'Independent review pending.',
    recordedBy: 'human' as const,
    authenticatedIdentity: false as const,
  };
  const fetcher = async () => ({ ok: false, status: 401, json: async () => ({}) });
  const result = await authenticateAndValidateIndependentReview(
    record,
    ['token-one', 'token-two'],
    { projectUrl: 'https://example-project.supabase.co', publishableKey: 'sb_publishable_test_key' },
    [],
    fetcher,
  );
  assert.equal(result.valid, false);
  assert.match(result.errors[0], /both reviewer access tokens/i);
});
