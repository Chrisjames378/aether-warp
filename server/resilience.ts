import { CircuitBreakerSnapshot } from '../src/shared/warpTypes';

export interface CircuitOptions {
  failureThreshold?: number;
  cooldownMs?: number;
}

interface InternalBreakerState {
  state: 'closed' | 'open' | 'half-open';
  consecutiveFailures: number;
  totalFailures: number;
  totalSuccesses: number;
  lastError: string | null;
  openedAtMs: number | null;
}

const DEFAULT_THRESHOLD = 3;
const DEFAULT_COOLDOWN_MS = 30_000;

export class ProviderResilienceRegistry {
  private readonly breakers = new Map<string, InternalBreakerState>();
  private readonly failureThreshold: number;
  private readonly cooldownMs: number;

  constructor(options: CircuitOptions = {}) {
    this.failureThreshold = options.failureThreshold ?? DEFAULT_THRESHOLD;
    this.cooldownMs = options.cooldownMs ?? DEFAULT_COOLDOWN_MS;
  }

  private getOrCreate(provider: string): InternalBreakerState {
    let record = this.breakers.get(provider);
    if (!record) {
      record = {
        state: 'closed',
        consecutiveFailures: 0,
        totalFailures: 0,
        totalSuccesses: 0,
        lastError: null,
        openedAtMs: null,
      };
      this.breakers.set(provider, record);
    }
    return record;
  }

  canExecute(provider: string, nowMs = Date.now()): boolean {
    const record = this.getOrCreate(provider);
    if (record.state === 'closed') return true;
    if (record.state === 'open') {
      if (record.openedAtMs !== null && nowMs - record.openedAtMs >= this.cooldownMs) {
        record.state = 'half-open';
        return true;
      }
      return false;
    }
    return true;
  }

  recordSuccess(provider: string): void {
    const record = this.getOrCreate(provider);
    record.state = 'closed';
    record.consecutiveFailures = 0;
    record.totalSuccesses += 1;
    record.openedAtMs = null;
    record.lastError = null;
  }

  recordFailure(provider: string, errorMessage: string, nowMs = Date.now()): void {
    const record = this.getOrCreate(provider);
    record.consecutiveFailures += 1;
    record.totalFailures += 1;
    record.lastError = errorMessage.slice(0, 240);
    if (
      record.state === 'half-open' ||
      record.consecutiveFailures >= this.failureThreshold
    ) {
      record.state = 'open';
      record.openedAtMs = nowMs;
    }
  }

  reset(provider?: string): void {
    if (provider) {
      this.breakers.delete(provider);
    } else {
      this.breakers.clear();
    }
  }

  getSnapshot(provider: string, nowMs = Date.now()): CircuitBreakerSnapshot {
    const record = this.getOrCreate(provider);
    const cooldownRemainingMs =
      record.state === 'open' && record.openedAtMs !== null
        ? Math.max(0, this.cooldownMs - (nowMs - record.openedAtMs))
        : 0;
    return {
      provider,
      state:
        record.state === 'open' && cooldownRemainingMs === 0
          ? 'half-open'
          : record.state,
      failures: record.totalFailures,
      successes: record.totalSuccesses,
      lastError: record.lastError,
      openedAt: record.openedAtMs ? new Date(record.openedAtMs).toISOString() : null,
      cooldownRemainingMs,
    };
  }

  listAllSnapshots(providers?: readonly string[]): CircuitBreakerSnapshot[] {
    const names = new Set<string>([
      ...(providers ?? []),
      ...Array.from(this.breakers.keys()),
    ]);
    return Array.from(names).map((p) => this.getSnapshot(p));
  }
}

export const providerResilience = new ProviderResilienceRegistry();

export function isRetryableError(err: unknown): boolean {
  const status =
    typeof err === 'object' && err !== null && 'statusCode' in err
      ? Number((err as { statusCode?: unknown }).statusCode)
      : typeof err === 'object' && err !== null && 'status' in err
        ? Number((err as { status?: unknown }).status)
        : 0;

  if (status === 400 || status === 401 || status === 402 || status === 403 || status === 404) {
    return false;
  }
  if (status === 429 || status >= 500) return true;

  const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
  if (msg.includes('not configured') || msg.includes('invalid api key') || msg.includes('unauthorized')) {
    return false;
  }
  return msg.includes('timeout') || msg.includes('network') || msg.includes('econn') || status === 0;
}

export async function executeWithResilience<T>(
  provider: string,
  operation: () => Promise<T>,
  options: {
    registry?: ProviderResilienceRegistry;
    maxRetries?: number;
    baseDelayMs?: number;
  } = {},
): Promise<T> {
  const registry = options.registry ?? providerResilience;
  const maxRetries = Math.max(0, options.maxRetries ?? 1);
  const baseDelayMs = Math.max(10, options.baseDelayMs ?? 120);

  if (!registry.canExecute(provider)) {
    throw new Error(`Circuit open for ${provider}; failing fast to next backup route.`);
  }

  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const value = await operation();
      registry.recordSuccess(provider);
      return value;
    } catch (err) {
      lastErr = err;
      if (attempt < maxRetries && isRetryableError(err)) {
        await new Promise((r) => setTimeout(r, baseDelayMs * (attempt + 1)));
        continue;
      }
      const msg = err instanceof Error ? err.message : String(err || 'Upstream error');
      registry.recordFailure(provider, msg);
      throw err;
    }
  }
  throw lastErr;
}
