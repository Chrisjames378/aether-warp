import type { AgentEvaluationResult } from './agentEvaluation';

export interface AgentModelPerformanceSummary {
  modelId: string;
  sampleCount: number;
  passedCount: number;
  passRate: number;
  meanScreeningScore: number;
  gatePassRates: Record<string, number>;
  meanLatencyMs: number | null;
  meanRetries: number | null;
  eligibleForComparison: boolean;
  /** Accuracy is intentionally unavailable until outputs receive trusted labels. */
  accuracy: null;
  /** Cost is intentionally unavailable until invoice-grade usage data is attached. */
  costUsd: null;
  qualityVerified: false;
  limitations: string[];
}

export interface AgentModelPerformanceScorecard {
  minimumSamples: number;
  modelCount: number;
  totalEvaluations: number;
  models: AgentModelPerformanceSummary[];
}

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(3));
}

/**
 * Aggregates deterministic evaluation traces by model.
 * This is a regression-screening scorecard, not an accuracy leaderboard.
 */
export function buildAgentModelPerformanceScorecard(
  results: AgentEvaluationResult[],
  minimumSamples = 5,
): AgentModelPerformanceScorecard {
  if (!Number.isInteger(minimumSamples) || minimumSamples < 1 || minimumSamples > 10_000) {
    throw new RangeError('minimumSamples must be an integer between 1 and 10000.');
  }

  const grouped = new Map<string, AgentEvaluationResult[]>();
  for (const result of results) {
    const modelId = result.modelId.trim() || 'unknown';
    const group = grouped.get(modelId) ?? [];
    group.push(result);
    grouped.set(modelId, group);
  }

  const models = [...grouped.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([modelId, samples]): AgentModelPerformanceSummary => {
      const passedCount = samples.filter((sample) => sample.passed === true).length;
      const gateTotals = new Map<string, { passed: number; count: number }>();
      for (const sample of samples) {
        for (const gate of sample.gates) {
          const current = gateTotals.get(gate.id) ?? { passed: 0, count: 0 };
          current.count += 1;
          if (gate.passed === true) current.passed += 1;
          gateTotals.set(gate.id, current);
        }
      }

      const gatePassRates: Record<string, number> = {};
      for (const [gateId, counts] of [...gateTotals.entries()].sort(([a], [b]) => a.localeCompare(b))) {
        gatePassRates[gateId] = Number((counts.passed / counts.count).toFixed(3));
      }

      const latencies = samples
        .map((sample) => sample.latencyMs)
        .filter((value): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0);
      const retries = samples
        .map((sample) => sample.retries)
        .filter((value): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0);
      const screeningScores = samples
        .map((sample) => sample.score)
        .filter((value) => Number.isFinite(value) && value >= 0 && value <= 1);

      return {
        modelId,
        sampleCount: samples.length,
        passedCount,
        passRate: Number((passedCount / samples.length).toFixed(3)),
        meanScreeningScore: mean(screeningScores) ?? 0,
        gatePassRates,
        meanLatencyMs: mean(latencies),
        meanRetries: mean(retries),
        eligibleForComparison: samples.length >= minimumSamples,
        accuracy: null,
        costUsd: null,
        qualityVerified: false,
        limitations: [
          'Pass rate and screening score reflect configured deterministic gates, not semantic correctness or scientific accuracy.',
          'Model comparisons are provisional until every model is run against the same versioned cases and trusted human or deterministic gold labels.',
          'Latency and retry averages use only samples with valid observed metrics.',
          'Cost is unavailable until reliable provider usage and pricing data are attached.',
        ],
      };
    });

  return {
    minimumSamples,
    modelCount: models.length,
    totalEvaluations: results.length,
    models,
  };
}
