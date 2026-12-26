import {
  AgentCycleCheckpoint,
  getAgentCycleJournalSnapshot,
  recoverAgentCycleJournal,
} from './agentCycleJournal';
import { AgentCycleJournalCoordinator } from './agentCycleJournalCoordinator';
import type { AgentCycleJournalBackend } from './agentCycleJournalRuntimeConfig';

export interface AgentCycleJournalLeaseManager {
  acquireLease(ownerId: string, ttlMs?: number): Promise<unknown>;
  heartbeatLease(ttlMs?: number): Promise<unknown>;
  releaseLease(): Promise<void>;
}

export interface AgentCycleJournalRuntimeOptions {
  backend: AgentCycleJournalBackend;
  initialJournal: readonly AgentCycleCheckpoint[];
  coordinator?: AgentCycleJournalCoordinator;
  persistLocal?: (journal: AgentCycleCheckpoint[]) => void;
  leaseManager?: AgentCycleJournalLeaseManager;
  leaseOwnerId?: string;
}

/**
 * One awaited journal boundary for both local development and shared Cloudflare
 * storage. The snapshot advances only after its selected persistence boundary
 * confirms the write.
 */
export class AgentCycleJournalRuntime {
  private journal: AgentCycleCheckpoint[];
  private initialized = false;
  private leaseTimer: ReturnType<typeof setInterval> | null = null;
  private leaseLost = false;
  private leaseHeartbeatInFlight = false;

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
      if (this.options.leaseManager) {
        const ownerId = this.options.leaseOwnerId;
        if (!ownerId || ownerId.length < 8 || ownerId.length > 128) {
          throw new TypeError('Cloudflare journal runtime requires a valid unique lease owner ID.');
        }
        await this.options.leaseManager.acquireLease(ownerId, 30_000);
        this.leaseLost = false;
        this.leaseTimer = setInterval(() => {
          if (this.leaseHeartbeatInFlight || this.leaseLost) return;
          this.leaseHeartbeatInFlight = true;
          void this.options.leaseManager!.heartbeatLease(30_000)
            .catch(() => { this.leaseLost = true; })
            .finally(() => { this.leaseHeartbeatInFlight = false; });
        }, 10_000);
        this.leaseTimer.unref?.();
      }
      const coordinator = this.options.coordinator!;
      try {
        const remote = await coordinator.initialize(this.journal);
        // A shared store cannot distinguish a crashed owner from another live
        // server instance without an operator recovery decision. Never replay it automatically.
        if (remote.journal.some((entry) => entry.status === 'running')) {
          throw new Error('Remote agent journal contains an active or abandoned cycle; startup is blocked until an operator verifies and recovers it.');
        }
        this.journal = getAgentCycleJournalSnapshot(remote.journal);
      } catch (error) {
        // Do not strand the lease if bootstrap or recovery validation fails.
        await this.shutdown().catch(() => undefined);
        throw error;
      }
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
    if (this.leaseLost) throw new Error('Agent journal lease was lost; remote writes are disabled until restart and reacquisition.');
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

  async shutdown(): Promise<void> {
    if (this.leaseTimer) {
      clearInterval(this.leaseTimer);
      this.leaseTimer = null;
    }
    if (this.options.leaseManager) {
      await this.options.leaseManager.releaseLease();
    }
  }

  snapshot(): AgentCycleCheckpoint[] {
    if (!this.initialized) throw new Error('Agent cycle journal runtime is not initialized.');
    return getAgentCycleJournalSnapshot(this.journal);
  }
}
