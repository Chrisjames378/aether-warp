import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isSafetyCriticalReview,
  shouldAllowOfflineDiagnosticFallback,
} from '../server/modelSafetyPolicy';

test('safety review detection covers officer, go/no-go and flight-safety tasks', () => {
  assert.equal(isSafetyCriticalReview('You are Fleet Safety Officer', 'Assess the hazard.'), true);
  assert.equal(isSafetyCriticalReview('Return a verdict', 'Provide a flight safety review.'), true);
  assert.equal(isSafetyCriticalReview('Return JSON', 'Issue a go/no-go decision.'), true);
  assert.equal(isSafetyCriticalReview('Return JSON', 'Normal design summary.'), false);
});

test('offline diagnostic fallback is prohibited for safety-critical reviews', () => {
  assert.equal(shouldAllowOfflineDiagnosticFallback(true, 'Fleet Safety Officer', 'Assess.'), false);
  assert.equal(shouldAllowOfflineDiagnosticFallback(true, 'Review', 'go/no-go'), false);
  assert.equal(shouldAllowOfflineDiagnosticFallback(true, 'Research analyst', 'Summarise this task.'), true);
  assert.equal(shouldAllowOfflineDiagnosticFallback(false, 'Research analyst', 'Summarise this task.'), false);
});
