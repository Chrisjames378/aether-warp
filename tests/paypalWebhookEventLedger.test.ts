import assert from 'node:assert/strict';
import testCase from 'node:test';
import { recordPayPalWebhookEventId } from '../server/paypalWebhookEventLedger';

testCase('records new PayPal event IDs and detects duplicates', () => {
  const first = recordPayPalWebhookEventId(['old-event'], 'event-123');
  assert.deepEqual(first, { eventIds: ['old-event', 'event-123'], duplicate: false });
  const duplicate = recordPayPalWebhookEventId(first.eventIds, 'event-123');
  assert.deepEqual(duplicate, { eventIds: ['old-event', 'event-123'], duplicate: true });
});

testCase('bounds the retained event ID history', () => {
  const result = recordPayPalWebhookEventId(['a', 'b', 'c'], 'd', 3);
  assert.deepEqual(result, { eventIds: ['b', 'c', 'd'], duplicate: false });
});

testCase('rejects invalid IDs and capacities', () => {
  assert.throws(() => recordPayPalWebhookEventId([], ''));
  assert.throws(() => recordPayPalWebhookEventId([], 'x'.repeat(129)));
  assert.throws(() => recordPayPalWebhookEventId([], 'event\n1'));
  assert.throws(() => recordPayPalWebhookEventId([], 'event', 0));
});
