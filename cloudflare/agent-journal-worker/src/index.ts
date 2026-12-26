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
interface DurableObjectState {
  storage: DurableStorage;
}
interface DurableObjectId {}
interface DurableObjectNamespace {
  idFromName(name: string): DurableObjectId;
  get(id: DurableObjectId): { fetch(request: Request): Promise<Response> };
}
interface Env {
  AGENT_CYCLE_JOURNAL: DurableObjectNamespace;
  JOURNAL_AUTH_TOKEN: string;
}

const ROUTE = '/v1/agent-cycle-journal';
const OBJECT_NAME = 'aether-warp-agent-cycle-journal-v1';
const REVISION_KEY = 'revision:v1';
const JOURNAL_KEY = 'journal:v1';
const MAX_BODY_BYTES = 64 * 1024;
const MAX_RECORDS = 20;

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
  for (let i = 0; i < length; i += 1) {
    mismatch |= (left.charCodeAt(i) || 0) ^ (right.charCodeAt(i) || 0);
  }
  return mismatch === 0;
}

function validJournal(value: unknown): value is AgentCycleCheckpoint[] {
  if (!Array.isArray(value) || value.length > MAX_RECORDS || !value.every(isValidAgentCycleCheckpoint)) return false;
  const ids = new Set(value.map((entry) => entry.cycleId));
  return ids.size === value.length;
}

function validRevision(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

export class AgentCycleJournalObject {
  constructor(private readonly state: DurableObjectState) {}

  private async read(transaction: StorageTransaction): Promise<{ revision: number; journal: AgentCycleCheckpoint[] }> {
    const [revision, journal] = await Promise.all([
      transaction.get<unknown>(REVISION_KEY),
      transaction.get<unknown>(JOURNAL_KEY),
    ]);
    if (revision === undefined && journal === undefined) return { revision: 0, journal: [] };
    if (!validRevision(revision) || !validJournal(journal)) {
      throw new Error('Persisted journal is invalid; refusing to reset or overwrite it.');
    }
    return { revision, journal };
  }

  async fetch(request: Request): Promise<Response> {
    if (new URL(request.url).pathname !== '/internal/journal') return json({ error: 'Not found' }, 404);
    if (request.method === 'GET') {
      try {
        const snapshot = await this.state.storage.transaction((tx) => this.read(tx));
        return json(snapshot);
      } catch {
        return json({ error: 'Journal storage unavailable or invalid' }, 503);
      }
    }
    if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
    try {
      const length = Number(request.headers.get('content-length') || '0');
      if (length > MAX_BODY_BYTES) return json({ error: 'Request too large' }, 413);
      const raw = await request.text();
      if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) return json({ error: 'Request too large' }, 413);
      const payload = JSON.parse(raw) as Record<string, unknown>;
      if (!payload || Array.isArray(payload) || Object.keys(payload).some((key) => !['expectedRevision', 'journal'].includes(key))
        || !validRevision(payload.expectedRevision) || !validJournal(payload.journal)) {
        return json({ error: 'Invalid journal write payload' }, 400);
      }
      const result = await this.state.storage.transaction(async (tx) => {
        const current = await this.read(tx);
        if (current.revision !== payload.expectedRevision) {
          return { committed: false, snapshot: current };
        }
        if (current.revision === Number.MAX_SAFE_INTEGER) throw new Error('Revision exhausted');
        const snapshot = { revision: current.revision + 1, journal: payload.journal as AgentCycleCheckpoint[] };
        await tx.put(JOURNAL_KEY, snapshot.journal);
        await tx.put(REVISION_KEY, snapshot.revision);
        return { committed: true, snapshot };
      });
      return json(result, result.committed ? 200 : 409);
    } catch {
      return json({ error: 'Journal write failed; state was not reset' }, 503);
    }
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== ROUTE) return json({ error: 'Not found' }, 404);
    if (request.method !== 'GET' && request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
    const configuredToken = env.JOURNAL_AUTH_TOKEN;
    if (typeof configuredToken !== 'string' || configuredToken.length < 32) {
      return json({ error: 'Service authentication is not configured' }, 503);
    }
    const authorization = request.headers.get('authorization') || '';
    const supplied = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
    if (!constantTimeEqual(supplied, configuredToken)) return json({ error: 'Unauthorized' }, 401);

    if (request.method === 'POST') {
      const contentType = request.headers.get('content-type') || '';
      if (!contentType.toLowerCase().startsWith('application/json')) return json({ error: 'JSON content type required' }, 415);
      const length = Number(request.headers.get('content-length') || '0');
      if (length > MAX_BODY_BYTES) return json({ error: 'Request too large' }, 413);
    }
    try {
      const id = env.AGENT_CYCLE_JOURNAL.idFromName(OBJECT_NAME);
      const stub = env.AGENT_CYCLE_JOURNAL.get(id);
      const forwarded = new URL(request.url);
      forwarded.pathname = '/internal/journal';
      return stub.fetch(new Request(forwarded, request));
    } catch {
      return json({ error: 'Journal service unavailable' }, 503);
    }
  },
};
