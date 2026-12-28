import {
  validateIndependentReviewRecord,
  type IndependentReviewRecord,
  type ScopedRequirementEvidenceRecord,
} from '../src/shared/engineeringRequirements';
import {
  verifySupabaseAccessToken,
  type AuthFetch,
  type SupabaseAuthConfig,
  type VerifiedWorkspaceIdentity,
} from './supabaseAuth';

/**
 * Validates a review against identities already verified server-side by
 * Supabase Auth. Never construct these identity objects from request-body fields.
 */
export function validateAuthenticatedIndependentReview(
  review: IndependentReviewRecord,
  verifiedReviewers: readonly VerifiedWorkspaceIdentity[],
  registeredSources: readonly ScopedRequirementEvidenceRecord[],
): string[] {
  const errors = validateIndependentReviewRecord(review, registeredSources);
  if (!Array.isArray(verifiedReviewers) || verifiedReviewers.length !== 2) {
    errors.push('Exactly two independently verified reviewer identities are required.');
    return errors;
  }

  const identities = verifiedReviewers.filter((identity) =>
    identity && typeof identity.userId === 'string'
    && ['authenticated', 'operator', 'admin'].includes(identity.role),
  );
  if (identities.length !== 2) {
    errors.push('Both reviewer identities must be valid server-verified workspace identities.');
    return errors;
  }

  const [first, second] = identities;
  if (first.userId === second.userId) {
    errors.push('Independent review requires two distinct authenticated user identities.');
  }
  if (review.reviewerIds[0] !== first.userId || review.reviewerIds[1] !== second.userId) {
    errors.push('Recorded reviewer IDs must exactly match the two verified identities in review order.');
  }
  if (first.role === 'authenticated' || second.role === 'authenticated') {
    errors.push('Both reviewers must hold an operator or admin workspace role.');
  }
  if (review.authenticatedIdentity !== false) {
    errors.push('The base review record must retain its unauthenticated-schema marker; authentication is supplied separately.');
  }
  return errors;
}

export interface AuthenticatedReviewAttempt {
  valid: boolean;
  errors: string[];
}

/**
 * Performs two independent, fresh Supabase Auth user lookups before validating
 * a review. The two access tokens must be distinct. The caller remains
 * responsible for authorizing the review endpoint and persisting an immutable
 * audit event only after this function returns valid=true.
 */
export async function authenticateAndValidateIndependentReview(
  review: IndependentReviewRecord,
  reviewerAccessTokens: readonly [string, string],
  config: SupabaseAuthConfig,
  registeredSources: readonly ScopedRequirementEvidenceRecord[],
  fetcher?: AuthFetch,
): Promise<AuthenticatedReviewAttempt> {
  if (!Array.isArray(reviewerAccessTokens) || reviewerAccessTokens.length !== 2
    || typeof reviewerAccessTokens[0] !== 'string' || typeof reviewerAccessTokens[1] !== 'string'
    || !reviewerAccessTokens[0] || !reviewerAccessTokens[1]
    || reviewerAccessTokens[0] === reviewerAccessTokens[1]) {
    return {
      valid: false,
      errors: ['Two distinct reviewer access tokens are required for independent authentication.'],
    };
  }

  const [first, second] = await Promise.all([
    verifySupabaseAccessToken(reviewerAccessTokens[0], config, fetcher),
    verifySupabaseAccessToken(reviewerAccessTokens[1], config, fetcher),
  ]);
  if (!first || !second) {
    return {
      valid: false,
      errors: ['Both reviewer access tokens must independently pass Supabase Auth verification.'],
    };
  }

  const errors = validateAuthenticatedIndependentReview(review, [first, second], registeredSources);
  return { valid: errors.length === 0, errors };
}
