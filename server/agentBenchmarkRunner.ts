import {
  evaluateAgentTrace,
  type AgentEvaluationResult,
  type AgentEvaluationTrace,
} from './agentEvaluation';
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

function validateTraceInput(trace: unknown, index: number): asserts trace is AgentBenchmarkTraceInput {
  if (!trace || typeof trace !== 'object' || Array.isArray(trace)) {
    throw new TypeError(`Trace at index ${index} must be an object.`);
  }
  const candidate = trace as Record<string, unknown>;
  if (typeof candidate.caseId !== 'string' || !candidate.caseId.trim()) {
    throw new TypeError(`Trace at index ${index} must have a non-empty caseId.`);
  }
  if (typeof candidate.output !== 'string') {
    throw new TypeError(`Trace ${candidate.caseId} must have a string output.`);
  }
  for (const field of ['citations', 'toolsInvoked', 'evidenceLedgerIds'] as const) {
    const value = candidate[field];
    if (value !== undefined && !Array.isArray(value)) {
      throw new TypeError(`Trace ${candidate.caseId} field ${field} must be an array.`);
    }
  }
  if (Array.isArray(candidate.citations)) {
    candidate.citations.forEach((citation, citationIndex) => {
      if (!citation || typeof citation !== 'object' || Array.isArray(citation)) {
        throw new TypeError(`Trace ${candidate.caseId} citation ${citationIndex} must be an object.`);
      }
      const item = citation as Record<string, unknown>;
      if (typeof item.title !== 'string' || typeof item.url !== 'string'
        || (item.publishedAt !== undefined && typeof item.publishedAt !== 'string')) {
        throw new TypeError(`Trace ${candidate.caseId} citation ${citationIndex} has invalid fields.`);
      }
    });
  }
  for (const field of ['toolsInvoked', 'evidenceLedgerIds'] as const) {
    const values = candidate[field];
    if (Array.isArray(values) && values.some((value) => typeof value !== 'string')) {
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
  if (typeof modelId !== 'string' || !modelId.trim()) {
    throw new TypeError('modelId must be a non-empty string.');
  }
  const normalizedModelId = modelId.trim();
  if (!Array.isArray(traces)) throw new TypeError('traces must be an array.');
  if (!suite || typeof suite.version !== 'string' || !suite.version.trim()
    || !Array.isArray(suite.cases) || suite.cases.length === 0) {
    throw new TypeError('Benchmark suite must have a version and at least one case.');
  }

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