import test from 'node:test';
import assert from 'node:assert/strict';
import type { AgentCycleCheckpoint } from '../server/agentCycleJournal';
import {
  completeAgentCycleStage,
  finishAgentCycle,
  getAgentCycleJournalSnapshot,
  recoverAgentCycleJournal,
  startAgentCycle,
  startAgentCycleStage,
} from '../server/agentCycleJournal';

const t0 = '2026-12-26T00:00:00.000Z';
const t1 = '2026-12-26T00:01:00.000Z';
const t2 = '2026-12-26T00:02:00.000Z';

test('cycle journal records ordered stage completion and final status', () => {
  let journal = startAgentCycle([], 'cycle-001', t0);
  journal = startAgentCycleStage(journal, 'cycle-001', 'Mission Planner', t1);
  journal = completeAgentCycleStage(journal, 'cycle-001', 'Mission Planner', t2);
  journal = finishAgentCycle(journal, 'cycle-001', 'completed', t2);
  assert.deepEqual(journal[0].completedStages, ['Mission Planner']);
  assert.equal(journal[0].status, 'completed');
  assert.equal(journal[0].activeStage, null);
});

test('restart recovery marks running cycles interrupted and never replays active stage', () => {
  let journal = startAgentCycle([], 'cycle-002', t0);
  journal = startAgentCycleStage(journal, 'cycle-002', 'Propulsion Physicist', t1);
  const recovered = recoverAgentCycleJournal(journal, t2);
  assert.deepEqual(recovered.recoveredCycleIds, ['cycle-002']);
  assert.equal(recovered.journal[0].status, 'interrupted');
  assert.equal(recovered.journal[0].activeStage, null);
  assert.match(recovered.journal[0].lastError ?? '', /automatic replay was withheld/);
});

test('journal rejects mismatched stage completion and finishing an interrupted cycle', () => {
  let journal = startAgentCycle([], 'cycle-003', t0);
  journal = startAgentCycleStage(journal, 'cycle-003', 'Director', t1);
  assert.throws(() => completeAgentCycleStage(journal, 'cycle-003', 'Mission Planner', t2));
  const recovered = recoverAgentCycleJournal(journal, t2).journal;
  assert.throws(() => finishAgentCycle(recovered, 'cycle-003', 'failed', t2));
});

test('journal caps valid retained entries and rejects malformed persisted history', () => {
  let journal: AgentCycleCheckpoint[] = [];
  for (let i = 0; i < 25; i++) {
    const cycleId = `cycle-${String(i).padStart(3, '0')}`;
    journal = finishAgentCycle(startAgentCycle(journal, cycleId, t0), cycleId, 'completed', t0);
  }
  assert.equal(getAgentCycleJournalSnapshot(journal).length, 20);
  assert.throws(
    () => recoverAgentCycleJournal([{ cycleId: 'bad', status: 'running' }], t1),
    /refusing to discard recovery history/,
  );
  assert.deepEqual(recoverAgentCycleJournal(undefined, t1).journal, []);
});

test('journal rejects overlapping, repeated and out-of-order stage transitions', () => {
  let journal = startAgentCycle([], 'cycle-004', t0);
  journal = startAgentCycleStage(journal, 'cycle-004', 'Director', t1);
  assert.throws(() => startAgentCycleStage(journal, 'cycle-004', 'Mission Planner', t2), /another stage is active/);
  journal = completeAgentCycleStage(journal, 'cycle-004', 'Director', t2);
  assert.throws(() => startAgentCycleStage(journal, 'cycle-004', 'Director', t2), /completed stage twice/);
  assert.throws(() => startAgentCycleStage(journal, 'cycle-004', 'Mission Planner', t1), /non-monotonic timestamp/);
  assert.throws(() => finishAgentCycle(journal, 'cycle-004', 'completed', t1), /non-monotonic timestamp/);
});

test('journal cannot overwrite a previously used cycle ID or finish with an active stage', () => {
  let journal = startAgentCycle([], 'cycle-005', t0);
  assert.throws(() => startAgentCycle(journal, 'cycle-005', t1), /already been used/);
  journal = startAgentCycleStage(journal, 'cycle-005', 'Director', t1);
  assert.throws(() => finishAgentCycle(journal, 'cycle-005', 'completed', t2), /stage is active/);
});

test('recovery rejects invalid timestamps, impossible records and duplicate cycle IDs', () => {
  assert.throws(() => recoverAgentCycleJournal([], 'not-a-date'));
  assert.throws(() => recoverAgentCycleJournal([
    { cycleId: 'cycle-006', status: 'running', startedAt: t0, updatedAt: t0, completedStages: ['Director', 'Director'], activeStage: null },
  ], t1), /refusing to discard recovery history/);
  assert.throws(() => recoverAgentCycleJournal([
    { cycleId: 'cycle-007', status: 'completed', startedAt: t0, updatedAt: t0, completedStages: [], activeStage: 'Director' },
  ], t1), /refusing to discard recovery history/);
  assert.throws(() => recoverAgentCycleJournal([
    { cycleId: 'cycle-008', status: 'completed', startedAt: t0, updatedAt: t0, completedStages: [], activeStage: null },
    { cycleId: 'cycle-008', status: 'failed', startedAt: t0, updatedAt: t0, completedStages: [], activeStage: null },
  ], t1), /duplicate cycle IDs/);
});
