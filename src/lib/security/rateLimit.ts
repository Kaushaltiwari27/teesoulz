import { NextRequest, NextResponse } from 'next/server';

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const store = new Map<string, RateLimitEntry>();
const MAX_ENTRIES = 5000;

function cleanupExpired(now: number) {
  if (store.size < MAX_ENTRIES) return;
  for (const [key, entry] of store.entries()) {
    if (entry.resetAt <= now) {
      store.delete(key);
    }
  }
}

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return req.headers.get('x-real-ip') || 'unknown';
}

/**
 * Simple sliding-window rate limiter per IP + route key.
 * Returns a 429 NextResponse if limit is exceeded, or null if allowed.
 */
export function checkRateLimit(
  req: NextRequest,
  keyPrefix: string,
  maxRequests: number,
  windowMs: number
): NextResponse | null {
  const now = Date.now();
  cleanupExpired(now);

  const ip = getClientIp(req);
  const key = `${keyPrefix}:${ip}`;
  const existing = store.get(key);

  if (!existing || existing.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return null;
  }

  if (existing.count >= maxRequests) {
    const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    return NextResponse.json(
      {
        success: false,
        error: 'Too many requests. Please wait a moment and try again.',
      },
      {
        status: 429,
        headers: {
          'Retry-After': String(retryAfterSec),
        },
      }
    );
  }

  existing.count += 1;
  return null;
}
