import {
  AgentCycleCheckpoint,
  getAgentCycleJournalSnapshot,
  isValidAgentCycleCheckpoint,
} from './agentCycleJournal';
import {
  AgentCycleJournalStore,
  VersionedAgentCycleJournal,
} from './agentCycleJournalStore';

const MAX_JOURNAL_ENTRIES = 20;
const DEFAULT_CAS_ATTEMPTS = 5;

function validateJournal(value: readonly AgentCycleCheckpoint[]): AgentCycleCheckpoint[] {
  if (!Array.isArray(value) || value.length > MAX_JOURNAL_ENTRIES
    || !value.every(isValidAgentCycleCheckpoint)) {
    throw new TypeError('Agent cycle journal failed coordinator validation.');
  }
  const ids = new Set(value.map((entry) => entry.cycleId));
  if (ids.size !== value.length) throw new TypeError('Agent cycle journal contains duplicate cycle IDs.');
  return getAgentCycleJournalSnapshot(value);
}

function sameJournal(left: readonly AgentCycleCheckpoint[], right: readonly AgentCycleCheckpoint[]): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

/**
 * Conflict-safe orchestration around an atomic journal store.
 * It never falls back to local persistence after a configured remote-store error.
 */
export class AgentCycleJournalCoordinator {
  constructor(
    private readonly store: AgentCycleJournalStore,
    private readonly maxCasAttempts = DEFAULT_CAS_ATTEMPTS,
  ) {
    if (!Number.isSafeInteger(maxCasAttempts) || maxCasAttempts < 1 || maxCasAttempts > 10) {
      throw new TypeError('Journal coordinator CAS attempts must be between 1 and 10.');
    }
  }

  async initialize(localJournal: readonly AgentCycleCheckpoint[] = []): Promise<VersionedAgentCycleJournal> {
    const local = validateJournal(localJournal);
    let remote = await this.store.read();

    // The remote store is authoritative once it contains records. If both
    // stores contain different non-empty histories, stop for operator review.
    if (remote.journal.length > 0 && local.length > 0 && !sameJournal(remote.journal, local)) {
      throw new Error('Local and remote agent journals diverge; refusing an automatic overwrite.');
    }
    if (remote.journal.length > 0 || local.length === 0) return remote;

    for (let attempt = 0; attempt < this.maxCasAttempts; attempt += 1) {
      const result = await this.store.compareAndSwap(remote.revision, local);
      if (result.committed) return result.snapshot;
      remote = result.snapshot;
      if (remote.journal.length > 0) {
        if (!sameJournal(remote.journal, local)) {
          throw new Error('Concurrent journal bootstrap produced a different history; operator review required.');
        }
        return remote;
      }
    }
    throw new Error('Agent journal bootstrap could not acquire a stable revision.');
  }

  async update(
    transform: (current: readonly AgentCycleCheckpoint[]) => readonly AgentCycleCheckpoint[],
  ): Promise<VersionedAgentCycleJournal> {
    if (typeof transform !== 'function') throw new TypeError('Journal update requires a transformation function.');
    let current = await this.store.read();
    for (let attempt = 0; attempt < this.maxCasAttempts; attempt += 1) {
      const next = validateJournal(transform(getAgentCycleJournalSnapshot(current.journal)));
      const result = await this.store.compareAndSwap(current.revision, next);
      if (result.committed) return result.snapshot;
      current = result.snapshot;
    }
    throw new Error('Agent journal update conflicted repeatedly; no local fallback was attempted.');
  }
}
