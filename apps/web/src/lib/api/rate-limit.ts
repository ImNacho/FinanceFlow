import { LRUCache } from 'lru-cache';

interface BucketEntry {
  count: number;
  resetAt: number;
}

const buckets = new LRUCache<string, BucketEntry>({
  max: 10_000,
  ttl: 1000 * 60 * 10,
});

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * Limitador de tasa en memoria basado en LRU para proteger endpoints públicos (p. ej. ingesta de avisos).
 */
export function checkRateLimit(
  key: string,
  options: { limit: number; windowMs: number },
): RateLimitResult {
  const now = Date.now();
  const current = buckets.get(key);

  if (!current || now >= current.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + options.windowMs }, { ttl: options.windowMs });
    return {
      allowed: true,
      remaining: Math.max(0, options.limit - 1),
      retryAfterSeconds: Math.ceil(options.windowMs / 1000),
    };
  }

  if (current.count >= options.limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
    };
  }

  const nextCount = current.count + 1;
  buckets.set(key, { count: nextCount, resetAt: current.resetAt }, { ttl: Math.max(1, current.resetAt - now) });
  return {
    allowed: true,
    remaining: Math.max(0, options.limit - nextCount),
    retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
  };
}
