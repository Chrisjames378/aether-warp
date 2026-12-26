import {
  AgentCycleCheckpoint,
  getAgentCycleJournalSnapshot,
  recoverAgentCycleJournal,
} from './agentCycleJournal';
import { AgentCycleJournalCoordinator } from './agentCycleJournalCoordinator';
import type { AgentCycleJournalBackend } from './agentCycleJournalRuntimeConfig';

export interface AgentCycleJournalRuntimeOptions {
  backend: AgentCycleJournalBackend;
  initialJournal: readonly AgentCycleCheckpoint[];
  coordinator?: AgentCycleJournalCoordinator;
  persistLocal?: (journal: AgentCycleCheckpoint[]) => void;
}

/**
 * One awaited journal boundary for both local development and shared Cloudflare
 * storage. The snapshot advances only after its selected persistence boundary
 * confirms the write.
 */
export class AgentCycleJournalRuntime {
  private journal: AgentCycleCheckpoint[];
  private initialized = false;

  constructor(private readonly options: AgentCycleJournalRuntimeOptions) {
    this.journal = getAgentCycleJournalSnapshot(options.initialJournal);
    if (options.backend === 'cloudflare' && !options.coordinator) {
      throw new TypeError('Cloudflare journal runtime requires a coordinator.');
    }
    if (options.backend === 'local' && !options.persistLocal) {
      throw new TypeError('Local journal runtime requires a persistence callback.');
    }
  }

  async initialize(): Promise<AgentCycleCheckpoint[]> {
    if (this.initialized) return getAgentCycleJournalSnapshot(this.journal);

    if (this.options.backend === 'cloudflare') {
      const coordinator = this.options.coordinator!;
      const remote = await coordinator.initialize(this.journal);
      const recovered = recoverAgentCycleJournal(remote.journal).journal;
      const needsRecoveryWrite = JSON.stringify(recovered) !== JSON.stringify(remote.journal);
      const committed = needsRecoveryWrite
        ? await coordinator.update((current) => recoverAgentCycleJournal(current).journal)
        : remote;
      this.journal = getAgentCycleJournalSnapshot(committed.journal);
    } else {
      this.journal = recoverAgentCycleJournal(this.journal).journal;
    }

    this.initialized = true;
    return getAgentCycleJournalSnapshot(this.journal);
  }

  async update(
    transform: (current: readonly AgentCycleCheckpoint[]) => readonly AgentCycleCheckpoint[],
  ): Promise<AgentCycleCheckpoint[]> {
    if (!this.initialized) throw new Error('Agent cycle journal runtime must initialize before updates.');
    if (typeof transform !== 'function') throw new TypeError('Agent journal update requires a transformation.');

    if (this.options.backend === 'cloudflare') {
      const committed = await this.options.coordinator!.update(transform);
      this.journal = getAgentCycleJournalSnapshot(committed.journal);
      return getAgentCycleJournalSnapshot(this.journal);
    }

    const previous = this.journal;
    const next = getAgentCycleJournalSnapshot(transform(getAgentCycleJournalSnapshot(previous)));
    // If the local persistence callback throws, retain the last confirmed snapshot.
    this.options.persistLocal!(next);
    this.journal = next;
    return getAgentCycleJournalSnapshot(this.journal);
  }

  snapshot(): AgentCycleCheckpoint[] {
    if (!this.initialized) throw new Error('Agent cycle journal runtime is not initialized.');
    return getAgentCycleJournalSnapshot(this.journal);
  }
}
