/**
 * Independent evidence-review gate for the cryobiology research map.
 * Completion means the research question has a documented review record only;
 * it does not mean a biological capability is feasible, safe or demonstrated.
 */
import { CRYOSLEEP_RESEARCH_WORKSTREAMS } from './cryosleepResearchFramework';
import type { EvidenceSourceRecord } from './scienceEvidenceLedger';

export interface CryosleepWorkstreamReview {
  workstreamId: string;
  reviewedCriteria: string[];
  evidenceSourceIds: string[];
  independentReviewerIds: string[];
  unresolvedContradictions: number;
  limitationsAndNegativeFindings: string[];
  reviewDate: string;
}

export interface CryosleepReviewAssessment {
  workstreamId: string;
  status: 'evidence-gap' | 'independent-review-required' | 'research-map-reviewed';
  requiredCriteria: number;
  reviewedCriteria: number;
  activeSources: number;
  independentReviewers: number;
  unresolvedContradictions: number;
  gaps: string[];
  boundary: 'research-map-only-not-efficacy-or-safety-evidence';
}

export function assessCryosleepWorkstreamReview(
  review: CryosleepWorkstreamReview,
  sources: EvidenceSourceRecord[],
): CryosleepReviewAssessment {
  const workstream = CRYOSLEEP_RESEARCH_WORKSTREAMS.find((item) => item.id === review.workstreamId);
  if (!workstream) throw new Error(`Unknown cryosleep research workstream: ${review.workstreamId}`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(review.reviewDate) || Number.isNaN(Date.parse(review.reviewDate))) {
    throw new Error('Review date must be a valid YYYY-MM-DD date.');
  }
  if (!Number.isSafeInteger(review.unresolvedContradictions) || review.unresolvedContradictions < 0) {
    throw new Error('Unresolved contradiction count must be a non-negative integer.');
  }
  if (!Array.isArray(review.limitationsAndNegativeFindings) || review.limitationsAndNegativeFindings.some((item) => !item.trim())) {
    throw new Error('Limitations and negative findings must be an explicit list.');
  }

  const sourceById = new Map(sources.map((source) => [source.id, source]));
  const activeSources = [...new Set(review.evidenceSourceIds)]
    .map((id) => sourceById.get(id))
    .filter((source) => source?.status === 'active');
  const reviewerIds = [...new Set(review.independentReviewerIds.map((id) => id.trim()).filter(Boolean))];
  const reviewedCriteria = new Set(review.reviewedCriteria);
  const missingCriteria = workstream.requiredEvidence.filter((criterion) => !reviewedCriteria.has(criterion));
  const gaps: string[] = [];
  if (activeSources.length < 2) gaps.push('At least two active, relevant evidence sources are required for independent synthesis.');
  if (reviewerIds.length < 2) gaps.push('At least two distinct reviewers are required.');
  if (missingCriteria.length) gaps.push(...missingCriteria.map((criterion) => `Unreviewed criterion: ${criterion}`));
  if (review.unresolvedContradictions > 0) gaps.push(`${review.unresolvedContradictions} evidence contradiction(s) remain unresolved.`);
  if (review.limitationsAndNegativeFindings.length === 0) gaps.push('Limitations and negative findings have not been documented.');

  const evidenceGap = activeSources.length < 2 || missingCriteria.length > 0;
  const independentReviewRequired = reviewerIds.length < 2 || review.unresolvedContradictions > 0 || review.limitationsAndNegativeFindings.length === 0;
  const status = evidenceGap
    ? 'evidence-gap'
    : independentReviewRequired
      ? 'independent-review-required'
      : 'research-map-reviewed';

  return {
    workstreamId: review.workstreamId,
    status,
    requiredCriteria: workstream.requiredEvidence.length,
    reviewedCriteria: workstream.requiredEvidence.length - missingCriteria.length,
    activeSources: activeSources.length,
    independentReviewers: reviewerIds.length,
    unresolvedContradictions: review.unresolvedContradictions,
    gaps,
    boundary: 'research-map-only-not-efficacy-or-safety-evidence',
  };
}

export function assessCryosleepProgrammeCoverage(
  reviews: CryosleepWorkstreamReview[],
  sources: EvidenceSourceRecord[],
) {
  const byWorkstream = new Map(reviews.map((review) => [review.workstreamId, review]));
  const assessments = CRYOSLEEP_RESEARCH_WORKSTREAMS.map((workstream) => {
    const review = byWorkstream.get(workstream.id);
    return review
      ? assessCryosleepWorkstreamReview(review, sources)
      : {
          workstreamId: workstream.id,
          status: 'evidence-gap' as const,
          requiredCriteria: workstream.requiredEvidence.length,
          reviewedCriteria: 0,
          activeSources: 0,
          independentReviewers: 0,
          unresolvedContradictions: 0,
          gaps: ['No review record exists for this research workstream.'],
          boundary: 'research-map-only-not-efficacy-or-safety-evidence' as const,
        };
  });
  return {
    workstreams: assessments,
    reviewedWorkstreams: assessments.filter((item) => item.status === 'research-map-reviewed').length,
    totalWorkstreams: assessments.length,
    humanCryosleepStatus: 'not-demonstrated' as const,
    completionMeaning: 'Coverage of documented literature-review criteria only; not proof of human cryosleep efficacy, safety, reversibility or feasibility.',
  };
}
