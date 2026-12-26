import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSafetyVerdict } from '../server/agentSafetyVerdict';

test('accepts an explicit low-risk approval', () => {
  const result = parseSafetyVerdict(JSON.stringify({
    approved: true,
    risk_level: 'low',
    note: 'All declared checks passed within the simulated test envelope.',
  }));
  assert.deepEqual(result, {
    approved: true,
    riskLevel: 'LOW',
    note: 'All declared checks passed within the simulated test envelope.',
    valid: true,
  });
});

test('holds explicit rejection and high or critical risk even if approved is true', () => {
  for (const risk_level of ['high', 'critical']) {
    const result = parseSafetyVerdict(JSON.stringify({
      approved: true, risk_level, note: 'Unresolved high-severity hazard.',
    }));
    assert.equal(result.approved, false);
    assert.equal(result.valid, true);
  }
  assert.equal(parseSafetyVerdict(JSON.stringify({
    approved: false, risk_level: 'moderate', note: 'A control remains unverified.',
  })).approved, false);
});

test('fails closed on empty, malformed, non-object and oversized responses', () => {
  for (const input of ['', 'not json', '[]', 'null', 'x'.repeat(20_001)]) {
    const result = parseSafetyVerdict(input);
    assert.equal(result.approved, false);
    assert.equal(result.valid, false);
    assert.equal(result.riskLevel, 'UNKNOWN');
  }
});

test('fails closed when required verdict fields are missing or invalid', () => {
  const cases = [
    { risk_level: 'low', note: 'No explicit approval flag.' },
    { approved: true, note: 'No risk classification.' },
    { approved: true, risk_level: 'unknown', note: 'Unknown risk.' },
    { approved: true, risk_level: 'low', note: ' ' },
    { approved: 'true', risk_level: 'low', note: 'Wrong type.' },
  ];
  for (const candidate of cases) {
    const result = parseSafetyVerdict(JSON.stringify(candidate));
    assert.equal(result.approved, false);
    assert.equal(result.valid, false);
  }
});

test('accepts a fenced JSON response but never treats malformed fences as approval', () => {
  const result = parseSafetyVerdict('```json\n{"approved":true,"risk_level":"moderate","note":"Controls accounted for."}\n```');
  assert.equal(result.approved, true);
  assert.equal(parseSafetyVerdict('```json\n{"approved":true}\n```').approved, false);
});
