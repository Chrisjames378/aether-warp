const MAX_EVENT_IDS = 10_000;
const EVENT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const processedEvents = new Map<string, number>();

/**
 * Process-local PayPal delivery deduplication. Durable cross-instance idempotency
 * still requires a shared database unique constraint on provider + event ID.
 */
export function claimPayPalEvent(eventId: string, now = Date.now()): boolean {
  const id = eventId.trim();
  if (!id || id.length > 200) return false;

  for (const [key, expiresAt] of processedEvents) {
    if (expiresAt <= now) processedEvents.delete(key);
  }
  if (processedEvents.has(id)) return false;

  processedEvents.set(id, now + EVENT_TTL_MS);
  while (processedEvents.size > MAX_EVENT_IDS) {
    const oldest = processedEvents.keys().next().value as string | undefined;
    if (!oldest) break;
    processedEvents.delete(oldest);
  }
  return true;
}

export function resetPayPalEventClaims(): void {
  processedEvents.clear();
}
