import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAgentRunEnvelope } from '../server/agentRunEnvelope';

const validRun = () => ({
  runId: 'run-20261225-001',
  workflowVersion: 'orchestration-v2',
  status: 'completed',
  startedAt: '2026-12-25T10:00:00.000Z',
  finishedAt: '2026-12-25T10:00:02.000Z',
  taskIds: ['task-propulsion-01', 'task-evidence-01'],
  claims: [{
    claimId: 'claim-velocity-01',
    statement: 'The simulated envelope remains within the configured conceptual bounds.',
    evidenceClass: 'simulated',
    evidenceRefs: ['calc-envelope-001'],
    uncertainty: 'Simulation only; no experimental validation is implied.',
  }],
  budget: {
    maxInputTokens: 20_000,
    maxOutputTokens: 8_000,
    maxToolCalls: 12,
    maxDurationMs: 60_000,
    maxCostUsd: 2,
  },
  usage: {
    inputTokens: 2_000,
    outputTokens: 800,
    toolCalls: 2,
    durationMs: 2_000,
    costUsd: 0.12,
  },
});

test('agent run envelope validates and deeply freezes bounded summaries', () => {
  const run = validateAgentRunEnvelope(validRun());
  assert.equal(run.status, 'completed');
  assert.equal(run.claims[0].evidenceClass, 'simulated');
  assert.ok(Object.isFrozen(run));
  assert.ok(Object.isFrozen(run.taskIds));
  assert.ok(Object.isFrozen(run.claims));
  assert.ok(Object.isFrozen(run.claims[0]));
  assert.ok(Object.isFrozen(run.claims[0].evidenceRefs));
  assert.ok(Object.isFrozen(run.budget));
  assert.ok(Object.isFrozen(run.usage));
});

test('agent run envelope rejects unknown fields that could smuggle prompts or secrets', () => {
  const run = validRun() as Record<string, unknown>;
  run.rawPrompt = 'private prompt';
  assert.throws(() => validateAgentRunEnvelope(run), /unsupported fields/);
  const withSecret = validRun();
  (withSecret.claims[0] as unknown as Record<string, unknown>).apiKey = 'secret';
  assert.throws(() => validateAgentRunEnvelope(withSecret), /unsupported fields/);
});

test('agent run envelope rejects invalid timestamps and inconsistent lifecycle state', () => {
  assert.throws(() => validateAgentRunEnvelope({
    ...validRun(), startedAt: '2026-02-30T10:00:00.000Z',
  }), /valid UTC ISO timestamp/);
  assert.throws(() => validateAgentRunEnvelope({
    ...validRun(), finishedAt: '2026-12-25T09:59:59.000Z',
  }), /cannot precede/);
  assert.throws(() => validateAgentRunEnvelope({
    ...validRun(), status: 'running',
  }), /cannot include finishedAt/);
  assert.throws(() => validateAgentRunEnvelope({
    ...validRun(), status: 'failed', finishedAt: undefined,
  }), /requires finishedAt/);
});

test('agent run envelope rejects usage beyond any declared budget', () => {
  assert.throws(() => validateAgentRunEnvelope({
    ...validRun(), usage: { ...validRun().usage, outputTokens: 8_001 },
  }), /exceeds its declared budget/);
  assert.throws(() => validateAgentRunEnvelope({
    ...validRun(), usage: { ...validRun().usage, costUsd: Number.POSITIVE_INFINITY },
  }), /finite non-negative number/);
});

test('budget exhausted status requires an actual exhausted limit', () => {
  assert.throws(() => validateAgentRunEnvelope({
    ...validRun(), status: 'budget_exhausted',
  }), /requires at least one budget limit to be reached/);
  const run = validRun();
  run.status = 'budget_exhausted';
  run.usage.maxToolCalls = undefined as never;
  run.usage.toolCalls = run.budget.maxToolCalls;
  assert.equal(validateAgentRunEnvelope(run).status, 'budget_exhausted');
});

test('agent run envelope rejects duplicate and oversized task or claim sets', () => {
  assert.throws(() => validateAgentRunEnvelope({
    ...validRun(), taskIds: ['task-duplicate', 'task-duplicate'],
  }), /task IDs must be unique/);
  assert.throws(() => validateAgentRunEnvelope({
    ...validRun(), claims: [{ ...validRun().claims[0] }, { ...validRun().claims[0] }],
  }), /claim IDs must be unique/);
  assert.throws(() => validateAgentRunEnvelope({
    ...validRun(), taskIds: Array.from({ length: 101 }, (_, index) => `task-${index}`),
  }), /at most 100/);
});

test('agent run envelope preserves evidence classes and rejects invalid evidence metadata', () => {
  assert.throws(() => validateAgentRunEnvelope({
    ...validRun(), claims: [{ ...validRun().claims[0], evidenceClass: 'verified' }],
  }), /invalid evidence class/);
  assert.throws(() => validateAgentRunEnvelope({
    ...validRun(), claims: [{ ...validRun().claims[0], evidenceRefs: ['not valid id'] }],
  }), /opaque IDs/);
  assert.throws(() => validateAgentRunEnvelope({
    ...validRun(), claims: [{ ...validRun().claims[0], uncertainty: ' ' }],
  }), /uncertainty/);
});
