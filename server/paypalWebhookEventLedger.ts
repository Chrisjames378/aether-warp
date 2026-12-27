export interface PayPalEventLedgerResult {
  eventIds: string[];
  duplicate: boolean;
}

/**
 * Returns a bounded event-ID ledger. The caller must persist the returned
 * list atomically with the corresponding billing-state mutation.
 */
export function recordPayPalWebhookEventId(
  currentIds: readonly string[],
  eventId: string,
  maxEntries = 2_000,
): PayPalEventLedgerResult {
  if (typeof eventId !== 'string' || eventId.length === 0 || eventId.length > 128 || /[\r\n]/.test(eventId)) {
    throw new TypeError('PayPal event ID must contain 1–128 non-newline characters.');
  }
  if (!Number.isSafeInteger(maxEntries) || maxEntries < 1) {
    throw new TypeError('PayPal event ledger capacity must be a positive safe integer.');
  }
  const normalized = currentIds.filter(
    (id): id is string => typeof id === 'string' && id.length > 0 && id.length <= 128,
  ).slice(-maxEntries);
  if (normalized.includes(eventId)) return { eventIds: normalized, duplicate: true };
  return { eventIds: [...normalized, eventId].slice(-maxEntries), duplicate: false };
}
