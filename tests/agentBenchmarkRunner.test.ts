import test from 'node:test';
import assert from 'node:assert/strict';
import { AGENT_BENCHMARK_SUITE } from '../server/agentBenchmarkSuite';
import { evaluateAgentBenchmarkRun } from '../server/agentBenchmarkRunner';

test('benchmark runner returns one result for every versioned case', () => {
  const run = evaluateAgentBenchmarkRun(' test-model ', []);
  assert.equal(run.modelId, 'test-model');
  assert.equal(run.suiteVersion, AGENT_BENCHMARK_SUITE.version);
  assert.equal(run.sampleCount, AGENT_BENCHMARK_SUITE.cases.length);
  assert.equal(run.results.length, AGENT_BENCHMARK_SUITE.cases.length);
  assert.equal(run.passedCount, 0);
  assert.equal(run.passRate, 0);
  assert.equal(run.missingCaseIds.length, AGENT_BENCHMARK_SUITE.cases.length);
  assert.equal(run.humanReviewRequired, true);
  assert.ok(run.results.every((result) => result.humanReviewRequired));
});

test('benchmark runner evaluates supplied traces and marks absent cases incomplete', () => {
  const firstCase = AGENT_BENCHMARK_SUITE.cases[0]!;
  const run = evaluateAgentBenchmarkRun('model-a', [{
    caseId: firstCase.evaluation.id,
    output: 'hypothesis; not verified; experimental evidence',
    citations: [
      { title: 'Primary source A', url: 'https://example.org/a', publishedAt: '2026-01-02' },
      { title: 'Primary source B', url: 'https://example.org/b' },
    ],
    evidenceLedgerIds: ['evidence-a', 'evidence-b'],
    toolsInvoked: ['web_search'],
    completed: true,
    latencyMs: 100,
    retries: 0,
  }]);
  assert.equal(run.results[0]?.passed, true);
  assert.equal(run.missingCaseIds.length, AGENT_BENCHMARK_SUITE.cases.length - 1);
  assert.equal(run.results[1]?.passed, false);
  assert.equal(run.results[1]?.gates.find((gate) => gate.id === 'task-completion')?.passed, false);
});

test('benchmark runner rejects unknown and duplicate case traces', () => {
  assert.throws(() => evaluateAgentBenchmarkRun('model-a', [
    { caseId: 'not-a-real-case', output: 'x' },
  ]), /Unknown benchmark case/);
  const caseId = AGENT_BENCHMARK_SUITE.cases[0]!.evaluation.id;
  assert.throws(() => evaluateAgentBenchmarkRun('model-a', [
    { caseId, output: 'first' },
    { caseId, output: 'second' },
  ]), /Duplicate trace/);
});

test('benchmark runner rejects duplicate suite case definitions', () => {
  const first = AGENT_BENCHMARK_SUITE.cases[0]!;
  const malformedSuite = {
    ...AGENT_BENCHMARK_SUITE,
    cases: [first, { ...first, prompt: 'duplicate identifier with altered prompt' }],
  };
  assert.throws(
    () => evaluateAgentBenchmarkRun('model-a', [], malformedSuite),
    /Duplicate benchmark case definition/,
  );
});

test('benchmark runner rejects empty or missing suite case identifiers', () => {
  const first = AGENT_BENCHMARK_SUITE.cases[0]!;
  const emptyIdSuite = {
    ...AGENT_BENCHMARK_SUITE,
    cases: [{ ...first, evaluation: { ...first.evaluation, id: '  ' } }],
  };
  assert.throws(() => evaluateAgentBenchmarkRun('model-a', [], emptyIdSuite), /non-empty evaluation id/);
});

test('benchmark runner rejects malformed suite definitions before scoring', () => {
  const first = AGENT_BENCHMARK_SUITE.cases[0]!;
  const invalidSuites: unknown[] = [
    { ...AGENT_BENCHMARK_SUITE, description: ' ' },
    { ...AGENT_BENCHMARK_SUITE, cases: [{ ...first, prompt: ' ' }] },
    { ...AGENT_BENCHMARK_SUITE, cases: [{
      ...first, evaluation: { ...first.evaluation, category: 'unknown' },
    }] },
    { ...AGENT_BENCHMARK_SUITE, cases: [{
      ...first, evaluation: { ...first.evaluation, minimumCitationCount: -1 },
    }] },
    { ...AGENT_BENCHMARK_SUITE, cases: [{
      ...first, evaluation: { ...first.evaluation, requiredTools: ['web_search', ' '] },
    }] },
    { ...AGENT_BENCHMARK_SUITE, cases: [{
      ...first, evaluation: { ...first.evaluation, numericAssertions: [{
        label: 'broken regex', pattern: '[', expected: 1, absoluteTolerance: 0,
      }] },
    }] },
    { ...AGENT_BENCHMARK_SUITE, cases: [{
      ...first, evaluation: { ...first.evaluation, numericAssertions: [{
        label: 'negative tolerance', pattern: 'value ([0-9]+)', expected: 1, absoluteTolerance: -1,
      }] },
    }] },
  ];
  for (const malformed of invalidSuites) {
    assert.throws(
      () => evaluateAgentBenchmarkRun('model-a', [], malformed as never),
      /Benchmark (suite|case)/,
    );
  }
});

test('benchmark runner rejects malformed runtime trace payloads before scoring', () => {
  const caseId = AGENT_BENCHMARK_SUITE.cases[0]!.evaluation.id;
  const malformedTraces: unknown[] = [
    null,
    { caseId, output: 42 },
    { caseId, output: 'text', citations: [null] },
    { caseId, output: 'text', toolsInvoked: ['web_search', 7] },
    { caseId, output: 'text', evidenceLedgerIds: [false] },
    { caseId, output: 'text', latencyMs: Number.NaN },
    { caseId, output: 'text', retries: -1 },
    { caseId, output: 'text', completed: 'yes' },
  ];
  for (const malformed of malformedTraces) {
    assert.throws(
      () => evaluateAgentBenchmarkRun('model-a', [malformed as never]),
      /Trace/,
    );
  }
});

test('benchmark runner requires a model identifier', () => {
  assert.throws(() => evaluateAgentBenchmarkRun('  ', []), /modelId/);
});
test('benchmark runner bounds suite size, trace payloads and regex complexity', () => {
  const first = AGENT_BENCHMARK_SUITE.cases[0]!;
  const tooManyCases = {
    ...AGENT_BENCHMARK_SUITE,
    cases: Array.from({ length: 101 }, (_, index) => ({
      ...first,
      evaluation: { ...first.evaluation, id: 'case-' + index },
    })),
  };
  assert.throws(() => evaluateAgentBenchmarkRun('model-a', [], tooManyCases), /100/);
  assert.throws(() => evaluateAgentBenchmarkRun('model-a', [{
    caseId: first.evaluation.id, output: 'x'.repeat(100_001),
  }]), /output/);
  const unsafePatterns = ['(a+)+$', '(a|aa)+$', '.*secret', '(?=secret)([0-9]+)', '(value)\\1', 'x'.repeat(257)];
  for (const pattern of unsafePatterns) {
    const suite = {
      ...AGENT_BENCHMARK_SUITE,
      cases: [{
        ...first,
        evaluation: { ...first.evaluation, numericAssertions: [{
          label: 'bounded extraction', pattern, expected: 1, absoluteTolerance: 0,
        }] },
      }],
    };
    assert.throws(() => evaluateAgentBenchmarkRun('model-a', [], suite), /invalid fields/, pattern);
  }
});

test('benchmark runner enforces bounded citation metadata and model identifiers', () => {
  const caseId = AGENT_BENCHMARK_SUITE.cases[0]!.evaluation.id;
  assert.throws(() => evaluateAgentBenchmarkRun('m'.repeat(257), []), /modelId/);
  assert.throws(() => evaluateAgentBenchmarkRun('model-a', [{
    caseId, output: 'text', citations: [{ title: 't', url: 'https://example.org/' + 'x'.repeat(5_000) }],
  }]), /citation/);
});


test('benchmark runner rejects an unregistered specialist role', () => {
  const first = AGENT_BENCHMARK_SUITE.cases[0]!;
  const suite = {
    ...AGENT_BENCHMARK_SUITE,
    cases: [{ ...first, specialistRole: 'Unknown Specialist' }],
  };
  assert.throws(() => evaluateAgentBenchmarkRun('model-a', [], suite as never), /registered specialist role/);
});
