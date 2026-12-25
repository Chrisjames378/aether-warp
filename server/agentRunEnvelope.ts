export type AgentRunStatus = 'queued' | 'running' | 'completed' | 'failed' | 'budget_exhausted';
export type AgentEvidenceClass = 'measured' | 'derived' | 'simulated' | 'hypothesis' | 'not_verified';

export interface AgentRunBudget {
  maxInputTokens: number;
  maxOutputTokens: number;
  maxToolCalls: number;
  maxDurationMs: number;
  maxCostUsd: number;
}

export interface AgentRunUsage {
  inputTokens: number;
  outputTokens: number;
  toolCalls: number;
  durationMs: number;
  costUsd: number;
}

export interface AgentRunClaim {
  claimId: string;
  statement: string;
  evidenceClass: AgentEvidenceClass;
  evidenceRefs: readonly string[];
  uncertainty: string;
}

export interface AgentRunEnvelopeInput {
  runId: string;
  workflowVersion: string;
  status: AgentRunStatus;
  startedAt: string;
  finishedAt?: string;
  taskIds: string[];
  claims: AgentRunClaim[];
  budget: AgentRunBudget;
  usage: AgentRunUsage;
}

export interface AgentRunEnvelope extends Omit<AgentRunEnvelopeInput, 'taskIds' | 'claims'> {
  taskIds: readonly string[];
  claims: readonly AgentRunClaim[];
}

const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$/;
const UTC_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const EVIDENCE_CLASSES = new Set<AgentEvidenceClass>([
  'measured', 'derived', 'simulated', 'hypothesis', 'not_verified',
]);
const STATUSES = new Set<AgentRunStatus>([
  'queued', 'running', 'completed', 'failed', 'budget_exhausted',
]);
const MAX_TASKS = 100;
const MAX_CLAIMS = 250;
const MAX_EVIDENCE_REFS = 20;
const MAX_STATEMENT_LENGTH = 4_000;
const MAX_UNCERTAINTY_LENGTH = 2_000;
const MAX_COST_USD = 1_000_000;
const MAX_TOKENS = 100_000_000;
const MAX_TOOL_CALLS = 100_000;
const MAX_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function assertExactKeys(value: Record<string, unknown>, allowed: readonly string[], field: string): void {
  const unexpected = Object.keys(value).filter((key) => !allowed.includes(key));
  if (unexpected.length) {
    throw new TypeError(`Agent run ${field} contains unsupported fields: ${unexpected.join(', ')}.`);
  }
}

function requireId(value: unknown, field: string): string {
  if (typeof value !== 'string' || !ID_PATTERN.test(value)) {
    throw new TypeError(`Agent run ${field} must be a valid opaque identifier.`);
  }
  return value;
}

function requireText(value: unknown, field: string, maxLength: number): string {
  if (typeof value !== 'string' || !value.trim() || value.length > maxLength) {
    throw new TypeError(`Agent run ${field} must be non-empty and at most ${maxLength} characters.`);
  }
  return value.trim();
}

function requireTimestamp(value: unknown, field: string): string {
  if (typeof value !== 'string' || !UTC_TIMESTAMP.test(value)
    || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString() !== value) {
    throw new TypeError(`Agent run ${field} must be a valid UTC ISO timestamp.`);
  }
  return value;
}

function requireFiniteNumber(
  value: unknown,
  field: string,
  maximum: number,
  integer = false,
): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0
    || value > maximum || (integer && !Number.isSafeInteger(value))) {
    throw new TypeError(`Agent run ${field} must be a finite non-negative ${integer ? 'integer' : 'number'} no greater than ${maximum}.`);
  }
  return value;
}

function validateBudget(value: unknown): AgentRunBudget {
  if (!isRecord(value)) throw new TypeError('Agent run budget must be an object.');
  const keys = ['maxInputTokens', 'maxOutputTokens', 'maxToolCalls', 'maxDurationMs', 'maxCostUsd'];
  assertExactKeys(value, keys, 'budget');
  if (keys.some((key) => !Object.hasOwn(value, key))) {
    throw new TypeError('Agent run budget is missing a required limit.');
  }
  return Object.freeze({
    maxInputTokens: requireFiniteNumber(value.maxInputTokens, 'budget.maxInputTokens', MAX_TOKENS, true),
    maxOutputTokens: requireFiniteNumber(value.maxOutputTokens, 'budget.maxOutputTokens', MAX_TOKENS, true),
    maxToolCalls: requireFiniteNumber(value.maxToolCalls, 'budget.maxToolCalls', MAX_TOOL_CALLS, true),
    maxDurationMs: requireFiniteNumber(value.maxDurationMs, 'budget.maxDurationMs', MAX_DURATION_MS, true),
    maxCostUsd: requireFiniteNumber(value.maxCostUsd, 'budget.maxCostUsd', MAX_COST_USD),
  });
}

function validateUsage(value: unknown): AgentRunUsage {
  if (!isRecord(value)) throw new TypeError('Agent run usage must be an object.');
  const keys = ['inputTokens', 'outputTokens', 'toolCalls', 'durationMs', 'costUsd'];
  assertExactKeys(value, keys, 'usage');
  if (keys.some((key) => !Object.hasOwn(value, key))) {
    throw new TypeError('Agent run usage is missing a required measurement.');
  }
  return Object.freeze({
    inputTokens: requireFiniteNumber(value.inputTokens, 'usage.inputTokens', MAX_TOKENS, true),
    outputTokens: requireFiniteNumber(value.outputTokens, 'usage.outputTokens', MAX_TOKENS, true),
    toolCalls: requireFiniteNumber(value.toolCalls, 'usage.toolCalls', MAX_TOOL_CALLS, true),
    durationMs: requireFiniteNumber(value.durationMs, 'usage.durationMs', MAX_DURATION_MS, true),
    costUsd: requireFiniteNumber(value.costUsd, 'usage.costUsd', MAX_COST_USD),
  });
}

function validateClaim(value: unknown, index: number): AgentRunClaim {
  if (!isRecord(value)) throw new TypeError(`Agent run claim ${index} must be an object.`);
  assertExactKeys(value, ['claimId', 'statement', 'evidenceClass', 'evidenceRefs', 'uncertainty'], `claim ${index}`);
  const claimId = requireId(value.claimId, `claims[${index}].claimId`);
  const statement = requireText(value.statement, `claims[${index}].statement`, MAX_STATEMENT_LENGTH);
  const evidenceClass = value.evidenceClass;
  if (typeof evidenceClass !== 'string' || !EVIDENCE_CLASSES.has(evidenceClass as AgentEvidenceClass)) {
    throw new TypeError(`Agent run claim ${index} has an invalid evidence class.`);
  }
  if (!Array.isArray(value.evidenceRefs) || value.evidenceRefs.length > MAX_EVIDENCE_REFS
    || value.evidenceRefs.some((ref) => typeof ref !== 'string' || !ID_PATTERN.test(ref))) {
    throw new TypeError(`Agent run claim ${index} evidence references must be at most ${MAX_EVIDENCE_REFS} opaque IDs.`);
  }
  if (new Set(value.evidenceRefs).size !== value.evidenceRefs.length) {
    throw new TypeError(`Agent run claim ${index} evidence references must be unique.`);
  }
  const uncertainty = requireText(value.uncertainty, `claims[${index}].uncertainty`, MAX_UNCERTAINTY_LENGTH);
  if ((evidenceClass === 'hypothesis' || evidenceClass === 'not_verified') && value.evidenceRefs.length > 0) {
    // References may document a hypothesis; they do not upgrade its evidence class.
  }
  return Object.freeze({
    claimId,
    statement,
    evidenceClass: evidenceClass as AgentEvidenceClass,
    evidenceRefs: Object.freeze([...value.evidenceRefs] as string[]),
    uncertainty,
  });
}

/**
 * Validates and freezes a bounded, secret-free run summary. This is a contract
 * and validation utility; it does not persist runs, authenticate reviewers,
 * execute agents, or prove that reported usage came from a provider.
 */
export function validateAgentRunEnvelope(input: unknown): AgentRunEnvelope {
  if (!isRecord(input)) throw new TypeError('Agent run envelope must be an object.');
  assertExactKeys(input, [
    'runId', 'workflowVersion', 'status', 'startedAt', 'finishedAt',
    'taskIds', 'claims', 'budget', 'usage',
  ], 'envelope');
  const required = ['runId', 'workflowVersion', 'status', 'startedAt', 'taskIds', 'claims', 'budget', 'usage'];
  if (required.some((key) => !Object.hasOwn(input, key))) {
    throw new TypeError('Agent run envelope is missing a required field.');
  }

  const runId = requireId(input.runId, 'runId');
  const workflowVersion = requireText(input.workflowVersion, 'workflowVersion', 64);
  if (typeof input.status !== 'string' || !STATUSES.has(input.status as AgentRunStatus)) {
    throw new TypeError('Agent run status is invalid.');
  }
  const status = input.status as AgentRunStatus;
  const startedAt = requireTimestamp(input.startedAt, 'startedAt');
  const finishedAt = input.finishedAt === undefined
    ? undefined
    : requireTimestamp(input.finishedAt, 'finishedAt');
  const taskIds = input.taskIds;
  if (!Array.isArray(taskIds) || taskIds.length > MAX_TASKS) {
    throw new TypeError(`Agent run taskIds must contain at most ${MAX_TASKS} entries.`);
  }
  const validatedTaskIds = taskIds.map((id, index) => requireId(id, `taskIds[${index}]`));
  if (new Set(validatedTaskIds).size !== validatedTaskIds.length) {
    throw new TypeError('Agent run task IDs must be unique.');
  }
  const claims = input.claims;
  if (!Array.isArray(claims) || claims.length > MAX_CLAIMS) {
    throw new TypeError(`Agent run claims must contain at most ${MAX_CLAIMS} entries.`);
  }
  const validatedClaims = claims.map(validateClaim);
  if (new Set(validatedClaims.map((claim) => claim.claimId)).size !== validatedClaims.length) {
    throw new TypeError('Agent run claim IDs must be unique.');
  }
  const budget = validateBudget(input.budget);
  const usage = validateUsage(input.usage);

  if (usage.inputTokens > budget.maxInputTokens || usage.outputTokens > budget.maxOutputTokens
    || usage.toolCalls > budget.maxToolCalls || usage.durationMs > budget.maxDurationMs
    || usage.costUsd > budget.maxCostUsd) {
    throw new TypeError('Agent run reported usage exceeds its declared budget.');
  }
  if (finishedAt && Date.parse(finishedAt) < Date.parse(startedAt)) {
    throw new TypeError('Agent run finishedAt cannot precede startedAt.');
  }
  if ((status === 'completed' || status === 'failed' || status === 'budget_exhausted') && !finishedAt) {
    throw new TypeError(`Agent run status ${status} requires finishedAt.`);
  }
  if ((status === 'queued' || status === 'running') && finishedAt) {
    throw new TypeError(`Agent run status ${status} cannot include finishedAt.`);
  }
  if (status === 'budget_exhausted'
    && usage.inputTokens < budget.maxInputTokens
    && usage.outputTokens < budget.maxOutputTokens
    && usage.toolCalls < budget.maxToolCalls
    && usage.durationMs < budget.maxDurationMs
    && usage.costUsd < budget.maxCostUsd) {
    throw new TypeError('Agent run budget_exhausted status requires at least one budget limit to be reached.');
  }

  return Object.freeze({
    runId,
    workflowVersion,
    status,
    startedAt,
    ...(finishedAt ? { finishedAt } : {}),
    taskIds: Object.freeze(validatedTaskIds),
    claims: Object.freeze(validatedClaims),
    budget,
    usage,
  });
}
