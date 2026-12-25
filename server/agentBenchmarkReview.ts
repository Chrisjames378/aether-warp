import type { AgentBenchmarkRun } from './agentBenchmarkRunner';
import { isIP } from 'node:net';

export type AgentBenchmarkReviewDecision = 'accepted' | 'rejected' | 'needs_revision';

export interface AgentBenchmarkReviewInput {
  reviewId: string;
  reviewerId: string;
  decision: AgentBenchmarkReviewDecision;
  rationale: string;
  evidenceRefs: string[];
  reviewedAt: string;
  suiteVersion: string;
  modelId: string;
  runEvaluatedAt: string;
}

export interface AgentBenchmarkReview extends Omit<AgentBenchmarkReviewInput, 'evidenceRefs'> {
  runKey: string;
  evidenceRefs: readonly string[];
  humanReview: true;
}

const OPAQUE_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$/;
const UTC_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

function requireText(value: unknown, field: string, maxLength: number): string {
  if (typeof value !== 'string' || !value.trim() || value.length > maxLength) {
    throw new TypeError(`Benchmark review ${field} must be non-empty and at most ${maxLength} characters.`);
  }
  return value.trim();
}

function requireTimestamp(value: unknown, field: string): string {
  const timestamp = requireText(value, field, 32);
  if (!UTC_TIMESTAMP.test(timestamp) || !Number.isFinite(Date.parse(timestamp))
    || new Date(timestamp).toISOString() !== timestamp) {
    throw new TypeError(`Benchmark review ${field} must be a valid UTC ISO timestamp.`);
  }
  return timestamp;
}

function requireOpaqueId(value: unknown, field: string): string {
  const id = requireText(value, field, 128);
  if (!OPAQUE_ID.test(id) || id.includes('@')) {
    throw new TypeError(`Benchmark review ${field} must be an opaque identifier, not a name or email address.`);
  }
  return id;
}

function validateEvidenceRef(value: unknown, index: number): string {
  const ref = requireText(value, `evidenceRefs[${index}]`, 512);
  if (ref.startsWith('https://')) {
    let url: URL;
    try {
      url = new URL(ref);
    } catch {
      throw new TypeError(`Benchmark review evidence reference ${index} is not a valid HTTPS URL or opaque ID.`);
    }
    if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) {
      throw new TypeError(`Benchmark review evidence reference ${index} must be a public HTTPS URL.`);
    }
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    // Reject IP literals entirely to avoid private, loopback, link-local,
    // IPv4-mapped IPv6 and alternate numeric IPv4 representations.
    if (isIP(host) !== 0 || host === 'localhost' || host.endsWith('.localhost')
      || host.endsWith('.local') || host.endsWith('.internal')
      || host.endsWith('.lan') || host.endsWith('.home')
      || host.endsWith('.test') || host.endsWith('.invalid')) {
      throw new TypeError(`Benchmark review evidence reference ${index} must not target a private or non-public host.`);
    }
    return url.toString();
  }
  if (!OPAQUE_ID.test(ref)) {
    throw new TypeError(`Benchmark review evidence reference ${index} must be an opaque ID or public HTTPS URL.`);
  }
  return ref;
}

/**
 * Validates a human review annotation and binds it to the exact benchmark run.
 * This is an in-memory contract only: it performs no persistence or approval action.
 */
export function createAgentBenchmarkReview(
  input: AgentBenchmarkReviewInput,
  run: Pick<AgentBenchmarkRun, 'suiteVersion' | 'modelId' | 'evaluatedAt'>,
): AgentBenchmarkReview {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new TypeError('Benchmark review input must be an object.');
  }
  if (!run || typeof run !== 'object') {
    throw new TypeError('Benchmark review must be bound to a benchmark run.');
  }

  const reviewId = requireOpaqueId(input.reviewId, 'reviewId');
  const reviewerId = requireOpaqueId(input.reviewerId, 'reviewerId');
  const decision = input.decision;
  if (!['accepted', 'rejected', 'needs_revision'].includes(decision)) {
    throw new TypeError('Benchmark review decision is invalid.');
  }
  const rationale = requireText(input.rationale, 'rationale', 4000);
  const reviewedAt = requireTimestamp(input.reviewedAt, 'reviewedAt');
  const suiteVersion = requireText(input.suiteVersion, 'suiteVersion', 128);
  const modelId = requireText(input.modelId, 'modelId', 128);
  const runEvaluatedAt = requireTimestamp(input.runEvaluatedAt, 'runEvaluatedAt');

  if (suiteVersion !== run.suiteVersion || modelId !== run.modelId
    || runEvaluatedAt !== run.evaluatedAt) {
    throw new TypeError('Benchmark review run identity does not match the supplied benchmark run.');
  }
  if (!Array.isArray(input.evidenceRefs) || input.evidenceRefs.length === 0
    || input.evidenceRefs.length > 20) {
    throw new TypeError('Benchmark review must include between 1 and 20 evidence references.');
  }
  const evidenceRefs = input.evidenceRefs.map(validateEvidenceRef);
  if (new Set(evidenceRefs).size !== evidenceRefs.length) {
    throw new TypeError('Benchmark review evidence references must be unique.');
  }

  return Object.freeze({
    reviewId,
    reviewerId,
    decision,
    rationale,
    evidenceRefs: Object.freeze(evidenceRefs),
    reviewedAt,
    suiteVersion,
    modelId,
    runEvaluatedAt,
    runKey: `${suiteVersion}:${modelId}:${runEvaluatedAt}`,
    humanReview: true as const,
  });
}


export interface SerializedAgentBenchmarkReview {
  schemaVersion: 1;
  review: AgentBenchmarkReview;
}

/**
 * Produces a deterministic, versioned JSON envelope for export or transport.
 * The supplied run is rechecked so forged/stale review objects cannot be exported.
 * This is serialization only; it does not persist or authenticate a review.
 */
export function serializeAgentBenchmarkReview(
  review: AgentBenchmarkReview,
  run: Pick<AgentBenchmarkRun, 'suiteVersion' | 'modelId' | 'evaluatedAt'>,
): string {
  const validated = createAgentBenchmarkReview(
    { ...review, evidenceRefs: [...review.evidenceRefs] },
    run,
  );
  return JSON.stringify({ schemaVersion: 1, review: validated });
}

/**
 * Parses and revalidates an exported review against its exact benchmark run.
 * Unknown schema versions, oversized payloads and mismatched run identities fail closed.
 */
export function parseAgentBenchmarkReview(
  serialized: string,
  run: Pick<AgentBenchmarkRun, 'suiteVersion' | 'modelId' | 'evaluatedAt'>,
): AgentBenchmarkReview {
  if (typeof serialized !== 'string' || serialized.length === 0 || serialized.length > 65536) {
    throw new TypeError('Serialized benchmark review must be a non-empty string no larger than 64 KiB.');
  }
  let envelope: unknown;
  try {
    envelope = JSON.parse(serialized);
  } catch {
    throw new TypeError('Serialized benchmark review must contain valid JSON.');
  }
  if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope)) {
    throw new TypeError('Serialized benchmark review envelope must be an object.');
  }
  const candidate = envelope as Record<string, unknown>;
  if (candidate.schemaVersion !== 1 || !candidate.review
    || typeof candidate.review !== 'object' || Array.isArray(candidate.review)) {
    throw new TypeError('Serialized benchmark review schema version is unsupported or malformed.');
  }
  return createAgentBenchmarkReview(candidate.review as AgentBenchmarkReviewInput, run);
}
