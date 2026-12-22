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
  humanReviewRequired: true;
  limitations: string[];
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
  const citationCountPassed = citations.length >= (evaluationCase.minimumCitationCount ?? 0);
  const httpsPassed =
    evaluationCase.requireHttpsCitations !== true ||
    citations.every((citation) => {
      try {
        return new URL(citation.url).protocol === 'https:';
      } catch {
        return false;
      }
    });
  const datedCount = citations.filter((citation) => Boolean(citation.publishedAt)).length;
  const datedPassed = datedCount >= (evaluationCase.minimumDatedCitationCount ?? 0);
  addGate(
    'source-traceability',
    citationCountPassed && httpsPassed && datedPassed,
    `Citations=${citations.length}; dated=${datedCount}; HTTPS=${httpsPassed}.`,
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
    humanReviewRequired: true,
    limitations: [
      'String and citation checks are deterministic screening signals, not semantic fact verification.',
      'Numeric checks validate only the configured output pattern and expected value.',
      'A passing result does not certify scientific validity, safety, or engineering readiness.',
    ],
  };
}
