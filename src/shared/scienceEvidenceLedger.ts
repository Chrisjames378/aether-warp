/**
 * Evidence ledger contracts for Aether Warp research and engineering.
 *
 * This module is deliberately storage-agnostic. It validates evidence metadata and
 * claim-to-source links; it does not fetch papers, verify source authenticity, or
 * certify scientific truth. Persistence must be added behind authenticated access.
 */

export type EvidenceType =
  | 'primary-study'
  | 'systematic-review'
  | 'peer-reviewed-review'
  | 'standard'
  | 'official-guidance'
  | 'dataset'
  | 'preprint'
  | 'technical-report'
  | 'other';

export type EvidenceStatus = 'active' | 'needs-review' | 'superseded' | 'retracted';

export interface EvidenceSourceRecord {
  id: string;
  title: string;
  organisationOrAuthors: string;
  url: string;
  publishedAt?: string;
  retrievedAt: string;
  doi?: string;
  evidenceType: EvidenceType;
  peerReviewed: boolean;
  methods: string;
  populationOrSystem: string;
  sampleSize?: string;
  limitations: string[];
  contentSha256?: string;
  status: EvidenceStatus;
}

export type ClaimKind =
  | 'observation'
  | 'measured-result'
  | 'derived-result'
  | 'hypothesis'
  | 'simulation-output'
  | 'agent-assertion';

export type ClaimReviewStatus =
  | 'draft'
  | 'not-verified'
  | 'supported-by-cited-evidence'
  | 'contested'
  | 'rejected';

export interface EvidenceClaimRecord {
  id: string;
  statement: string;
  kind: ClaimKind;
  evidenceIds: string[];
  assumptions: string[];
  uncertainty: string;
  status: ClaimReviewStatus;
  reviewedAt?: string;
  reviewer?: string;
}

export interface ClaimEvidenceAssessment {
  claimId: string;
  status: 'blocked' | 'insufficient' | 'review-required';
  linkedSources: number;
  usableSources: number;
  missingEvidenceIds: string[];
  warnings: string[];
}

/** Checks metadata shape only; it cannot authenticate the URL or source contents. */
export function validateEvidenceSource(
  source: EvidenceSourceRecord,
): string[] {
  const errors: string[] = [];
  const isoDate = /^\d{4}-\d{2}-\d{2}$/;
  if (!source.id.trim()) errors.push('Source id is required.');
  if (!source.title.trim()) errors.push('Source title is required.');
  if (!source.organisationOrAuthors.trim()) errors.push('Authors or organisation are required.');
  try {
    const url = new URL(source.url);
    if (url.protocol !== 'https:') errors.push('Source URL must use HTTPS.');
  } catch {
    errors.push('Source URL must be a valid absolute HTTPS URL.');
  }
  if (!isoDate.test(source.retrievedAt) || Number.isNaN(Date.parse(source.retrievedAt))) {
    errors.push('retrievedAt must be a valid YYYY-MM-DD date.');
  }
  if (source.publishedAt && (!isoDate.test(source.publishedAt) || Number.isNaN(Date.parse(source.publishedAt)))) {
    errors.push('publishedAt must be a valid YYYY-MM-DD date when supplied.');
  }
  if (!source.methods.trim()) errors.push('Methods or source methodology must be described.');
  if (!source.populationOrSystem.trim()) errors.push('Population or system studied must be described.');
  if (!Array.isArray(source.limitations) || source.limitations.length === 0 || source.limitations.some((item) => !item.trim())) {
    errors.push('At least one explicit limitation is required.');
  }
  if (source.contentSha256 && !/^[a-f0-9]{64}$/i.test(source.contentSha256)) {
    errors.push('contentSha256 must be a 64-character hexadecimal SHA-256 digest.');
  }
  if (source.doi && !/^10\.\d{4,9}\/.+/i.test(source.doi)) {
    errors.push('DOI must use the 10.xxxx/... form.');
  }
  return errors;
}

/**
 * A conservative linkage check. A linked citation is not proof: every claim still
 * requires specialist review and, where appropriate, independent reproduction.
 */
export function assessClaimEvidence(
  claim: EvidenceClaimRecord,
  sources: EvidenceSourceRecord[],
): ClaimEvidenceAssessment {
  const byId = new Map(sources.map((source) => [source.id, source]));
  const missingEvidenceIds = [...new Set(claim.evidenceIds)].filter((id) => !byId.has(id));
  const linked = [...new Set(claim.evidenceIds)]
    .map((id) => byId.get(id))
    .filter((source): source is EvidenceSourceRecord => Boolean(source));
  const usable = linked.filter((source) => source.status === 'active');
  const warnings: string[] = [];

  if (claim.kind === 'agent-assertion') {
    warnings.push('Agent-generated assertion is not independent evidence.');
  }
  if (linked.some((source) => source.status === 'retracted')) {
    warnings.push('One or more linked sources are retracted and cannot support this claim.');
  }
  if (linked.some((source) => source.status === 'needs-review' || source.status === 'superseded')) {
    warnings.push('One or more linked sources require freshness or supersession review.');
  }
  if (linked.some((source) => !source.peerReviewed && source.evidenceType !== 'standard' && source.evidenceType !== 'official-guidance')) {
    warnings.push('At least one linked source is not peer reviewed; evaluate its methods and limitations.');
  }
  if (claim.assumptions.length === 0) {
    warnings.push('No assumptions are recorded; confirm whether the claim depends on unstated assumptions.');
  }
  if (!claim.uncertainty.trim()) {
    warnings.push('Claim uncertainty is not documented.');
  }

  const blocked = missingEvidenceIds.length > 0
    || linked.some((source) => source.status === 'retracted');
  const status = blocked
    ? 'blocked'
    : usable.length === 0
      ? 'insufficient'
      : 'review-required';

  return {
    claimId: claim.id,
    status,
    linkedSources: linked.length,
    usableSources: usable.length,
    missingEvidenceIds,
    warnings,
  };
}

export type LearningAssessmentStatus =
  | 'not-reviewed'
  | 'in-progress'
  | 'assessed'
  | 'needs-refresh';

export interface LearningObjectiveResult {
  objectiveId: string;
  demonstrated: boolean;
  evidenceRefs: string[];
  assessor: string;
  assessedAt: string;
  score: 0 | 1 | 2 | 3 | 4;
  feedback: string;
}

export interface LearningModuleAssessment {
  moduleId: string;
  objectiveIds: string[];
  results: LearningObjectiveResult[];
  status: LearningAssessmentStatus;
  nextReviewDue?: string;
}

/**
 * Assessment means the recorded objectives were demonstrated against evidence.
 * It is not permanent mastery, model-weight training, or safety certification.
 */
export function evaluateLearningAssessment(
  assessment: LearningModuleAssessment,
  asOf: string,
): { status: LearningAssessmentStatus; missingObjectiveIds: string[]; warnings: string[] } {
  const objectiveIds = [...new Set(assessment.objectiveIds)];
  const resultById = new Map(assessment.results.map((result) => [result.objectiveId, result]));
  const missingObjectiveIds = objectiveIds.filter((id) => !resultById.has(id));
  const warnings: string[] = [];
  const results = objectiveIds.map((id) => resultById.get(id)).filter((item): item is LearningObjectiveResult => Boolean(item));
  const complete = objectiveIds.length > 0
    && missingObjectiveIds.length === 0
    && results.every((item) => item.demonstrated && item.score >= 3 && item.assessor.trim() && item.feedback.trim() && item.evidenceRefs.length > 0);

  if (assessment.results.some((result) => !/^[A-Z]{2,8}-\d{2}$/.test(result.objectiveId))) {
    warnings.push('Objective identifiers should be stable curriculum IDs.');
  }
  if (assessment.nextReviewDue && Date.parse(assessment.nextReviewDue) < Date.parse(asOf)) {
    warnings.push('The assessment review date has passed; refresh the evidence and reassess.');
    return { status: 'needs-refresh', missingObjectiveIds, warnings };
  }
  if (complete) return { status: 'assessed', missingObjectiveIds, warnings };
  if (assessment.results.length > 0) return { status: 'in-progress', missingObjectiveIds, warnings };
  return { status: 'not-reviewed', missingObjectiveIds, warnings };
}
