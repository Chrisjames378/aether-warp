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

export interface DurableObjectJournalTransaction {
  get<T = unknown>(key: string): Promise<T | undefined>;
  put(key: string, value: unknown): Promise<void>;
}

export interface DurableObjectJournalStorage {
  get<T = unknown>(key: string): Promise<T | undefined>;
  transaction<T>(closure: (transaction: DurableObjectJournalTransaction) => Promise<T>): Promise<T>;
}

const REVISION_KEY = 'aether-warp:agent-cycle-journal:revision:v1';
const JOURNAL_KEY = 'aether-warp:agent-cycle-journal:records:v1';

/**
 * Cloudflare Durable Object storage adapter.
 *
 * Supply one Durable Object's ctx.storage instance. The adapter stores the
 * revision and bounded journal in the same transaction, so compare-and-swap
 * is atomic within that Durable Object. It is intentionally not wired into
 * the Express/Vercel runtime until a separately deployed Worker binding exists.
 */
export class CloudflareDurableObjectAgentCycleJournalStore implements AgentCycleJournalStore {
  constructor(private readonly storage: DurableObjectJournalStorage) {}

  private async readFrom(
    transaction: DurableObjectJournalTransaction,
  ): Promise<VersionedAgentCycleJournal> {
    const [storedRevision, storedJournal] = await Promise.all([
      transaction.get<unknown>(REVISION_KEY),
      transaction.get<unknown>(JOURNAL_KEY),
    ]);
    if (storedRevision === undefined && storedJournal === undefined) {
      return { revision: 0, journal: [] };
    }
    if (!Number.isSafeInteger(storedRevision) || (storedRevision as number) < 0) {
      throw new TypeError('Durable agent cycle journal has an invalid revision; refusing to overwrite it.');
    }
    if (!Array.isArray(storedJournal) || storedJournal.length > 20
      || !storedJournal.every(isValidAgentCycleCheckpoint)) {
      throw new TypeError('Durable agent cycle journal is malformed; refusing to overwrite it.');
    }
    const ids = new Set<string>();
    for (const entry of storedJournal as AgentCycleCheckpoint[]) {
      if (ids.has(entry.cycleId)) {
        throw new TypeError('Durable agent cycle journal contains duplicate cycle IDs.');
      }
      ids.add(entry.cycleId);
    }
    return {
      revision: storedRevision as number,
      journal: getAgentCycleJournalSnapshot(storedJournal as AgentCycleCheckpoint[]),
    };
  }

  async read(): Promise<VersionedAgentCycleJournal> {
    return this.storage.transaction((transaction) => this.readFrom(transaction));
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
    const ids = new Set<string>();
    for (const entry of nextJournal) {
      if (ids.has(entry.cycleId)) {
        throw new TypeError('Agent cycle journal contains duplicate cycle IDs.');
      }
      ids.add(entry.cycleId);
    }

    return this.storage.transaction(async (transaction) => {
      const current = await this.readFrom(transaction);
      if (current.revision !== expectedRevision) {
        return { committed: false, snapshot: current };
      }
      if (current.revision === Number.MAX_SAFE_INTEGER) {
        throw new RangeError('Agent cycle journal revision is exhausted.');
      }
      const next = {
        revision: current.revision + 1,
        journal: getAgentCycleJournalSnapshot(nextJournal),
      };
      await transaction.put(JOURNAL_KEY, next.journal);
      await transaction.put(REVISION_KEY, next.revision);
      return { committed: true, snapshot: next };
    });
  }
}
