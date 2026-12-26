import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAgentChallenge } from '../server/agentChallenge';

const claimId = 'propulsion-finding';
const valid = {
  status: 'complete',
  summary: 'Independent challenge completed; one unresolved objection remains open.',
  findings: [{
    findingId: 'finding-001',
    targetClaim: claimId,
    severity: 'HIGH',
    objection: 'The energy-condition assumption is not supported by the cited derivation.',
    falsificationTest: 'Reproduce the derivation with explicit boundary conditions and independent review.',
    disposition: 'open',
  }],
};

test('accepts claim-linked challenge findings and keeps them open', () => {
  const result = parseAgentChallenge(JSON.stringify(valid), claimId);
  assert.equal(result.valid, true);
  assert.equal(result.complete, true);
  assert.equal(result.blockingFindings, 1);
  assert.equal(result.findings[0].disposition, 'open');
});

test('accepts a complete challenge with no findings', () => {
  const result = parseAgentChallenge(JSON.stringify({
    status: 'complete',
    summary: 'No objection identified within the stated scope; independent verification remains necessary.',
    findings: [],
  }), claimId);
  assert.equal(result.valid, true);
  assert.equal(result.blockingFindings, 0);
});

test('rejects missing, malformed, oversized and incomplete challenge responses', () => {
  for (const input of ['', 'not json', '[]', 'x'.repeat(20_001), JSON.stringify({ status: 'complete' })]) {
    assert.equal(parseAgentChallenge(input, claimId).valid, false);
  }
});

test('rejects unlinked, duplicate, unsupported or already-dismissed findings', () => {
  const cases = [
    { ...valid, findings: [{ ...valid.findings[0], targetClaim: 'other-claim' }] },
    { ...valid, findings: [valid.findings[0], valid.findings[0]] },
    { ...valid, findings: [{ ...valid.findings[0], disposition: 'dismissed' }] },
    { ...valid, findings: [{ ...valid.findings[0], severity: 'unknown' }] },
    { ...valid, extra: true },
  ];
  for (const candidate of cases) {
    assert.equal(parseAgentChallenge(JSON.stringify(candidate), claimId).valid, false);
  }
});

test('requires the expected opaque claim identifier', () => {
  assert.equal(parseAgentChallenge(JSON.stringify(valid), 'bad').valid, false);
});
