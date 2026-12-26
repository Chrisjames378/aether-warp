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

test('journal sanitizes persisted input and caps retained entries', () => {
  let journal: AgentCycleCheckpoint[] = [];
  for (let i = 0; i < 25; i++) journal = startAgentCycle(journal, `cycle-${String(i).padStart(3, '0')}`, t0);
  assert.equal(getAgentCycleJournalSnapshot(journal).length, 20);
  const recovered = recoverAgentCycleJournal([{ cycleId: 'bad', status: 'running' }], t1);
  assert.deepEqual(recovered.journal, []);
});
