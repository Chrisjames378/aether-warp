import test from 'node:test';
import assert from 'node:assert/strict';
import { claimPayPalEvent, resetPayPalEventClaims } from '../server/paypalEventGuard.ts';

test('PayPal event IDs are claimed once and duplicate deliveries are rejected', () => {
  resetPayPalEventClaims();
  assert.equal(claimPayPalEvent('evt-123', 1_000), true);
  assert.equal(claimPayPalEvent('evt-123', 2_000), false);
  assert.equal(claimPayPalEvent('evt-456', 2_000), true);
});

test('expired PayPal event claims can be accepted again', () => {
  resetPayPalEventClaims();
  assert.equal(claimPayPalEvent('evt-expire', 1_000), true);
  assert.equal(claimPayPalEvent('evt-expire', 604_801_001), true);
});

test('invalid PayPal event identifiers are rejected', () => {
  resetPayPalEventClaims();
  assert.equal(claimPayPalEvent(''), false);
  assert.equal(claimPayPalEvent('x'.repeat(201)), false);
});
