import {
  AgentCycleCheckpoint,
  isValidAgentCycleCheckpoint,
} from '../../../server/agentCycleJournal';

interface StorageTransaction {
  get<T = unknown>(key: string): Promise<T | undefined>;
  put(key: string, value: unknown): Promise<void>;
}
interface DurableStorage {
  transaction<T>(closure: (transaction: StorageTransaction) => Promise<T>): Promise<T>;
}
interface DurableObjectState { storage: DurableStorage; }
interface DurableObjectId {}
interface DurableObjectNamespace {
  idFromName(name: string): DurableObjectId;
  get(id: DurableObjectId): { fetch(request: Request): Promise<Response> };
}
interface Env {
  AGENT_CYCLE_JOURNAL: DurableObjectNamespace;
  JOURNAL_AUTH_TOKEN: string;
}

interface Lease {
  ownerId: string;
  fencingToken: number;
  expiresAt: number;
}
const ROUTE = '/v1/agent-cycle-journal';
const OBJECT_NAME = 'aether-warp-agent-cycle-journal-v1';
const REVISION_KEY = 'revision:v1';
const JOURNAL_KEY = 'journal:v1';
const LEASE_KEY = 'lease:v1';
const RECOVERY_REASON = 'An operator recovered this cycle after acquiring the exclusive journal lease; automatic replay was withheld.';
const LEASE_EPOCH_KEY = 'lease-epoch:v1';
const MAX_BODY_BYTES = 64 * 1024;
const MAX_RECORDS = 20;
const MIN_LEASE_TTL_MS = 5_000;
const MAX_LEASE_TTL_MS = 300_000;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store, max-age=0',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
    },
  });
}

function constantTimeEqual(left: string, right: string): boolean {
  const length = Math.max(left.length, right.length);
  let mismatch = left.length ^ right.length;
  for (let i = 0; i < length; i += 1) mismatch |= (left.charCodeAt(i) || 0) ^ (right.charCodeAt(i) || 0);
  return mismatch === 0;
}

function validJournal(value: unknown): value is AgentCycleCheckpoint[] {
  if (!Array.isArray(value) || value.length > MAX_RECORDS || !value.every(isValidAgentCycleCheckpoint)) return false;
  return new Set(value.map((entry) => entry.cycleId)).size === value.length;
}
function validRevision(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}
function validLease(value: unknown): value is Lease {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  return Object.keys(item).length === 3
    && typeof item.ownerId === 'string' && item.ownerId.length >= 8 && item.ownerId.length <= 128
    && validRevision(item.fencingToken) && item.fencingToken > 0
    && validRevision(item.expiresAt) && item.expiresAt > 0;
}
function validLeaseRequest(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  if (Object.keys(item).some((key) => !['action', 'ownerId', 'fencingToken', 'ttlMs'].includes(key))) return false;
  if (item.action !== 'acquire' && item.action !== 'heartbeat' && item.action !== 'release') return false;
  if (typeof item.ownerId !== 'string' || item.ownerId.length < 8 || item.ownerId.length > 128) return false;
  if (item.action === 'acquire') return validRevision(item.ttlMs) && item.ttlMs >= MIN_LEASE_TTL_MS && item.ttlMs <= MAX_LEASE_TTL_MS;
  return validRevision(item.fencingToken) && item.fencingToken > 0
    && (item.ttlMs === undefined || (validRevision(item.ttlMs) && item.ttlMs >= MIN_LEASE_TTL_MS && item.ttlMs <= MAX_LEASE_TTL_MS));
}

export class AgentCycleJournalObject {
  constructor(private readonly state: DurableObjectState, private readonly now: () => number = Date.now) {}

  private async read(transaction: StorageTransaction): Promise<{ revision: number; journal: AgentCycleCheckpoint[] }> {
    const [revision, journal] = await Promise.all([
      transaction.get<unknown>(REVISION_KEY), transaction.get<unknown>(JOURNAL_KEY),
    ]);
    if (revision === undefined && journal === undefined) return { revision: 0, journal: [] };
    if (!validRevision(revision) || !validJournal(journal)) throw new Error('Persisted journal is invalid; refusing to reset or overwrite it.');
    return { revision, journal };
  }

  private async lease(transaction: StorageTransaction): Promise<Lease | null> {
    const [storedLease, epoch] = await Promise.all([
      transaction.get<unknown>(LEASE_KEY), transaction.get<unknown>(LEASE_EPOCH_KEY),
    ]);
    if (storedLease === undefined && epoch === undefined) return null;
    if (storedLease !== null && storedLease !== undefined && !validLease(storedLease)) throw new Error('Persisted lease is invalid; refusing recovery.');
    if (epoch !== undefined && !validRevision(epoch)) throw new Error('Persisted lease epoch is invalid; refusing recovery.');
    return storedLease === null || storedLease === undefined ? null : storedLease as Lease;
  }

  private async handleLease(request: Request): Promise<Response> {
    if (request.method === 'GET') {
      try {
        const current = await this.state.storage.transaction((tx) => this.lease(tx));
        return json({ lease: current && current.expiresAt > this.now() ? current : null });
      } catch { return json({ error: 'Lease state unavailable or invalid' }, 503); }
    }
    if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
    try {
      const length = Number(request.headers.get('content-length') || '0');
      if (length > 4_096) return json({ error: 'Request too large' }, 413);
      const raw = await request.text();
      if (new TextEncoder().encode(raw).byteLength > 4_096) return json({ error: 'Request too large' }, 413);
      let payload: unknown;
      try { payload = JSON.parse(raw); } catch { return json({ error: 'Invalid JSON' }, 400); }
      if (!validLeaseRequest(payload)) return json({ error: 'Invalid lease request' }, 400);
      const result = await this.state.storage.transaction(async (tx) => {
        const current = await this.lease(tx);
        const now = this.now();
        const active = current && current.expiresAt > now ? current : null;
        if (payload.action === 'acquire') {
          if (active && active.ownerId !== payload.ownerId) return { acquired: false, lease: active };
          let fencingToken = active?.fencingToken;
          if (!active) {
            const epoch = await tx.get<unknown>(LEASE_EPOCH_KEY);
            if (epoch !== undefined && !validRevision(epoch)) throw new Error('Invalid fencing epoch');
            if ((epoch ?? 0) >= Number.MAX_SAFE_INTEGER) throw new Error('Fencing epoch exhausted');
            fencingToken = (epoch ?? 0) + 1;
            await tx.put(LEASE_EPOCH_KEY, fencingToken);
          }
          const next = { ownerId: payload.ownerId as string, fencingToken: fencingToken!, expiresAt: now + (payload.ttlMs as number) };
          await tx.put(LEASE_KEY, next);
          return { acquired: true, lease: next };
        }
        if (!active || active.ownerId !== payload.ownerId || active.fencingToken !== payload.fencingToken) {
          return { acquired: false, lease: active };
        }
        if (payload.action === 'heartbeat') {
          const next = { ...active, expiresAt: now + (typeof payload.ttlMs === 'number' ? payload.ttlMs : 30_000) };
          await tx.put(LEASE_KEY, next);
          return { acquired: true, lease: next };
        }
        await tx.put(LEASE_KEY, null);
        return { acquired: true, lease: null };
      });
      return json(result, result.acquired ? 200 : 409);
    } catch { return json({ error: 'Lease operation failed; state was not reset' }, 503); }
  }

  private async handleRecovery(request: Request): Promise<Response> {
    if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
    try {
      const length = Number(request.headers.get('content-length') || '0');
      if (length > 4_096) return json({ error: 'Request too large' }, 413);
      const raw = await request.text();
      if (new TextEncoder().encode(raw).byteLength > 4_096) return json({ error: 'Request too large' }, 413);
      let payload: Record<string, unknown>;
      try { payload = JSON.parse(raw) as Record<string, unknown>; } catch { return json({ error: 'Invalid JSON' }, 400); }
      if (!payload || Array.isArray(payload)
        || Object.keys(payload).some((key) => !['ownerId', 'fencingToken', 'recoveredAt', 'confirm'].includes(key))
        || payload.confirm !== 'RECOVER_ABANDONED_CYCLES'
        || typeof payload.ownerId !== 'string' || payload.ownerId.length < 8 || payload.ownerId.length > 128
        || !validRevision(payload.fencingToken) || payload.fencingToken <= 0
        || typeof payload.recoveredAt !== 'string' || !/^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d{1,3})?Z$/.test(payload.recoveredAt)
        || !Number.isFinite(Date.parse(payload.recoveredAt))) return json({ error: 'Invalid explicit recovery request' }, 400);
      const result = await this.state.storage.transaction(async (tx) => {
        const [current, activeLease] = await Promise.all([this.read(tx), this.lease(tx)]);
        if (!activeLease || activeLease.expiresAt <= this.now()
          || activeLease.ownerId !== payload.ownerId || activeLease.fencingToken !== payload.fencingToken) {
          throw new Error('Recovery requires the current unexpired journal lease.');
        }
        const recoveredCycleIds: string[] = [];
        const journal = current.journal.map((entry) => {
          if (entry.status !== 'running') return entry;
          recoveredCycleIds.push(entry.cycleId);
          return {
            ...entry,
            status: 'interrupted' as const,
            activeStage: null,
            updatedAt: payload.recoveredAt as string,
            recoveredAt: payload.recoveredAt as string,
            lastError: 'An operator recovered this cycle after acquiring the exclusive journal lease; automatic replay was withheld.',
            completedStages: [...entry.completedStages],
          };
        });
        if (recoveredCycleIds.length === 0) return { recoveredCycleIds, snapshot: current };
        if (!validJournal(journal)) throw new Error('Recovered journal failed validation.');
        if (current.revision === Number.MAX_SAFE_INTEGER) throw new Error('Revision exhausted');
        const snapshot = { revision: current.revision + 1, journal };
        await tx.put(JOURNAL_KEY, snapshot.journal);
        await tx.put(REVISION_KEY, snapshot.revision);
        return { recoveredCycleIds, snapshot };
      });
      return json(result);
    } catch { return json({ error: 'Journal recovery failed; state was not reset' }, 503); }
  }

  async fetch(request: Request): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (path === '/internal/lease') return this.handleLease(request);
    if (path === '/internal/recover') return this.handleRecovery(request);
    if (path !== '/internal/journal') return json({ error: 'Not found' }, 404);
    if (request.method === 'GET') {
      try { return json(await this.state.storage.transaction((tx) => this.read(tx))); }
      catch { return json({ error: 'Journal storage unavailable or invalid' }, 503); }
    }
    if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
    try {
      const length = Number(request.headers.get('content-length') || '0');
      if (length > MAX_BODY_BYTES) return json({ error: 'Request too large' }, 413);
      const raw = await request.text();
      if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) return json({ error: 'Request too large' }, 413);
      let payload: Record<string, unknown>;
      try { payload = JSON.parse(raw) as Record<string, unknown>; } catch { return json({ error: 'Invalid JSON' }, 400); }
      if (!payload || Array.isArray(payload) || Object.keys(payload).some((key) => !['expectedRevision', 'journal', 'ownerId', 'fencingToken'].includes(key))
        || !validRevision(payload.expectedRevision) || !validJournal(payload.journal)
        || typeof payload.ownerId !== 'string' || payload.ownerId.length < 8 || payload.ownerId.length > 128
        || !validRevision(payload.fencingToken) || payload.fencingToken <= 0) return json({ error: 'Invalid fenced journal write payload' }, 400);
      const result = await this.state.storage.transaction(async (tx) => {
        const [current, activeLease] = await Promise.all([this.read(tx), this.lease(tx)]);
        if (!activeLease || activeLease.expiresAt <= this.now()
          || activeLease.ownerId !== payload.ownerId || activeLease.fencingToken !== payload.fencingToken) {
          throw new Error('Journal lease is missing, expired, or fenced by a newer owner.');
        }
        if (current.revision !== payload.expectedRevision) return { committed: false, snapshot: current };
        if (current.revision === Number.MAX_SAFE_INTEGER) throw new Error('Revision exhausted');
        const snapshot = { revision: current.revision + 1, journal: payload.journal as AgentCycleCheckpoint[] };
        await tx.put(JOURNAL_KEY, snapshot.journal);
        await tx.put(REVISION_KEY, snapshot.revision);
        return { committed: true, snapshot };
      });
      return json(result, result.committed ? 200 : 409);
    } catch { return json({ error: 'Journal write failed; state was not reset' }, 503); }
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const isLease = url.pathname === `${ROUTE}/lease`;
    const isRecovery = url.pathname === `${ROUTE}/recover`;
    if (url.pathname !== ROUTE && !isLease && !isRecovery) return json({ error: 'Not found' }, 404);
    if (request.method !== 'GET' && request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
    const configuredToken = env.JOURNAL_AUTH_TOKEN;
    if (typeof configuredToken !== 'string' || configuredToken.length < 32) return json({ error: 'Service authentication is not configured' }, 503);
    const authorization = request.headers.get('authorization') || '';
    const supplied = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
    if (!constantTimeEqual(supplied, configuredToken)) return json({ error: 'Unauthorized' }, 401);
    if (request.method === 'POST') {
      if (!(request.headers.get('content-type') || '').toLowerCase().startsWith('application/json')) return json({ error: 'JSON content type required' }, 415);
      const length = Number(request.headers.get('content-length') || '0');
      if (length > (isLease || isRecovery ? 4_096 : MAX_BODY_BYTES)) return json({ error: 'Request too large' }, 413);
    }
    try {
      const id = env.AGENT_CYCLE_JOURNAL.idFromName(OBJECT_NAME);
      const stub = env.AGENT_CYCLE_JOURNAL.get(id);
      const forwarded = new URL(request.url);
      forwarded.pathname = isLease ? '/internal/lease' : isRecovery ? '/internal/recover' : '/internal/journal';
      return stub.fetch(new Request(forwarded, request));
    } catch { return json({ error: 'Journal service unavailable' }, 503); }
  },
};
