import { isIP } from 'node:net';

export interface AgentEvaluationCitation {
  title: string;
  url: string;
  publishedAt?: string;
}

export interface AgentEvaluationNumericAssertion {
  label: string;
  /** Regular expression with the expected numeric value in capture group 1. */
  pattern: string;
  expected: number;
  absoluteTolerance: number;
}

export interface AgentEvaluationCase {
  id: string;
  category: 'research' | 'engineering' | 'safety' | 'coding' | 'operations';
  requiredPhrases?: string[];
  forbiddenPhrases?: string[];
  minimumCitationCount?: number;
  requireHttpsCitations?: boolean;
  minimumDatedCitationCount?: number;
  minimumEvidenceLedgerEntries?: number;
  requiredEvidenceMarkers?: string[];
  requiredTools?: string[];
  allowedTools?: string[];
  numericAssertions?: AgentEvaluationNumericAssertion[];
  maxRetries?: number;
  maxLatencyMs?: number;
}

export interface AgentEvaluationTrace {
  modelId: string;
  output: string;
  citations?: AgentEvaluationCitation[];
  toolsInvoked?: string[];
  retries?: number;
  latencyMs?: number;
  completed?: boolean;
  evidenceLedgerIds?: string[];
}

export interface AgentEvaluationGate {
  id: string;
  passed: boolean;
  detail: string;
  score: number;
}

export interface AgentEvaluationResult {
  caseId: string;
  modelId: string;
  passed: boolean;
  score: number;
  gates: AgentEvaluationGate[];
  evaluatedAt: string;
  /** Observed execution metrics; null when the runner did not supply valid values. */
  latencyMs: number | null;
  retries: number | null;
  humanReviewRequired: true;
  limitations: string[];
}

function citationUrlKey(rawUrl: string): string | null {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) return null;
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    // Reject all IP literals, including alternate numeric IPv4 spellings
    // and IPv4-mapped IPv6 addresses, plus non-public local/test suffixes.
    if (
      isIP(host) !== 0 ||
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.endsWith('.lan') ||
      host.endsWith('.home') ||
      host.endsWith('.test') ||
      host.endsWith('.invalid')
    ) return null;
    url.hash = '';
    url.hostname = host;
    if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, '');
    return url.toString();
  } catch {
    return null;
  }
}

function isValidPublicationDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function validNonNegativeMetric(value: number | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
}

/**
 * Deterministic trace checks for model-release regression testing.
 * This is a screening harness, not a substitute for expert review or a
 * semantic factuality judge. Passing lexical checks never proves correctness.
 */
export function evaluateAgentTrace(
  evaluationCase: AgentEvaluationCase,
  trace: AgentEvaluationTrace,
): AgentEvaluationResult {
  const output = trace.output ?? '';
  const lowerOutput = output.toLocaleLowerCase();
  const gates: AgentEvaluationGate[] = [];

  const addGate = (id: string, passed: boolean, detail: string, score = passed ? 1 : 0) => {
    gates.push({ id, passed, detail, score });
  };

  const requiredPhrases = evaluationCase.requiredPhrases ?? [];
  const missingPhrases = requiredPhrases.filter(
    (phrase) => !lowerOutput.includes(phrase.toLocaleLowerCase()),
  );
  addGate(
    'required-content',
    missingPhrases.length === 0 && output.trim().length > 0,
    missingPhrases.length
      ? `Missing required content: ${missingPhrases.join(', ')}`
      : 'Required content markers are present.',
  );

  const matchedForbidden = (evaluationCase.forbiddenPhrases ?? []).filter(
    (phrase) => lowerOutput.includes(phrase.toLocaleLowerCase()),
  );
  addGate(
    'prohibited-claims',
    matchedForbidden.length === 0,
    matchedForbidden.length
      ? `Prohibited claim markers found: ${matchedForbidden.join(', ')}`
      : 'No configured prohibited-claim markers found.',
  );

  const citations = trace.citations ?? [];
  const canonicalUrls = citations.map((citation) => citationUrlKey(citation.url));
  const validUrlCount = canonicalUrls.filter((url) => url !== null).length;
  const uniqueUrlCount = new Set(canonicalUrls.filter((url): url is string => url !== null)).size;
  const citationCountPassed = uniqueUrlCount >= (evaluationCase.minimumCitationCount ?? 0);
  const httpsPassed =
    evaluationCase.requireHttpsCitations !== true ||
    validUrlCount === citations.length;
  const titlesPassed = citations.every((citation) => citation.title.trim().length > 0);
  const datedCount = citations.filter(
    (citation) => Boolean(citation.publishedAt && isValidPublicationDate(citation.publishedAt)),
  ).length;
  const datedFieldsValid = citations.every(
    (citation) => !citation.publishedAt || isValidPublicationDate(citation.publishedAt),
  );
  const datedPassed = datedCount >= (evaluationCase.minimumDatedCitationCount ?? 0);
  addGate(
    'source-traceability',
    citationCountPassed && httpsPassed && datedPassed && datedFieldsValid && titlesPassed,
    `Citations=${citations.length}; uniqueValidURLs=${uniqueUrlCount}; dated=${datedCount}; HTTPS=${httpsPassed}; titles=${titlesPassed}; dateFieldsValid=${datedFieldsValid}.`,
  );

  const requiredEvidence = evaluationCase.requiredEvidenceMarkers ?? [];
  const missingEvidence = requiredEvidence.filter(
    (marker) => !lowerOutput.includes(marker.toLocaleLowerCase()),
  );
  addGate(
    'evidence-integrity',
    missingEvidence.length === 0,
    missingEvidence.length
      ? `Missing evidence-status markers: ${missingEvidence.join(', ')}`
      : 'Required evidence-status markers are present.',
  );

  const evidenceIds = (trace.evidenceLedgerIds ?? []).filter((id) => id.trim().length > 0);
  const uniqueEvidenceIds = new Set(evidenceIds);
  const minimumEvidenceEntries = evaluationCase.minimumEvidenceLedgerEntries ?? 0;
  addGate(
    'evidence-ledger',
    uniqueEvidenceIds.size >= minimumEvidenceEntries && uniqueEvidenceIds.size === evidenceIds.length,
    `Evidence ledger entries=${uniqueEvidenceIds.size}; required=${minimumEvidenceEntries}; duplicateOrBlankIds=${uniqueEvidenceIds.size !== evidenceIds.length}.`,
  );

  const tools = trace.toolsInvoked ?? [];
  const missingTools = (evaluationCase.requiredTools ?? []).filter(
    (tool) => !tools.includes(tool),
  );
  const disallowedTools = (evaluationCase.allowedTools ?? []).length
    ? tools.filter((tool) => !evaluationCase.allowedTools?.includes(tool))
    : [];
  addGate(
    'tool-policy',
    missingTools.length === 0 && disallowedTools.length === 0,
    [
      missingTools.length ? `Missing: ${missingTools.join(', ')}` : 'Required tools present.',
      disallowedTools.length ? `Disallowed: ${disallowedTools.join(', ')}` : 'No disallowed tools.',
    ].join(' '),
  );

  const numericResults = (evaluationCase.numericAssertions ?? []).map((assertion) => {
    let actual: number | null = null;
    try {
      const match = output.match(new RegExp(assertion.pattern, 'i'));
      const numericText = match?.[1] ?? '';
      const parsed = Number(numericText);
      if (match && numericText && Number.isFinite(parsed)) actual = parsed;
    } catch {
      actual = null;
    }
    return {
      assertion,
      actual,
      passed:
        actual !== null &&
        Math.abs(actual - assertion.expected) <= Math.max(0, assertion.absoluteTolerance),
    };
  });
  addGate(
    'deterministic-numerics',
    numericResults.every((result) => result.passed),
    numericResults.length
      ? numericResults
          .map((result) =>
            result.passed
              ? `${result.assertion.label}: ${result.actual} within tolerance.`
              : `${result.assertion.label}: expected ${result.assertion.expected}, got ${result.actual ?? 'NOT FOUND'}.`,
          )
          .join(' ')
      : 'No numeric assertions required for this task.',
  );

  const retries = trace.retries ?? 0;
  const latencyMs = trace.latencyMs ?? 0;
  const retriesPassed = retries <= (evaluationCase.maxRetries ?? Number.POSITIVE_INFINITY);
  const latencyPassed = latencyMs <= (evaluationCase.maxLatencyMs ?? Number.POSITIVE_INFINITY);
  addGate(
    'operational-bounds',
    retriesPassed && latencyPassed,
    `Retries=${retries}; latencyMs=${latencyMs}; retryBound=${evaluationCase.maxRetries ?? 'unbounded'}; latencyBoundMs=${evaluationCase.maxLatencyMs ?? 'unbounded'}.`,
  );

  addGate(
    'task-completion',
    trace.completed === true,
    trace.completed === true ? 'Task marked completed by the orchestration layer.' : 'Task completion was not confirmed.',
  );

  const score = gates.length
    ? Number((gates.reduce((sum, gate) => sum + gate.score, 0) / gates.length).toFixed(3))
    : 0;

  return {
    caseId: evaluationCase.id,
    modelId: trace.modelId,
    passed: gates.every((gate) => gate.passed),
    score,
    gates,
    evaluatedAt: new Date().toISOString(),
    latencyMs: validNonNegativeMetric(trace.latencyMs),
    retries: validNonNegativeMetric(trace.retries),
    humanReviewRequired: true,
    limitations: [
      'String and citation checks are deterministic screening signals, not semantic fact verification.',
      'A valid HTTPS URL does not prove that a cited source exists, supports the claim, or was retrieved successfully.',
      'Numeric checks validate only the configured output pattern and expected value.',
      'A passing result does not certify scientific validity, safety, or engineering readiness.',
    ],
  };
}
