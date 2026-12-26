import {
  AgentCycleCheckpoint,
  getAgentCycleJournalSnapshot,
  isValidAgentCycleCheckpoint,
} from './agentCycleJournal';
import {
  AgentCycleJournalStore,
  AgentCycleJournalWriteResult,
  VersionedAgentCycleJournal,
} from './agentCycleJournalStore';

export interface CloudflareAgentJournalClientOptions {
  workerUrl: string;
  authToken: string;
  fetcher?: typeof fetch;
  timeoutMs?: number;
}

const MAX_RESPONSE_BYTES = 64 * 1024;
const DEFAULT_TIMEOUT_MS = 5_000;

export interface AgentJournalLease { ownerId: string; fencingToken: number; expiresAt: number; }

function validateOptions(options: CloudflareAgentJournalClientOptions): URL {
  if (typeof options.authToken !== 'string' || options.authToken.length < 32) {
    throw new TypeError('Agent journal authentication token must contain at least 32 characters.');
  }
  if (!Number.isSafeInteger(options.timeoutMs ?? DEFAULT_TIMEOUT_MS)
    || (options.timeoutMs ?? DEFAULT_TIMEOUT_MS) < 250
    || (options.timeoutMs ?? DEFAULT_TIMEOUT_MS) > 30_000) {
    throw new TypeError('Agent journal timeout must be between 250 and 30000 milliseconds.');
  }
  let url: URL;
  try {
    url = new URL(options.workerUrl);
  } catch {
    throw new TypeError('Agent journal Worker URL must be a valid HTTPS origin.');
  }
  if (url.protocol !== 'https:' || !url.hostname || url.username || url.password
    || url.search || url.hash || (url.pathname !== '/' && url.pathname !== '')) {
    throw new TypeError('Agent journal Worker URL must be a bare HTTPS origin without credentials, path, query, or fragment.');
  }
  return url;
}

function validSnapshot(value: unknown): value is VersionedAgentCycleJournal {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  if (Object.keys(item).some((key) => !['revision', 'journal'].includes(key))
    || !Number.isSafeInteger(item.revision) || (item.revision as number) < 0
    || !Array.isArray(item.journal) || item.journal.length > 20
    || !item.journal.every(isValidAgentCycleCheckpoint)) return false;
  const ids = new Set((item.journal as AgentCycleCheckpoint[]).map((entry) => entry.cycleId));
  return ids.size === item.journal.length;
}

function clone(snapshot: VersionedAgentCycleJournal): VersionedAgentCycleJournal {
  return { revision: snapshot.revision, journal: getAgentCycleJournalSnapshot(snapshot.journal) };
}

/**
 * Server-side client for the authenticated Cloudflare journal Worker.
 * Never construct this in browser code or expose authToken through Vite.
 */
export class CloudflareWorkerAgentCycleJournalStore implements AgentCycleJournalStore {
  private readonly endpoint: string;
  private readonly fetcher: typeof fetch;
  private readonly timeoutMs: number;
  private lease: AgentJournalLease | null = null;

  constructor(private readonly options: CloudflareAgentJournalClientOptions) {
    const origin = validateOptions(options);
    this.endpoint = new URL('/v1/agent-cycle-journal', origin).toString();
    this.fetcher = options.fetcher ?? fetch;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  private async request(method: 'GET' | 'POST', body?: unknown, endpoint = this.endpoint): Promise<{
    response: Response;
    payload: unknown;
  }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetcher(endpoint, {
        method,
        headers: {
          authorization: `Bearer ${this.options.authToken}`,
          accept: 'application/json',
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        cache: 'no-store',
        redirect: 'error',
        signal: controller.signal,
      });
      const contentType = response.headers.get('content-type') ?? '';
      if (!contentType.toLowerCase().includes('application/json')) {
        throw new Error('Agent journal Worker returned a non-JSON response.');
      }
      const raw = await response.text();
      if (new TextEncoder().encode(raw).byteLength > MAX_RESPONSE_BYTES) {
        throw new Error('Agent journal Worker response exceeded the size limit.');
      }
      let payload: unknown;
      try {
        payload = JSON.parse(raw);
      } catch {
        throw new Error('Agent journal Worker returned invalid JSON.');
      }
      return { response, payload };
    } catch (error) {
      if (controller.signal.aborted) throw new Error('Agent journal Worker request timed out.');
      if (error instanceof Error && error.message.startsWith('Agent journal Worker')) throw error;
      throw new Error('Agent journal Worker request failed; local fallback is intentionally disabled.');
    } finally {
      clearTimeout(timer);
    }
  }

  async acquireLease(ownerId: string, ttlMs = 30_000): Promise<AgentJournalLease> {
    if (typeof ownerId !== 'string' || ownerId.length < 8 || ownerId.length > 128
      || !Number.isSafeInteger(ttlMs) || ttlMs < 5_000 || ttlMs > 300_000) {
      throw new TypeError('Agent journal lease owner or TTL is invalid.');
    }
    const endpoint = new URL('/v1/agent-cycle-journal/lease', this.endpoint).toString();
    const { response, payload } = await this.request('POST', { action: 'acquire', ownerId, ttlMs }, endpoint);
    if (!response.ok || !payload || typeof payload !== 'object' || (payload as Record<string, unknown>).acquired !== true) {
      throw new Error('Agent journal lease is held by another owner or unavailable.');
    }
    const lease = (payload as Record<string, unknown>).lease as AgentJournalLease;
    if (!lease || lease.ownerId !== ownerId || !Number.isSafeInteger(lease.fencingToken)
      || lease.fencingToken < 1 || !Number.isSafeInteger(lease.expiresAt)) {
      throw new Error('Agent journal Worker returned an invalid lease.');
    }
    this.lease = lease;
    return { ...lease };
  }

  async heartbeatLease(ttlMs = 30_000): Promise<AgentJournalLease> {
    const lease = this.lease;
    if (!lease) throw new Error('Agent journal lease has not been acquired.');
    const endpoint = new URL('/v1/agent-cycle-journal/lease', this.endpoint).toString();
    const { response, payload } = await this.request('POST', {
      action: 'heartbeat', ownerId: lease.ownerId, fencingToken: lease.fencingToken, ttlMs,
    }, endpoint);
    if (!response.ok || !payload || typeof payload !== 'object' || (payload as Record<string, unknown>).acquired !== true) {
      this.lease = null;
      throw new Error('Agent journal lease was lost; writes are now fenced.');
    }
    const next = (payload as Record<string, unknown>).lease as AgentJournalLease;
    if (!next || next.ownerId !== lease.ownerId || next.fencingToken !== lease.fencingToken) {
      this.lease = null;
      throw new Error('Agent journal lease identity changed; writes are now fenced.');
    }
    this.lease = next;
    return { ...next };
  }

  async releaseLease(): Promise<void> {
    const lease = this.lease;
    if (!lease) return;
    const endpoint = new URL('/v1/agent-cycle-journal/lease', this.endpoint).toString();
    const { response } = await this.request('POST', {
      action: 'release', ownerId: lease.ownerId, fencingToken: lease.fencingToken,
    }, endpoint);
    this.lease = null;
    if (!response.ok) throw new Error('Agent journal lease release was rejected.');
  }

  async recoverAbandonedCycles(recoveredAt = new Date().toISOString()): Promise<{ recoveredCycleIds: string[]; snapshot: VersionedAgentCycleJournal }> {
    const lease = this.lease;
    if (!lease || lease.expiresAt <= Date.now()) throw new Error('Explicit recovery requires an active journal lease.');
    if (!Number.isFinite(Date.parse(recoveredAt)) || !/^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d{1,3})?Z$/.test(recoveredAt)) {
      throw new TypeError('Recovery timestamp must be a valid UTC ISO timestamp.');
    }
    const endpoint = new URL('/v1/agent-cycle-journal/recover', this.endpoint).toString();
    const { response, payload } = await this.request('POST', {
      ownerId: lease.ownerId, fencingToken: lease.fencingToken, recoveredAt, confirm: 'RECOVER_ABANDONED_CYCLES',
    }, endpoint);
    if (!response.ok || !payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error(`Explicit agent journal recovery failed (HTTP ${response.status}).`);
    }
    const result = payload as Record<string, unknown>;
    if (!Array.isArray(result.recoveredCycleIds) || !result.recoveredCycleIds.every((id) => typeof id === 'string')
      || !validSnapshot(result.snapshot)) throw new Error('Worker returned an invalid recovery result.');
    return { recoveredCycleIds: [...result.recoveredCycleIds] as string[], snapshot: clone(result.snapshot) };
  }

  async read(): Promise<VersionedAgentCycleJournal> {
    const { response, payload } = await this.request('GET');
    if (!response.ok || !validSnapshot(payload)) {
      throw new Error(`Agent journal Worker read failed (HTTP ${response.status}) or returned an invalid snapshot.`);
    }
    return clone(payload);
  }

  async compareAndSwap(
    expectedRevision: number,
    nextJournal: readonly AgentCycleCheckpoint[],
  ): Promise<AgentCycleJournalWriteResult> {
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
      throw new TypeError('Agent cycle journal revision must be a non-negative safe integer.');
    }
    if (!Array.isArray(nextJournal) || nextJournal.length > 20
      || !nextJournal.every(isValidAgentCycleCheckpoint)) {
      throw new TypeError('Agent cycle journal contains invalid checkpoint records.');
    }
    const ids = new Set(nextJournal.map((entry) => entry.cycleId));
    if (ids.size !== nextJournal.length) throw new TypeError('Agent cycle journal contains duplicate cycle IDs.');

    const lease = this.lease;
    if (!lease) throw new Error('Agent journal writes require an active fenced lease.');
    if (lease.expiresAt <= Date.now()) {
      this.lease = null;
      throw new Error('Agent journal lease expired; writes are fenced until ownership is reacquired.');
    }
    const { response, payload } = await this.request('POST', {
      expectedRevision,
      journal: getAgentCycleJournalSnapshot(nextJournal),
      ownerId: lease.ownerId,
      fencingToken: lease.fencingToken,
    });
    if (response.status !== 200 && response.status !== 409) {
      throw new Error(`Agent journal Worker write failed (HTTP ${response.status}); no local fallback was attempted.`);
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('Agent journal Worker returned an invalid write result.');
    }
    const result = payload as Record<string, unknown>;
    if (Object.keys(result).some((key) => !['committed', 'snapshot'].includes(key))
      || typeof result.committed !== 'boolean' || !validSnapshot(result.snapshot)) {
      throw new Error('Agent journal Worker returned an invalid write result.');
    }
    if ((response.status === 200) !== result.committed
      || (result.committed && result.snapshot.revision !== expectedRevision + 1)
      || (!result.committed && result.snapshot.revision === expectedRevision)) {
      throw new Error('Agent journal Worker returned an inconsistent compare-and-swap result.');
    }
    return { committed: result.committed, snapshot: clone(result.snapshot) };
  }
}
