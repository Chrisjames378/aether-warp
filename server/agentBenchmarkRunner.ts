import {
  evaluateAgentTrace,
  type AgentEvaluationResult,
  type AgentEvaluationTrace,
} from './agentEvaluation';
import { AGENT_ROLES, type AgentRole } from '../src/shared/warpTypes';
import {
  AGENT_BENCHMARK_SUITE,
  type AgentBenchmarkSuite,
} from './agentBenchmarkSuite';

export interface AgentBenchmarkTraceInput extends Omit<AgentEvaluationTrace, 'modelId'> {
  caseId: string;
}

export interface AgentBenchmarkRun {
  suiteVersion: string;
  modelId: string;
  evaluatedAt: string;
  sampleCount: number;
  passedCount: number;
  passRate: number;
  missingCaseIds: string[];
  results: AgentEvaluationResult[];
  humanReviewRequired: true;
  limitations: string[];
}

const MAX_SUITE_CASES = 100;
const MAX_TRACE_COUNT = 100;
const MAX_TRACE_OUTPUT_LENGTH = 100_000;
const MAX_CITATIONS_PER_TRACE = 100;
const MAX_TOOL_IDS_PER_TRACE = 100;
const MAX_EVIDENCE_IDS_PER_TRACE = 100;
const MAX_STRING_RULES_PER_FIELD = 100;
const MAX_RULE_TEXT_LENGTH = 1_000;
const MAX_NUMERIC_ASSERTIONS = 25;
const MAX_NUMERIC_PATTERN_LENGTH = 256;
const MAX_CASE_ID_LENGTH = 256;
const MAX_MODEL_ID_LENGTH = 256;
const MAX_CITATION_TEXT_LENGTH = 4_096;

function isBoundedNumericPattern(pattern: string): boolean {
  if (pattern.length === 0 || pattern.length > MAX_NUMERIC_PATTERN_LENGTH
    || (pattern.match(/\(/g)?.length ?? 0) !== 1
    || (pattern.match(/\)/g)?.length ?? 0) !== 1) return false;
  // Keep extraction expressions predictable; reject common ReDoS constructs.
  if (
    /\\[1-9]/.test(pattern) ||
    /\(\?/.test(pattern) ||
    /\([^)]*[+*{][^)]*\)[+*{]/.test(pattern) ||
    /\([^)]*\|[^)]*\)[+*{]/.test(pattern) ||
    /\.\*|\.\+/.test(pattern) ||
    (pattern.match(/[+*?{]/g)?.length ?? 0) > 8
  ) return false;
  try { new RegExp(pattern, 'i'); return true; } catch { return false; }
}
function validateSuiteDefinition(suite: AgentBenchmarkSuite): void {
  if (!suite || typeof suite !== 'object' || Array.isArray(suite)) {
    throw new TypeError('Benchmark suite must be an object.');
  }
  const candidate = suite as unknown as Record<string, unknown>;
  if (typeof candidate.version !== 'string' || !candidate.version.trim() || candidate.version.length > 128) {
    throw new TypeError('Benchmark suite must have a non-empty version.');
  }
  if (typeof candidate.description !== 'string' || !candidate.description.trim() || candidate.description.length > 2_000) {
    throw new TypeError('Benchmark suite must have a non-empty description.');
  }
  if (!Array.isArray(candidate.cases) || candidate.cases.length === 0 || candidate.cases.length > MAX_SUITE_CASES) {
    throw new TypeError('Benchmark suite must have between 1 and 100 cases.');
  }

  const categories = new Set(['research', 'engineering', 'safety', 'coding', 'operations']);
  const stringArrayFields = [
    'requiredPhrases', 'forbiddenPhrases', 'requiredEvidenceMarkers', 'requiredTools', 'allowedTools',
  ] as const;
  const countFields = ['minimumCitationCount', 'minimumDatedCitationCount', 'minimumEvidenceLedgerEntries',
    'maxRetries', 'maxLatencyMs'] as const;

  candidate.cases.forEach((benchmarkCase, index) => {
    if (!benchmarkCase || typeof benchmarkCase !== 'object' || Array.isArray(benchmarkCase)) {
      throw new TypeError(`Benchmark case at index ${index} must be an object.`);
    }
    const item = benchmarkCase as Record<string, unknown>;
    if (typeof item.specialistRole !== 'string' || !AGENT_ROLES.includes(item.specialistRole as AgentRole)) {
      throw new TypeError(`Benchmark case at index ${index} must identify a registered specialist role.`);
    }
    if (typeof item.prompt !== 'string' || !item.prompt.trim() || item.prompt.length > 20_000
      || typeof item.referenceOutcome !== 'string' || !item.referenceOutcome.trim() || item.referenceOutcome.length > 20_000) {
      throw new TypeError(`Benchmark case at index ${index} must have a prompt and reference outcome.`);
    }
    if (!item.evaluation || typeof item.evaluation !== 'object' || Array.isArray(item.evaluation)) {
      throw new TypeError(`Benchmark case at index ${index} must have an evaluation object.`);
    }
    const evaluation = item.evaluation as Record<string, unknown>;
    if (typeof evaluation.id !== 'string' || !evaluation.id.trim() || evaluation.id.length > MAX_CASE_ID_LENGTH) {
      throw new TypeError(`Benchmark case at index ${index} must have a non-empty evaluation id.`);
    }
    if (typeof evaluation.category !== 'string' || !categories.has(evaluation.category)) {
      throw new TypeError(`Benchmark case ${evaluation.id} has an invalid category.`);
    }
    for (const field of stringArrayFields) {
      const value = evaluation[field];
      if (value !== undefined && (!Array.isArray(value) || value.length > MAX_STRING_RULES_PER_FIELD
        || value.some((entry) => typeof entry !== 'string' || !entry.trim() || entry.length > MAX_RULE_TEXT_LENGTH))) {
        throw new TypeError(`Benchmark case ${evaluation.id} field ${field} must contain only non-empty strings.`);
      }
    }
    for (const field of countFields) {
      const value = evaluation[field];
      if (value !== undefined && (typeof value !== 'number' || !Number.isFinite(value)
        || value < 0 || (field !== 'maxLatencyMs' && !Number.isInteger(value)))) {
        throw new TypeError(`Benchmark case ${evaluation.id} field ${field} must be a finite non-negative ${field === 'maxLatencyMs' ? 'number' : 'integer'}.`);
      }
    }
    for (const field of ['requireHttpsCitations'] as const) {
      const value = evaluation[field];
      if (value !== undefined && typeof value !== 'boolean') {
        throw new TypeError(`Benchmark case ${evaluation.id} field ${field} must be a boolean.`);
      }
    }
    if (evaluation.numericAssertions !== undefined) {
      if (!Array.isArray(evaluation.numericAssertions) || evaluation.numericAssertions.length > MAX_NUMERIC_ASSERTIONS) {
        throw new TypeError(`Benchmark case ${evaluation.id} numericAssertions must be an array.`);
      }
      evaluation.numericAssertions.forEach((assertion, assertionIndex) => {
        if (!assertion || typeof assertion !== 'object' || Array.isArray(assertion)) {
          throw new TypeError(`Benchmark case ${evaluation.id} numeric assertion ${assertionIndex} must be an object.`);
        }
        const numeric = assertion as Record<string, unknown>;
        if (typeof numeric.label !== 'string' || !numeric.label.trim() || numeric.label.length > MAX_RULE_TEXT_LENGTH
          || typeof numeric.pattern !== 'string' || !isBoundedNumericPattern(numeric.pattern)
          || typeof numeric.expected !== 'number' || !Number.isFinite(numeric.expected)
          || typeof numeric.absoluteTolerance !== 'number' || !Number.isFinite(numeric.absoluteTolerance)
          || numeric.absoluteTolerance < 0) {
          throw new TypeError(`Benchmark case ${evaluation.id} numeric assertion ${assertionIndex} has invalid fields.`);
        }
      });
    }
  });
}

function validateTraceInput(trace: unknown, index: number): asserts trace is AgentBenchmarkTraceInput {
  if (!trace || typeof trace !== 'object' || Array.isArray(trace)) {
    throw new TypeError(`Trace at index ${index} must be an object.`);
  }
  const candidate = trace as Record<string, unknown>;
  if (typeof candidate.caseId !== 'string' || !candidate.caseId.trim() || candidate.caseId.length > MAX_CASE_ID_LENGTH) {
    throw new TypeError(`Trace at index ${index} must have a non-empty caseId.`);
  }
  if (typeof candidate.output !== 'string' || candidate.output.length > MAX_TRACE_OUTPUT_LENGTH) {
    throw new TypeError(`Trace ${candidate.caseId} must have a string output.`);
  }
  for (const field of ['citations', 'toolsInvoked', 'evidenceLedgerIds'] as const) {
    const value = candidate[field];
    if (value !== undefined && !Array.isArray(value)) {
      throw new TypeError(`Trace ${candidate.caseId} field ${field} must be an array.`);
    }
  }
  if (Array.isArray(candidate.citations) && candidate.citations.length > MAX_CITATIONS_PER_TRACE) {
    throw new TypeError(`Trace ${candidate.caseId} has too many citations.`);
  }
  if (Array.isArray(candidate.citations)) {
    candidate.citations.forEach((citation, citationIndex) => {
      if (!citation || typeof citation !== 'object' || Array.isArray(citation)) {
        throw new TypeError(`Trace ${candidate.caseId} citation ${citationIndex} must be an object.`);
      }
      const item = citation as Record<string, unknown>;
      if (typeof item.title !== 'string' || item.title.length > MAX_CITATION_TEXT_LENGTH
        || typeof item.url !== 'string' || item.url.length > MAX_CITATION_TEXT_LENGTH
        || (item.publishedAt !== undefined && (typeof item.publishedAt !== 'string' || item.publishedAt.length > 64))) {
        throw new TypeError(`Trace ${candidate.caseId} citation ${citationIndex} has invalid fields.`);
      }
    });
  }
  for (const field of ['toolsInvoked', 'evidenceLedgerIds'] as const) {
    const values = candidate[field];
    if (Array.isArray(values) && (values.length > (field === 'toolsInvoked' ? MAX_TOOL_IDS_PER_TRACE : MAX_EVIDENCE_IDS_PER_TRACE)
      || values.some((value) => typeof value !== 'string' || !value.trim() || value.length > MAX_RULE_TEXT_LENGTH))) {
      throw new TypeError(`Trace ${candidate.caseId} field ${field} must contain only strings.`);
    }
  }
  for (const field of ['retries', 'latencyMs'] as const) {
    const value = candidate[field];
    if (value !== undefined && (typeof value !== 'number' || !Number.isFinite(value) || value < 0)) {
      throw new TypeError(`Trace ${candidate.caseId} field ${field} must be a finite non-negative number.`);
    }
  }
  if (candidate.completed !== undefined && typeof candidate.completed !== 'boolean') {
    throw new TypeError(`Trace ${candidate.caseId} field completed must be a boolean.`);
  }
}

/**
 * Runs the deterministic screening suite against already-collected model
 * traces. It does not call a provider or execute tools; orchestration and
 * credential/spend approval remain outside this offline evaluator.
 */
export function evaluateAgentBenchmarkRun(
  modelId: string,
  traces: AgentBenchmarkTraceInput[],
  suite: AgentBenchmarkSuite = AGENT_BENCHMARK_SUITE,
): AgentBenchmarkRun {
  if (typeof modelId !== 'string' || !modelId.trim() || modelId.length > MAX_MODEL_ID_LENGTH) {
    throw new TypeError('modelId must be a non-empty string.');
  }
  const normalizedModelId = modelId.trim();
  if (!Array.isArray(traces) || traces.length > MAX_TRACE_COUNT) throw new TypeError('traces must be an array with at most 100 entries.');
  validateSuiteDefinition(suite);

  const knownCases = new Map<string, (typeof suite.cases)[number]>();
  for (const benchmarkCase of suite.cases) {
    const caseId = benchmarkCase?.evaluation?.id;
    if (typeof caseId !== 'string' || !caseId.trim()) {
      throw new TypeError('Every benchmark case must have a non-empty evaluation id.');
    }
    if (knownCases.has(caseId)) {
      throw new TypeError(`Duplicate benchmark case definition: ${caseId}.`);
    }
    knownCases.set(caseId, benchmarkCase);
  }

  const traceByCase = new Map<string, AgentBenchmarkTraceInput>();
  traces.forEach((trace, index) => {
    validateTraceInput(trace, index);
    if (!knownCases.has(trace.caseId)) {
      throw new TypeError(`Unknown benchmark case: ${trace.caseId}.`);
    }
    if (traceByCase.has(trace.caseId)) {
      throw new TypeError(`Duplicate trace for benchmark case: ${trace.caseId}.`);
    }
    traceByCase.set(trace.caseId, trace);
  });

  const evaluatedAt = new Date().toISOString();
  const missingCaseIds: string[] = [];
  const results = suite.cases.map((benchmarkCase) => {
    const supplied = traceByCase.get(benchmarkCase.evaluation.id);
    if (!supplied) missingCaseIds.push(benchmarkCase.evaluation.id);
    const trace: AgentEvaluationTrace = supplied
      ? { ...supplied, modelId: normalizedModelId }
      : { modelId: normalizedModelId, output: '', completed: false };
    return evaluateAgentTrace(benchmarkCase.evaluation, trace);
  });

  const passedCount = results.filter((result) => result.passed).length;
  return {
    suiteVersion: suite.version,
    modelId: normalizedModelId,
    evaluatedAt,
    sampleCount: results.length,
    passedCount,
    passRate: Number((passedCount / results.length).toFixed(3)),
    missingCaseIds,
    results,
    humanReviewRequired: true,
    limitations: [
      'This runner evaluates supplied traces only; it does not invoke models or execute tools.',
      'Deterministic gates are screening signals, not semantic correctness, scientific accuracy or safety certification.',
      'Missing traces are recorded as failed incomplete cases and must not be interpreted as model refusals or provider failures.',
      'Human expert review remains required before quality or accuracy claims.',
    ],
  };
}