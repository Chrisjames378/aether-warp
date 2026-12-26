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
const STAGE = /^[A-Za-z0-9][A-Za-z0-9 _.-]{0,79}$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;

function validTimestamp(value: unknown): value is string {
  return typeof value === 'string' && ISO_DATE.test(value) && Number.isFinite(Date.parse(value));
}

function isAtOrAfter(candidate: string, previous: string): boolean {
  return Date.parse(candidate) >= Date.parse(previous);
}

function cleanError(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  return value.replace(/[\r\n\t]+/g, ' ').slice(0, 240);
}

export function isValidAgentCycleCheckpoint(value: unknown): value is AgentCycleCheckpoint {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  const allowed = ['cycleId', 'status', 'startedAt', 'updatedAt', 'completedStages', 'activeStage', 'lastError', 'recoveredAt'];
  const completed = Array.isArray(item.completedStages) ? item.completedStages : [];
  return Object.keys(item).every((key) => allowed.includes(key))
    && typeof item.cycleId === 'string' && ID.test(item.cycleId)
    && ['running', 'completed', 'failed', 'interrupted'].includes(String(item.status))
    && validTimestamp(item.startedAt) && validTimestamp(item.updatedAt)
    && isAtOrAfter(item.updatedAt as string, item.startedAt as string)
    && (item.recoveredAt === undefined || (validTimestamp(item.recoveredAt) && item.status === 'interrupted'))
    && (item.lastError === undefined || (typeof item.lastError === 'string' && item.lastError.length <= 240))
    && Array.isArray(item.completedStages)
    && completed.length <= 13
    && completed.every((stage) => typeof stage === 'string' && STAGE.test(stage))
    && new Set(completed).size === completed.length
    && (item.activeStage === null || (typeof item.activeStage === 'string' && STAGE.test(item.activeStage)
      && !completed.includes(item.activeStage)))
    && (item.status === 'running' || item.activeStage === null);
}

function append(journal: readonly AgentCycleCheckpoint[], entry: AgentCycleCheckpoint): AgentCycleCheckpoint[] {
  return [...journal.filter((item) => item.cycleId !== entry.cycleId), entry]
    .slice(-MAX_JOURNAL_ENTRIES);
}

export function recoverAgentCycleJournal(value: unknown, recoveredAt = new Date().toISOString()): {
  journal: AgentCycleCheckpoint[];
  recoveredCycleIds: string[];
} {
  if (!validTimestamp(recoveredAt)) throw new TypeError('Invalid agent cycle recovery timestamp.');
  // Missing journals are valid for legacy state files. Present but malformed
  // journals must fail closed: filtering records can silently erase recovery history.
  if (value !== undefined && (!Array.isArray(value) || value.length > MAX_JOURNAL_ENTRIES
    || !value.every(isValidAgentCycleCheckpoint))) {
    throw new TypeError('Persisted agent cycle journal is invalid; refusing to discard recovery history.');
  }
  const entries = (value === undefined ? [] : value) as AgentCycleCheckpoint[];
  const seen = new Set<string>();
  for (const entry of entries) {
    if (seen.has(entry.cycleId)) {
      throw new TypeError('Persisted agent cycle journal contains duplicate cycle IDs; refusing to discard recovery history.');
    }
    seen.add(entry.cycleId);
  }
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
  if (typeof cycleId !== 'string' || !ID.test(cycleId) || !validTimestamp(timestamp)) throw new TypeError('Invalid agent cycle identity or timestamp.');
  if (journal.some((item) => item.cycleId === cycleId)) throw new Error('Agent cycle ID has already been used.');
  if (journal.some((item) => item.status === 'running')) {
    throw new Error('Another autonomous agent cycle is already running; concurrent cycle admission is blocked.');
  }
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
  if (typeof stage !== 'string' || !STAGE.test(stage) || !validTimestamp(timestamp) || !isAtOrAfter(timestamp, current.updatedAt)) {
    throw new TypeError('Invalid agent cycle stage or non-monotonic timestamp.');
  }
  if (current.activeStage !== null) throw new Error('Cannot start a new stage while another stage is active.');
  if (current.completedStages.includes(stage)) throw new Error('Cannot execute a completed stage twice in one cycle.');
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
  if (!validTimestamp(timestamp) || !isAtOrAfter(timestamp, current.updatedAt)) {
    throw new TypeError('Invalid agent cycle completion timestamp.');
  }
  const completedStages = [...current.completedStages, stage].slice(-13);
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
  if (current.activeStage !== null) throw new Error('Cannot finish an agent cycle while a stage is active.');
  if (!validTimestamp(timestamp)) throw new TypeError('Invalid agent cycle terminal timestamp.');
  if (!isAtOrAfter(timestamp, current.updatedAt)) {
    throw new TypeError('Agent cycle terminal timestamp cannot move backwards (non-monotonic timestamp).');
  }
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
