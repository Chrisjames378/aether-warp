export type AgentCycleStatus = 'running' | 'completed' | 'failed' | 'interrupted';

export interface AgentCycleCheckpoint {
  cycleId: string;
  status: AgentCycleStatus;
  startedAt: string;
  updatedAt: string;
  completedStages: string[];
  activeStage: string | null;
  lastError?: string;
  recoveredAt?: string;
}

const MAX_JOURNAL_ENTRIES = 20;
const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;

function validTimestamp(value: unknown): value is string {
  return typeof value === 'string' && ISO_DATE.test(value) && Number.isFinite(Date.parse(value));
}

function cleanError(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  return value.replace(/[\r\n\t]+/g, ' ').slice(0, 240);
}

function validCheckpoint(value: unknown): value is AgentCycleCheckpoint {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  const allowed = ['cycleId', 'status', 'startedAt', 'updatedAt', 'completedStages', 'activeStage', 'lastError', 'recoveredAt'];
  return Object.keys(item).every((key) => allowed.includes(key))
    && typeof item.cycleId === 'string' && ID.test(item.cycleId)
    && ['running', 'completed', 'failed', 'interrupted'].includes(String(item.status))
    && validTimestamp(item.startedAt) && validTimestamp(item.updatedAt)
    && (item.recoveredAt === undefined || validTimestamp(item.recoveredAt))
    && (item.lastError === undefined || typeof item.lastError === 'string')
    && Array.isArray(item.completedStages)
    && item.completedStages.length <= 13
    && item.completedStages.every((stage) => typeof stage === 'string' && stage.length > 0 && stage.length <= 80)
    && (item.activeStage === null || (typeof item.activeStage === 'string' && item.activeStage.length <= 80));
}

function append(journal: readonly AgentCycleCheckpoint[], entry: AgentCycleCheckpoint): AgentCycleCheckpoint[] {
  return [...journal.filter((item) => item.cycleId !== entry.cycleId), entry]
    .slice(-MAX_JOURNAL_ENTRIES);
}

export function recoverAgentCycleJournal(value: unknown, recoveredAt = new Date().toISOString()): {
  journal: AgentCycleCheckpoint[];
  recoveredCycleIds: string[];
} {
  const entries = Array.isArray(value) ? value.filter(validCheckpoint).slice(-MAX_JOURNAL_ENTRIES) : [];
  const recoveredCycleIds: string[] = [];
  const journal = entries.map((entry) => {
    if (entry.status !== 'running') return { ...entry, completedStages: [...entry.completedStages] };
    recoveredCycleIds.push(entry.cycleId);
    return {
      ...entry,
      status: 'interrupted' as const,
      activeStage: null,
      updatedAt: recoveredAt,
      recoveredAt,
      lastError: 'Process restarted while this cycle was active; automatic replay was withheld to avoid duplicate provider calls.',
      completedStages: [...entry.completedStages],
    };
  });
  return { journal, recoveredCycleIds };
}

export function startAgentCycle(
  journal: readonly AgentCycleCheckpoint[],
  cycleId: string,
  timestamp = new Date().toISOString(),
): AgentCycleCheckpoint[] {
  if (!ID.test(cycleId) || !validTimestamp(timestamp)) throw new TypeError('Invalid agent cycle identity or timestamp.');
  const entry: AgentCycleCheckpoint = {
    cycleId, status: 'running', startedAt: timestamp, updatedAt: timestamp,
    completedStages: [], activeStage: null,
  };
  return append(journal, entry);
}

export function startAgentCycleStage(
  journal: readonly AgentCycleCheckpoint[],
  cycleId: string,
  stage: string,
  timestamp = new Date().toISOString(),
): AgentCycleCheckpoint[] {
  const current = journal.find((item) => item.cycleId === cycleId);
  if (!current || current.status !== 'running') throw new Error('Cannot start a stage for a non-running agent cycle.');
  if (!stage || stage.length > 80 || !validTimestamp(timestamp)) throw new TypeError('Invalid agent cycle stage or timestamp.');
  return append(journal, { ...current, activeStage: stage, updatedAt: timestamp });
}

export function completeAgentCycleStage(
  journal: readonly AgentCycleCheckpoint[],
  cycleId: string,
  stage: string,
  timestamp = new Date().toISOString(),
): AgentCycleCheckpoint[] {
  const current = journal.find((item) => item.cycleId === cycleId);
  if (!current || current.status !== 'running' || current.activeStage !== stage) {
    throw new Error('Agent cycle stage completion does not match the active stage.');
  }
  if (!validTimestamp(timestamp)) throw new TypeError('Invalid agent cycle timestamp.');
  const completedStages = current.completedStages.includes(stage)
    ? current.completedStages
    : [...current.completedStages, stage].slice(-13);
  return append(journal, { ...current, completedStages, activeStage: null, updatedAt: timestamp });
}

export function finishAgentCycle(
  journal: readonly AgentCycleCheckpoint[],
  cycleId: string,
  status: 'completed' | 'failed',
  timestamp = new Date().toISOString(),
  error?: string,
): AgentCycleCheckpoint[] {
  const current = journal.find((item) => item.cycleId === cycleId);
  if (!current || current.status !== 'running') throw new Error('Cannot finish a non-running agent cycle.');
  if (!validTimestamp(timestamp)) throw new TypeError('Invalid agent cycle timestamp.');
  const safeError = cleanError(error);
  return append(journal, {
    ...current, status, activeStage: null, updatedAt: timestamp,
    ...(safeError ? { lastError: safeError } : {}),
  });
}

export function getAgentCycleJournalSnapshot(value: readonly AgentCycleCheckpoint[]): AgentCycleCheckpoint[] {
  return value.slice(-MAX_JOURNAL_ENTRIES).map((entry) => ({
    ...entry,
    completedStages: [...entry.completedStages],
  }));
}
