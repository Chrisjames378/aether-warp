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
  const normalizedModelId = modelId.trim();
  if (!normalizedModelId) throw new TypeError('modelId must be a non-empty string.');
  if (!Array.isArray(traces)) throw new TypeError('traces must be an array.');
  if (!suite.version.trim() || suite.cases.length === 0) {
    throw new TypeError('Benchmark suite must have a version and at least one case.');
  }

  const knownCases = new Map(suite.cases.map((item) => [item.evaluation.id, item]));
  const traceByCase = new Map<string, AgentBenchmarkTraceInput>();

  for (const trace of traces) {
    if (!trace || typeof trace.caseId !== 'string' || !knownCases.has(trace.caseId)) {
      throw new TypeError(`Unknown benchmark case: ${trace?.caseId ?? 'undefined'}.`);
    }
    if (traceByCase.has(trace.caseId)) {
      throw new TypeError(`Duplicate trace for benchmark case: ${trace.caseId}.`);
    }
    traceByCase.set(trace.caseId, trace);
  }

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
