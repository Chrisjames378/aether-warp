import {
  validateIndependentReviewRecord,
  type IndependentReviewRecord,
  type ScopedRequirementEvidenceRecord,
} from '../src/shared/engineeringRequirements';
import type { VerifiedWorkspaceIdentity } from './supabaseAuth';

/**
 * Validates a review against identities already verified server-side by
 * Supabase Auth. The caller must obtain each identity from a separate trusted
 * token verification; never construct these objects from request-body fields.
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
