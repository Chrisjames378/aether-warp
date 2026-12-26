import {
  AgentCycleCheckpoint,
  getAgentCycleJournalSnapshot,
} from './agentCycleJournal';

export interface VersionedAgentCycleJournal {
  revision: number;
  journal: AgentCycleCheckpoint[];
}

export type AgentCycleJournalWriteResult =
  | { committed: true; snapshot: VersionedAgentCycleJournal }
  | { committed: false; snapshot: VersionedAgentCycleJournal };

/**
 * Persistence port for a journal shared by multiple application instances.
 *
 * Production adapters must implement compareAndSwap atomically in the backing
 * store (transaction, conditional write, or Durable Object serialization).
 * A process-local implementation is suitable only for tests/development.
 */
export interface AgentCycleJournalStore {
  read(): Promise<VersionedAgentCycleJournal>;
  compareAndSwap(
    expectedRevision: number,
    nextJournal: readonly AgentCycleCheckpoint[],
  ): Promise<AgentCycleJournalWriteResult>;
}

function cloneSnapshot(snapshot: VersionedAgentCycleJournal): VersionedAgentCycleJournal {
  return {
    revision: snapshot.revision,
    journal: getAgentCycleJournalSnapshot(snapshot.journal),
  };
}

function validateJournal(journal: readonly AgentCycleCheckpoint[]): void {
  if (!Array.isArray(journal) || journal.length > 20) {
    throw new TypeError('Agent cycle journal must be an array containing at most 20 records.');
  }
  const ids = new Set<string>();
  for (const entry of journal) {
    if (!entry || typeof entry !== 'object' || typeof entry.cycleId !== 'string'
      || ids.has(entry.cycleId)) {
      throw new TypeError('Agent cycle journal contains an invalid or duplicate cycle ID.');
    }
    ids.add(entry.cycleId);
  }
}

/**
 * Reference adapter for deterministic tests and single-process development.
 * It is deliberately not wired as a production persistence guarantee.
 */
export class InMemoryAgentCycleJournalStore implements AgentCycleJournalStore {
  private revision = 0;
  private journal: AgentCycleCheckpoint[];

  constructor(initial: readonly AgentCycleCheckpoint[] = []) {
    validateJournal(initial);
    this.journal = getAgentCycleJournalSnapshot(initial);
  }

  async read(): Promise<VersionedAgentCycleJournal> {
    return cloneSnapshot({ revision: this.revision, journal: this.journal });
  }

  async compareAndSwap(
    expectedRevision: number,
    nextJournal: readonly AgentCycleCheckpoint[],
  ): Promise<AgentCycleJournalWriteResult> {
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
      throw new TypeError('Agent cycle journal revision must be a non-negative safe integer.');
    }
    validateJournal(nextJournal);
    if (expectedRevision !== this.revision) {
      return { committed: false, snapshot: await this.read() };
    }
    this.journal = getAgentCycleJournalSnapshot(nextJournal);
    this.revision += 1;
    return { committed: true, snapshot: await this.read() };
  }
}
