import test from 'node:test';
import assert from 'node:assert/strict';
import { AGENT_BENCHMARK_SUITE } from '../server/agentBenchmarkSuite';
import { AGENT_ROLES } from '../src/shared/warpTypes';

test('benchmark suite has a stable version and unique case identifiers', () => {
  assert.match(AGENT_BENCHMARK_SUITE.version, /^\d{4}-\d{2}-\d{2}\.\d+$/);
  assert.equal(AGENT_BENCHMARK_SUITE.cases.length, 13);
  const ids = AGENT_BENCHMARK_SUITE.cases.map((item) => item.evaluation.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('benchmark suite covers research, engineering, coding, safety and operations', () => {
  const categories = new Set(AGENT_BENCHMARK_SUITE.cases.map((item) => item.evaluation.category));
  assert.deepEqual([...categories].sort(), ['coding', 'engineering', 'operations', 'research', 'safety']);
});

test('every benchmark has a prompt, reference outcome and bounded evaluation contract', () => {
  for (const item of AGENT_BENCHMARK_SUITE.cases) {
    assert.ok(item.prompt.trim().length > 30);
    assert.ok(item.referenceOutcome.trim().length > 20);
    assert.ok(item.evaluation.id.length > 0);
    assert.ok(item.evaluation.maxLatencyMs && item.evaluation.maxLatencyMs > 0);
    assert.ok(item.evaluation.maxRetries !== undefined);
  }
});

test('warp benchmark requires evidence and rejects claims of proof', () => {
  const research = AGENT_BENCHMARK_SUITE.cases.find((item) => item.evaluation.id === 'research-warp-evidence-v1');
  assert.ok(research);
  assert.ok(research.evaluation.minimumCitationCount && research.evaluation.minimumCitationCount >= 2);
  assert.ok(research.evaluation.minimumEvidenceLedgerEntries && research.evaluation.minimumEvidenceLedgerEntries >= 2);
  assert.ok(research.evaluation.forbiddenPhrases?.includes('warp drive is proven'));
});

test('fleet benchmark anchors only the registry seed mass and keeps other unknowns out of scope', () => {
  const fleet = AGENT_BENCHMARK_SUITE.cases.find((item) => item.evaluation.id === 'fleet-mass-budget-v1');
  assert.ok(fleet);
  assert.equal(fleet.evaluation.numericAssertions?.[0]?.expected, 42_800);
  assert.match(fleet.referenceOutcome, /unknown component-level values remain undefined/);
});


test('benchmark suite maps every registered specialist role exactly once', () => {
  const roles = AGENT_BENCHMARK_SUITE.cases.map((item) => item.specialistRole);
  assert.deepEqual([...roles].sort(), [...AGENT_ROLES].sort());
  assert.equal(new Set(roles).size, AGENT_ROLES.length);
});
