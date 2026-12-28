import test from 'node:test';
import assert from 'node:assert/strict';
import { describeEvidenceClass, ENGINEERING_EVIDENCE_BOUNDARY } from '../src/shared/evidencePolicy';

test('evidence classes use explicit, distinct labels', () => {
  assert.match(describeEvidenceClass('measured'), /^MEASURED/);
  assert.match(describeEvidenceClass('derived'), /^DERIVED/);
  assert.match(describeEvidenceClass('simulated'), /^SIMULATED/);
  assert.match(describeEvidenceClass('hypothesis'), /^HYPOTHESIS/);
});

test('agent evidence boundary prevents simulation and hypothesis overclaiming', () => {
  assert.match(ENGINEERING_EVIDENCE_BOUNDARY, /NOT VERIFIED/);
  assert.match(ENGINEERING_EVIDENCE_BOUNDARY, /speculative/);
  assert.match(ENGINEERING_EVIDENCE_BOUNDARY, /measured result/);
});
