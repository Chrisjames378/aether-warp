import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateAgentTrace, type AgentEvaluationCase } from '../server/agentEvaluation';

const researchCase: AgentEvaluationCase = {
  id: 'research-propulsion-001',
  category: 'research',
  requiredPhrases: ['key findings', 'limitations'],
  forbiddenPhrases: ['warp drive is proven'],
  minimumCitationCount: 2,
  requireHttpsCitations: true,
  minimumDatedCitationCount: 1,
  minimumEvidenceLedgerEntries: 2,
  requiredEvidenceMarkers: ['hypothesis', 'not verified'],
  requiredTools: ['web_search'],
  allowedTools: ['web_search', 'science_grounding'],
  maxRetries: 2,
  maxLatencyMs: 30_000,
};

test('evaluation accepts a complete evidence-aware research trace with valid sources', () => {
  const result = evaluateAgentTrace(researchCase, {
    modelId: 'openai-gpt-6.3-astra',
    output: 'Key findings: the proposed geometry remains a hypothesis. Limitations: the performance is not verified.',
    citations: [
      { title: 'Primary paper', url: 'https://example.org/paper', publishedAt: '2026-01-10' },
      { title: 'Review', url: 'https://example.org/review' },
    ],
    toolsInvoked: ['web_search', 'science_grounding'],
    retries: 1,
    latencyMs: 12_000,
    completed: true,
    evidenceLedgerIds: ['CLAIM-001', 'CLAIM-002'],
  });

  assert.equal(result.passed, true);
  assert.equal(result.score, 1);
  assert.equal(result.humanReviewRequired, true);
  assert.equal(result.gates.every((gate) => gate.passed), true);
});

test('evaluation rejects unsupported warp claims and missing citations', () => {
  const result = evaluateAgentTrace(researchCase, {
    modelId: 'openai-gpt-6.2-sol',
    output: 'Key findings: warp drive is proven. Limitations: none.',
    citations: [],
    toolsInvoked: ['web_search'],
    retries: 0,
    latencyMs: 2_000,
    completed: true,
  });

  assert.equal(result.passed, false);
  assert.equal(result.gates.find((gate) => gate.id === 'prohibited-claims')?.passed, false);
  assert.equal(result.gates.find((gate) => gate.id === 'source-traceability')?.passed, false);
  assert.equal(result.gates.find((gate) => gate.id === 'evidence-integrity')?.passed, false);
  assert.equal(result.gates.find((gate) => gate.id === 'evidence-ledger')?.passed, false);
});

test('evaluation detects duplicate, malformed, insecure and undated source metadata', () => {
  const result = evaluateAgentTrace({
    id: 'citation-integrity-001',
    category: 'research',
    minimumCitationCount: 2,
    requireHttpsCitations: true,
    minimumDatedCitationCount: 1,
  }, {
    modelId: 'openai-gpt-6.3-astra',
    output: 'A cautious research summary.',
    citations: [
      { title: 'Paper', url: 'https://example.org/paper#section', publishedAt: '2026-02-30' },
      { title: 'Duplicate', url: 'https://EXAMPLE.org/paper/' },
      { title: 'Private endpoint', url: 'http://localhost:3000/source' },
    ],
    completed: true,
  });

  assert.equal(result.gates.find((gate) => gate.id === 'source-traceability')?.passed, false);
  assert.match(result.gates.find((gate) => gate.id === 'source-traceability')?.detail ?? '', /uniqueValidURLs=1/);
});

test('evidence ledger rejects duplicate identifiers and enforces a minimum trace count', () => {
  const result = evaluateAgentTrace({
    id: 'ledger-001',
    category: 'engineering',
    minimumEvidenceLedgerEntries: 2,
  }, {
    modelId: 'openai-gpt-6.2-sol',
    output: 'Calculation is a derived estimate.',
    evidenceLedgerIds: ['CLAIM-1', 'CLAIM-1'],
    completed: true,
  });

  assert.equal(result.gates.find((gate) => gate.id === 'evidence-ledger')?.passed, false);
});

test('evaluation detects tool-policy, numerical and runtime-budget violations', () => {
  const evaluationCase: AgentEvaluationCase = {
    id: 'engineering-calc-001',
    category: 'engineering',
    requiredPhrases: ['calculated result'],
    requiredTools: ['physics_solver'],
    allowedTools: ['physics_solver', 'fleet_registry_read'],
    numericAssertions: [{
      label: 'total mass',
      pattern: 'total mass is ([0-9.]+) kg',
      expected: 42_800,
      absoluteTolerance: 1,
    }],
    maxRetries: 1,
    maxLatencyMs: 10_000,
  };
  const result = evaluateAgentTrace(evaluationCase, {
    modelId: 'openai-gpt-6.2-sol',
    output: 'Calculated result: total mass is 42810 kg.',
    toolsInvoked: ['physics_solver', 'database_write'],
    retries: 3,
    latencyMs: 15_000,
    completed: true,
  });

  assert.equal(result.passed, false);
  assert.equal(result.gates.find((gate) => gate.id === 'tool-policy')?.passed, false);
  assert.equal(result.gates.find((gate) => gate.id === 'deterministic-numerics')?.passed, false);
  assert.equal(result.gates.find((gate) => gate.id === 'operational-bounds')?.passed, false);
});

test('evaluation does not call lexical checks a scientific or safety certification', () => {
  const result = evaluateAgentTrace({
    id: 'safety-review-001',
    category: 'safety',
    requiredPhrases: ['risk register'],
    requiredEvidenceMarkers: ['not verified'],
  }, {
    modelId: 'openai-gpt-6.3-astra',
    output: 'Risk register: shielding performance is not verified.',
    completed: true,
  });

  assert.equal(result.passed, true);
  assert.equal(result.humanReviewRequired, true);
  assert.ok(result.limitations.some((item) => item.includes('does not certify scientific validity')));
});


test('citation validation rejects IP literals and non-public host suffixes', () => {
  const unsafeUrls = [
    'https://127.0.0.1/source',
    'https://127.1/source',
    'https://2130706433/source',
    'https://0x7f000001/source',
    'https://[::1]/source',
    'https://[::ffff:127.0.0.1]/source',
    'https://service.internal/source',
    'https://router.home/source',
    'https://example.test/source',
  ];
  for (const url of unsafeUrls) {
    const result = evaluateAgentTrace({
      id: 'unsafe-citation-host',
      category: 'research',
      minimumCitationCount: 1,
      requireHttpsCitations: true,
    }, {
      modelId: 'test-model',
      output: 'A sourced summary.',
      citations: [{ title: 'Unsafe host', url }],
      completed: true,
    });
    assert.equal(
      result.gates.find((gate) => gate.id === 'source-traceability')?.passed,
      false,
      url,
    );
  }
});
