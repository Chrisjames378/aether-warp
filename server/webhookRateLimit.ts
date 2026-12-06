const WINDOW_MS = 60_000;
const MAX_REQUESTS = 30;
const MAX_KEYS = 10_000;
interface Bucket { startedAt: number; count: number; }
const buckets = new Map<string, Bucket>();

export function allowWebhookRequest(key: string, now = Date.now()): boolean {
  const normalized = key.trim().slice(0, 200);
  if (!normalized) return false;
  for (const [candidate, bucket] of buckets) {
    if (now - bucket.startedAt >= WINDOW_MS) buckets.delete(candidate);
  }
  let bucket = buckets.get(normalized);
  if (!bucket || now - bucket.startedAt >= WINDOW_MS) {
    bucket = { startedAt: now, count: 0 };
    buckets.set(normalized, bucket);
  }
  if (bucket.count >= MAX_REQUESTS) return false;
  bucket.count += 1;
  if (buckets.size > MAX_KEYS) {
    const oldestKey = buckets.keys().next().value as string | undefined;
    if (oldestKey) buckets.delete(oldestKey);
  }
  return true;
}

export function resetWebhookRateLimits(): void {
  buckets.clear();
}
