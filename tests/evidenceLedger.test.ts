import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendEvidenceRecord,
  getEvidenceSnapshot,
  resetEvidenceLedger,
  verifyEvidenceChain,
} from '../server/evidenceLedger.ts';

test('evidence ledger records provenance and verifies its hash chain', () => {
  resetEvidenceLedger();
  const record = appendEvidenceRecord({
    agent: 'Propulsion Physicist',
    sourceKind: 'model_output',
    source: 'Google Gemini / gemini-2.5-pro',
    claim: 'Illustrative analysis only; requires independent validation.',
    confidence: 1.4,
    recordedAt: '2026-12-06T00:00:00.000Z',
  });
  assert.equal(record.confidence, 1);
  assert.equal(record.status, 'unverified');
  assert.equal(verifyEvidenceChain(), true);
  assert.equal(getEvidenceSnapshot().records.length, 1);
});

test('invalid confidence is represented as unknown, not fabricated certainty', () => {
  resetEvidenceLedger();
  const record = appendEvidenceRecord({
    agent: 'Director',
    sourceKind: 'model_output',
    source: 'test provider',
    claim: 'Test claim',
    confidence: Number.NaN,
  });
  assert.equal(record.confidence, null);
  assert.equal(verifyEvidenceChain(), true);
});

test('ledger remains bounded while preserving its rolling chain anchor', () => {
  resetEvidenceLedger();
  for (let i = 0; i < 510; i += 1) {
    appendEvidenceRecord({
      agent: 'Research',
      sourceKind: 'calculation',
      source: 'test',
      claim: `record ${i}`,
    });
  }
  const snapshot = getEvidenceSnapshot();
  assert.equal(snapshot.count, 500);
  assert.notEqual(snapshot.anchorHash, 'GENESIS');
  assert.equal(snapshot.chainValid, true);
});
