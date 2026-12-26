import test from 'node:test';
import assert from 'node:assert/strict';
import { AgentWorkflowBudget } from '../server/agentWorkflowBudget';

const limits = () => ({ maxTotalTokens: 10_000, maxToolCalls: 20, maxCostUsd: 2 });
const usage = (totalTokens = 100, toolCalls = 1, costUsd = 0.1) => ({
  totalTokens, toolCalls, costUsd,
});

test('workflow budget reserves aggregate capacity across concurrent stages', () => {
  const budget = new AgentWorkflowBudget(limits());
  budget.reserve('stage-primary-01', usage(6_000, 10, 1.2));
  budget.reserve('stage-critic-01', usage(3_000, 5, 0.6));
  assert.throws(() => budget.reserve('stage-review-01', usage(1_001, 1, 0.1)), /admission denied/);
  const snapshot = budget.snapshot();
  assert.equal(snapshot.activeReservations, 2);
  assert.equal(snapshot.reserved.totalTokens, 9_000);
  assert.equal(snapshot.remaining.totalTokens, 1_000);
});

test('workflow budget commits reported usage and frees unused reservation capacity', () => {
  const budget = new AgentWorkflowBudget(limits());
  budget.reserve('stage-primary-01', usage(6_000, 10, 1.2));
  const settled = budget.settle('stage-primary-01', usage(2_500, 4, 0.4));
  assert.equal(settled.withinReservation, true);
  assert.equal(settled.workflowWithinLimits, true);
  assert.equal(budget.snapshot().committed.totalTokens, 2_500);
  assert.equal(budget.snapshot().remaining.totalTokens, 7_500);
  assert.equal(budget.snapshot().activeReservations, 0);
});

test('workflow budget records actual over-reservation usage without hiding a limit breach', () => {
  const budget = new AgentWorkflowBudget({ maxTotalTokens: 1_000, maxToolCalls: 10, maxCostUsd: 1 });
  budget.reserve('stage-primary-01', usage(500, 4, 0.4));
  const settled = budget.settle('stage-primary-01', usage(1_200, 5, 0.5));
  assert.equal(settled.withinReservation, false);
  assert.equal(settled.workflowWithinLimits, false);
  assert.equal(budget.snapshot().committed.totalTokens, 1_200);
  assert.equal(budget.snapshot().remaining.totalTokens, 0);
  assert.equal(budget.snapshot().exhausted, true);
});

test('workflow budget conservatively charges failed stages at the full reservation', () => {
  const budget = new AgentWorkflowBudget(limits());
  budget.reserve('stage-failed-01', usage(4_000, 5, 0.8));
  const settled = budget.settleFailure('stage-failed-01');
  assert.equal(settled.withinReservation, true);
  assert.equal(settled.workflowWithinLimits, true);
  assert.deepEqual(budget.snapshot().committed, usage(4_000, 5, 0.8));
  assert.equal(budget.snapshot().activeReservations, 0);
  assert.throws(() => budget.settleFailure('stage-failed-01'), /missing or already settled/);
});

test('workflow budget releases failed stages and rejects duplicate or unknown settlements', () => {
  const budget = new AgentWorkflowBudget(limits());
  budget.reserve('stage-primary-01', usage(4_000, 5, 0.8));
  assert.equal(budget.release('stage-primary-01'), true);
  assert.equal(budget.release('stage-primary-01'), false);
  assert.throws(() => budget.settle('stage-primary-01', usage()), /missing or already settled/);
  assert.equal(budget.snapshot().remaining.totalTokens, 10_000);
  budget.reserve('stage-primary-01', usage(100, 1, 0.1));
  assert.throws(() => budget.reserve('stage-primary-01', usage()), /already active/);
});

test('workflow budget validates limits, estimates and provider usage strictly', () => {
  assert.throws(() => new AgentWorkflowBudget({ ...limits(), maxToolCalls: 1.5 }), /finite non-negative integer/);
  const budget = new AgentWorkflowBudget(limits());
  assert.throws(() => budget.reserve('bad id', usage()), /opaque identifier/);
  assert.throws(() => budget.reserve('stage-primary-01', usage(-1, 1, 0.1)), /non-negative integer/);
  budget.reserve('stage-primary-01', usage());
  assert.throws(() => budget.settle('stage-primary-01', usage(Number.NaN, 1, 0.1)), /finite non-negative integer/);
  assert.equal(budget.snapshot().activeReservations, 1);
});

test('workflow budget snapshot is immutable and reports no fake actual usage', () => {
  const budget = new AgentWorkflowBudget(limits());
  budget.reserve('stage-primary-01', usage(2_000, 3, 0.3));
  const snapshot = budget.snapshot();
  assert.ok(Object.isFrozen(snapshot));
  assert.ok(Object.isFrozen(snapshot.limits));
  assert.ok(Object.isFrozen(snapshot.reserved));
  assert.equal(snapshot.committed.totalTokens, 0);
  assert.equal(snapshot.reserved.totalTokens, 2_000);
});

test('workflow budget bounds the number of concurrent reservations', () => {
  const budget = new AgentWorkflowBudget({
    maxTotalTokens: 100_000,
    maxToolCalls: 1_000,
    maxCostUsd: 100,
  });
  for (let index = 0; index < 256; index += 1) {
    budget.reserve(`stage-reservation-${String(index).padStart(3, '0')}`, usage(1, 1, 0.001));
  }
  assert.equal(budget.snapshot().activeReservations, 256);
  assert.throws(
    () => budget.reserve('stage-reservation-overflow', usage(1, 1, 0.001)),
    /active reservation limit of 256 reached/,
  );
  assert.equal(budget.snapshot().activeReservations, 256);
  assert.equal(budget.release('stage-reservation-000'), true);
  budget.reserve('stage-reservation-recovered', usage(1, 1, 0.001));
  assert.equal(budget.snapshot().activeReservations, 256);
});

test('workflow budget permanently fails closed after a concurrent-stage overrun', () => {
  const budget = new AgentWorkflowBudget({ maxTotalTokens: 1_000, maxToolCalls: 10, maxCostUsd: 1 });
  budget.reserve('stage-primary-01', usage(500, 5, 0.5));
  budget.reserve('stage-verifier-01', usage(500, 5, 0.5));

  const primary = budget.settle('stage-primary-01', usage(700, 5, 0.5));
  assert.equal(primary.workflowWithinLimits, false);
  assert.equal(budget.snapshot().breachDetected, true);
  assert.equal(budget.snapshot().exhausted, true);

  // Even if the outstanding verifier later settles below its own estimate,
  // the workflow must not admit any additional model or tool stages.
  budget.settle('stage-verifier-01', usage(100, 1, 0.1));
  assert.throws(
    () => budget.reserve('stage-recovery-01', usage(1, 1, 0.001)),
    /prior stage exceeded the aggregate budget; this workflow is fail-closed/,
  );
  assert.equal(budget.snapshot().breachDetected, true);
});

test('workflow budget keeps an unsettled reservation if cumulative accounting overflows', () => {
  const budget = new AgentWorkflowBudget(limits());
  budget.reserve('stage-primary-01', usage(100, 1, 0.1));
  // Inject an impossible historical state to exercise the numeric-overflow
  // guard without millions of provider calls.
  (budget as unknown as { committed: { totalTokens: number; toolCalls: number; costUsd: number } }).committed = {
    totalTokens: Number.MAX_SAFE_INTEGER,
    toolCalls: 0,
    costUsd: 0,
  };
  assert.throws(
    () => budget.settle('stage-primary-01', usage(10, 1, 0.1)),
    /accounting overflow/,
  );
  assert.equal(budget.release('stage-primary-01'), true);
});
test('workflow settlement includes other active reservations in the aggregate limit check', () => {
  const budget = new AgentWorkflowBudget({ maxTotalTokens: 1_000, maxToolCalls: 10, maxCostUsd: 1 });
  budget.reserve('stage-primary-01', usage(500, 5, 0.5));
  budget.reserve('stage-verifier-01', usage(500, 5, 0.5));

  // The primary stage used more than its reservation. Although committed
  // usage alone is still below the limit, the verifier's active reservation
  // means the workflow is no longer within aggregate capacity.
  const settled = budget.settle('stage-primary-01', usage(700, 5, 0.5));
  assert.equal(settled.withinReservation, false);
  assert.equal(settled.workflowWithinLimits, false);
  const snapshot = budget.snapshot();
  assert.equal(snapshot.committed.totalTokens, 700);
  assert.equal(snapshot.reserved.totalTokens, 500);
  assert.equal(snapshot.remaining.totalTokens, 0);
  assert.equal(snapshot.activeReservations, 1);
});
