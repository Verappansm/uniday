import type { NextRequest } from 'next/server';

/**
 * Small in-memory failure counter. It is per server process, so on serverless
 * hosting it slows down brute force but does not replace a platform rate limit.
 */
const WINDOW_MS = 15 * 60 * 1000;
const MAX_TRACKED_KEYS = 10_000;
const failures = new Map<string, { count: number; resetAt: number }>();

export function clientKey(request: NextRequest): string {
  return (
    request.headers.get('x-real-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown'
  );
}

/** Seconds until the caller may retry, or 0 when not limited. */
export function retryAfter(key: string, maxFailures: number): number {
  const entry = failures.get(key);
  if (!entry) return 0;
  const now = Date.now();
  if (entry.resetAt <= now) {
    failures.delete(key);
    return 0;
  }
  return entry.count >= maxFailures ? Math.ceil((entry.resetAt - now) / 1000) : 0;
}

export function recordFailure(key: string) {
  const now = Date.now();
  if (failures.size >= MAX_TRACKED_KEYS) {
    for (const [k, v] of failures) if (v.resetAt <= now) failures.delete(k);
    if (failures.size >= MAX_TRACKED_KEYS) failures.clear();
  }
  const entry = failures.get(key);
  if (!entry || entry.resetAt <= now) failures.set(key, { count: 1, resetAt: now + WINDOW_MS });
  else entry.count += 1;
}

export function clearFailures(key: string) {
  failures.delete(key);
}
