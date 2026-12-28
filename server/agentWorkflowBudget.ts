export interface AgentWorkflowBudgetLimits {
  maxTotalTokens: number;
  maxToolCalls: number;
  maxCostUsd: number;
}

export interface AgentWorkflowUsage {
  totalTokens: number;
  toolCalls: number;
  costUsd: number;
}

export interface AgentWorkflowReservation extends AgentWorkflowUsage {
  reservationId: string;
}

export interface AgentWorkflowBudgetSnapshot {
  limits: Readonly<AgentWorkflowBudgetLimits>;
  committed: Readonly<AgentWorkflowUsage>;
  reserved: Readonly<AgentWorkflowUsage>;
  remaining: Readonly<AgentWorkflowUsage>;
  exhausted: boolean;
  breachDetected: boolean;
  activeReservations: number;
}

const MAX_TOKENS = 100_000_000;
const MAX_TOOL_CALLS = 100_000;
const MAX_COST_USD = 1_000_000;
const MAX_ACTIVE_RESERVATIONS = 256;
const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$/;

function finiteNonNegative(value: unknown, field: string, max: number, integer = false): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max
    || (integer && !Number.isSafeInteger(value))) {
    throw new TypeError(`Workflow budget ${field} must be a finite non-negative ${integer ? 'integer' : 'number'} no greater than ${max}.`);
  }
  return value;
}

function validateUsage(value: AgentWorkflowUsage, prefix: string): AgentWorkflowUsage {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(`Workflow budget ${prefix} must be an object.`);
  }
  const keys = Object.keys(value);
  if (keys.some((key) => !['totalTokens', 'toolCalls', 'costUsd'].includes(key))
    || !['totalTokens', 'toolCalls', 'costUsd'].every((key) => Object.hasOwn(value, key))) {
    throw new TypeError(`Workflow budget ${prefix} contains missing or unsupported fields.`);
  }
  return {
    totalTokens: finiteNonNegative(value.totalTokens, `${prefix}.totalTokens`, MAX_TOKENS, true),
    toolCalls: finiteNonNegative(value.toolCalls, `${prefix}.toolCalls`, MAX_TOOL_CALLS, true),
    costUsd: finiteNonNegative(value.costUsd, `${prefix}.costUsd`, MAX_COST_USD),
  };
}

const ZERO = (): AgentWorkflowUsage => ({ totalTokens: 0, toolCalls: 0, costUsd: 0 });
function add(a: AgentWorkflowUsage, b: AgentWorkflowUsage): AgentWorkflowUsage {
  const totalTokens = a.totalTokens + b.totalTokens;
  const toolCalls = a.toolCalls + b.toolCalls;
  const costUsd = a.costUsd + b.costUsd;
  // Keep the in-memory ledger exact: JavaScript numbers cannot safely represent
  // arbitrarily large integer counters, and Infinity would corrupt snapshots.
  if (!Number.isSafeInteger(totalTokens) || !Number.isSafeInteger(toolCalls)
    || !Number.isFinite(costUsd)) {
    throw new Error('Workflow budget accounting overflow: cumulative usage cannot be represented safely.');
  }
  return { totalTokens, toolCalls, costUsd };
}

/**
 * In-memory, workflow-scoped admission accounting for sequential or parallel
 * agent stages. Callers must settle with provider-reported usage; estimates
 * are reservations only and are never reported as actual consumption.
 *
 * This object is process-local. It is not a provider billing cap, durable
 * ledger, cross-process lock, or substitute for provider-side spend limits.
 */
export class AgentWorkflowBudget {
  private readonly limits: Readonly<AgentWorkflowBudgetLimits>;
  private committed: AgentWorkflowUsage = ZERO();
  private breachDetected = false;
  private readonly reservations = new Map<string, AgentWorkflowUsage>();

  constructor(limits: AgentWorkflowBudgetLimits) {
    this.limits = Object.freeze({
      maxTotalTokens: finiteNonNegative(limits.maxTotalTokens, 'maxTotalTokens', MAX_TOKENS, true),
      maxToolCalls: finiteNonNegative(limits.maxToolCalls, 'maxToolCalls', MAX_TOOL_CALLS, true),
      maxCostUsd: finiteNonNegative(limits.maxCostUsd, 'maxCostUsd', MAX_COST_USD),
    });
  }

  reserve(reservationId: string, estimate: AgentWorkflowUsage): AgentWorkflowReservation {
    if (typeof reservationId !== 'string' || !ID.test(reservationId)) {
      throw new TypeError('Workflow budget reservationId must be a valid opaque identifier.');
    }
    if (this.breachDetected) {
      throw new Error('Workflow budget admission denied: a prior stage exceeded the aggregate budget; this workflow is fail-closed.');
    }
    if (this.reservations.has(reservationId)) {
      throw new Error('Workflow budget reservation ID is already active.');
    }
    if (this.reservations.size >= MAX_ACTIVE_RESERVATIONS) {
      throw new Error(`Workflow budget admission denied: active reservation limit of ${MAX_ACTIVE_RESERVATIONS} reached.`);
    }
    const requested = validateUsage(estimate, 'estimate');
    const reserved = this.sumReservations();
    const projected = add(add(this.committed, reserved), requested);
    if (projected.totalTokens > this.limits.maxTotalTokens
      || projected.toolCalls > this.limits.maxToolCalls
      || projected.costUsd > this.limits.maxCostUsd) {
      throw new Error('Workflow budget admission denied: the requested reservation exceeds remaining aggregate capacity.');
    }
    this.reservations.set(reservationId, requested);
    return Object.freeze({ reservationId, ...requested });
  }

  settle(reservationId: string, actualUsage: AgentWorkflowUsage): Readonly<{
    withinReservation: boolean;
    workflowWithinLimits: boolean;
    actual: Readonly<AgentWorkflowUsage>;
  }> {
    const reserved = this.reservations.get(reservationId);
    if (!reserved) throw new Error('Workflow budget reservation is missing or already settled.');
    const actual = validateUsage(actualUsage, 'actualUsage');
    // Calculate before mutating either ledger collection. If cumulative
    // accounting would overflow, retain the reservation so the caller can
    // inspect/reconcile it instead of silently losing the unsettled stage.
    const nextCommitted = add(this.committed, actual);
    // Other concurrently running stages still own reserved capacity. Include
    // those reservations in the post-settlement projection so one stage cannot
    // report the workflow as safe while silently consuming another stage's
    // admission headroom.
    const otherReserved = this.sumReservations(reservationId);
    const projectedWithOutstanding = add(nextCommitted, otherReserved);
    this.reservations.delete(reservationId);
    this.committed = nextCommitted;
    const withinReservation = actual.totalTokens <= reserved.totalTokens
      && actual.toolCalls <= reserved.toolCalls
      && actual.costUsd <= reserved.costUsd;
    const withinLimits = projectedWithOutstanding.totalTokens <= this.limits.maxTotalTokens
      && projectedWithOutstanding.toolCalls <= this.limits.maxToolCalls
      && projectedWithOutstanding.costUsd <= this.limits.maxCostUsd;
    if (!withinReservation || !withinLimits) this.breachDetected = true;
    return Object.freeze({
      withinReservation,
      workflowWithinLimits: withinLimits,
      actual: Object.freeze({ ...actual }),
    });
  }

  /**
   * Conservatively account a failed stage at its full reserved estimate.
   * Provider failures may occur after billable work has started, but callers
   * often cannot obtain reliable partial usage from a rejected request.
   */
  settleFailure(reservationId: string): Readonly<{
    withinReservation: boolean;
    workflowWithinLimits: boolean;
    actual: Readonly<AgentWorkflowUsage>;
  }> {
    const reserved = this.reservations.get(reservationId);
    if (!reserved) throw new Error('Workflow budget reservation is missing or already settled.');
    return this.settle(reservationId, { ...reserved });
  }

  release(reservationId: string): boolean {
    return this.reservations.delete(reservationId);
  }

  snapshot(): AgentWorkflowBudgetSnapshot {
    const reserved = this.sumReservations();
    const usedAndReserved = add(this.committed, reserved);
    return Object.freeze({
      limits: this.limits,
      committed: Object.freeze({ ...this.committed }),
      reserved: Object.freeze({ ...reserved }),
      remaining: Object.freeze({
        totalTokens: Math.max(0, this.limits.maxTotalTokens - usedAndReserved.totalTokens),
        toolCalls: Math.max(0, this.limits.maxToolCalls - usedAndReserved.toolCalls),
        costUsd: Math.max(0, this.limits.maxCostUsd - usedAndReserved.costUsd),
      }),
      exhausted: this.breachDetected || usedAndReserved.totalTokens >= this.limits.maxTotalTokens
        || usedAndReserved.toolCalls >= this.limits.maxToolCalls
        || usedAndReserved.costUsd >= this.limits.maxCostUsd,
      breachDetected: this.breachDetected,
      activeReservations: this.reservations.size,
    });
  }

  private sumReservations(excludeReservationId?: string): AgentWorkflowUsage {
    let total = ZERO();
    for (const [reservationId, usage] of this.reservations) {
      if (reservationId === excludeReservationId) continue;
      total = add(total, usage);
    }
    return total;
  }
}
