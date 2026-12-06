import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewConsensusOutputs } from '../server/consensusReview.ts';

test('consensus review flags explicit opposing safety claims', () => {
  const result = reviewConsensusOutputs(
    'The proposed configuration is unsafe and dangerous.',
    'The proposed configuration is safe and low risk.',
  );
  assert.equal(result.status, 'review_required');
  assert.ok(result.contradictionSignals.includes('Opposing safety language'));
});

test('consensus review flags materially different numeric claims', () => {
  const result = reviewConsensusOutputs(
    'Estimated system temperature is 1200 K and power is 4.5 GW.',
    'Estimated system temperature is 900 K and power is 4.5 GW.',
  );
  assert.equal(result.status, 'review_required');
  assert.ok(result.unmatchedNumbers.length >= 2);
});

test('no obvious conflict is not labelled as agreement or validation', () => {
  const result = reviewConsensusOutputs(
    'The concept needs more data before any conclusion.',
    'Additional measurements are required before a conclusion.',
  );
  assert.equal(result.status, 'no_obvious_conflict_detected');
  assert.match(result.limitation, /do not establish semantic agreement/i);
});
