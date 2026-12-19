const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 10;

const bucketMap = new Map<string, number[]>();

/**
 * Lightweight in-memory per-business/user rate limiter for MVP AI requests.
 * Avoids external Redis/paid infrastructure.
 */
export function checkEnquiryRateLimit(key: string): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  const now = Date.now();
  const existing = (bucketMap.get(key) ?? []).filter(
    (ts) => now - ts < WINDOW_MS
  );

  if (existing.length >= MAX_REQUESTS_PER_WINDOW) {
    const oldest = existing[0];
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((WINDOW_MS - (now - oldest)) / 1000)
    );
    return { allowed: false, retryAfterSeconds };
  }

  existing.push(now);
  bucketMap.set(key, existing);
  return { allowed: true, retryAfterSeconds: 0 };
}
