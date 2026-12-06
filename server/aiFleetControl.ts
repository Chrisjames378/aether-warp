export type FleetProvider =
  | 'OpenAI'
  | 'OpenRouter'
  | 'Groq'
  | 'Anthropic'
  | 'DeepSeek'
  | 'Mistral'
  | 'Google Gemini'
  | 'Local Ollama';

export interface ProviderAttempt {
  provider: FleetProvider;
  modelId: string;
  success: boolean;
  latencyMs: number;
  statusCode?: number;
  countsTowardCircuit?: boolean;
  at: string;
}

interface ProviderStats {
  attempts: number;
  successes: number;
  failures: number;
  consecutiveFailures: number;
  averageLatencyMs: number;
  lastLatencyMs: number | null;
  lastSuccessAt: string | null;
  lastFailureAt: string | null;
  lastStatusCode: number | null;
  circuitOpenUntil: number;
}

const FAILURE_THRESHOLD = 4;
const CIRCUIT_COOLDOWN_MS = 60_000;
const MAX_HISTORY = 100;
const stats = new Map<FleetProvider, ProviderStats>();
const history: ProviderAttempt[] = [];

function emptyStats(): ProviderStats {
  return {
    attempts: 0,
    successes: 0,
    failures: 0,
    consecutiveFailures: 0,
    averageLatencyMs: 0,
    lastLatencyMs: null,
    lastSuccessAt: null,
    lastFailureAt: null,
    lastStatusCode: null,
    circuitOpenUntil: 0,
  };
}

export function recordProviderAttempt(attempt: ProviderAttempt, now = Date.now()): void {
  const current = stats.get(attempt.provider) ?? emptyStats();
  current.attempts += 1;
  current.lastLatencyMs = Number.isFinite(attempt.latencyMs)
    ? Math.max(0, Math.round(attempt.latencyMs))
    : 0;
  current.averageLatencyMs = Math.round(
    current.averageLatencyMs +
      (current.lastLatencyMs - current.averageLatencyMs) / current.attempts,
  );
  if (attempt.success) {
    current.successes += 1;
    current.consecutiveFailures = 0;
    current.lastSuccessAt = attempt.at;
    current.lastStatusCode = null;
    current.circuitOpenUntil = 0;
  } else {
    current.failures += 1;
    if (attempt.countsTowardCircuit !== false) {
      current.consecutiveFailures += 1;
      if (current.consecutiveFailures >= FAILURE_THRESHOLD) {
        current.circuitOpenUntil = now + CIRCUIT_COOLDOWN_MS;
      }
    }
    current.lastFailureAt = attempt.at;
    current.lastStatusCode = attempt.statusCode ?? null;
  }
  stats.set(attempt.provider, current);
  history.push({ ...attempt });
  if (history.length > MAX_HISTORY) history.splice(0, history.length - MAX_HISTORY);
}

export function isProviderCircuitOpen(provider: FleetProvider, now = Date.now()): boolean {
  const current = stats.get(provider);
  return Boolean(current && current.circuitOpenUntil > now);
}

export function getAiFleetSnapshot(now = Date.now()) {
  const providers = Array.from(stats.entries()).map(([provider, value]) => ({
    provider,
    ...value,
    circuitOpen: value.circuitOpenUntil > now,
    circuitRetryAt:
      value.circuitOpenUntil > now
        ? new Date(value.circuitOpenUntil).toISOString()
        : null,
    successRate:
      value.attempts > 0
        ? Number(((value.successes / value.attempts) * 100).toFixed(1))
        : null,
  }));
  return {
    generatedAt: new Date(now).toISOString(),
    policy: {
      failureThreshold: FAILURE_THRESHOLD,
      cooldownMs: CIRCUIT_COOLDOWN_MS,
      historyLimit: MAX_HISTORY,
    },
    totals: {
      attempts: providers.reduce((sum, item) => sum + item.attempts, 0),
      successes: providers.reduce((sum, item) => sum + item.successes, 0),
      failures: providers.reduce((sum, item) => sum + item.failures, 0),
      openCircuits: providers.filter((item) => item.circuitOpen).length,
    },
    providers,
    recentAttempts: history.slice(-20).reverse(),
  };
}

export function resetAiFleetTelemetry(): void {
  stats.clear();
  history.length = 0;
}
