import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

/**
 * MAISON NOIR — Sovereign Rate Limiting (Shield Layer)
 * Powered by Upstash Redis for global distributed protection.
 */

const hasUpstashConfig = Boolean(
    process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
);

const isBuildPhase = process.env.NEXT_PHASE === "phase-production-build";

if (!hasUpstashConfig && !isBuildPhase && !globalThis.__noirRateLimitWarned) {
    globalThis.__noirRateLimitWarned = true;
    console.warn(
        "[RATE-LIMIT] Upstash Redis not configured. Using per-instance in-memory rate limiting; set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN for distributed protection."
    );
}

const createMemoryFallbackLimiter = (maxRequests, windowMs) => {
    const buckets = new Map();
    const MAX_KEYS = 5_000;

    return {
        async limit(identifier = "anonymous") {
            const now = Date.now();
            const cutoff = now - windowMs;
            const key = String(identifier);
            const existing = (buckets.get(key) || []).filter((ts) => ts > cutoff);

            if (existing.length >= maxRequests) {
                return {
                    success: false,
                    limit: maxRequests,
                    remaining: 0,
                    reset: existing[0] + windowMs,
                };
            }

            if (buckets.size >= MAX_KEYS && !buckets.has(key)) {
                const firstKey = buckets.keys().next().value;
                if (firstKey !== undefined) buckets.delete(firstKey);
            }

            existing.push(now);
            buckets.set(key, existing);

            return {
                success: true,
                limit: maxRequests,
                remaining: Math.max(0, maxRequests - existing.length),
                reset: now + windowMs,
            };
        },
    };
};

const redis = hasUpstashConfig
    ? new Redis({
        url: process.env.UPSTASH_REDIS_REST_URL,
        token: process.env.UPSTASH_REDIS_REST_TOKEN,
    })
    : null;

// ── Rate Limiters ─────────────────────────────────────────────

// 1. Login Limiter: 5 attempts per 15 minutes per IP
export const loginLimiter = redis
    ? new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(5, "15 m"),
        analytics: true,
        prefix: "noir:ratelimit:login",
    })
    : createMemoryFallbackLimiter(5, 15 * 60 * 1000);

// 2. Signup Limiter: 3 attempts per 1 hour per IP
export const signupLimiter = redis
    ? new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(3, "1 h"),
        analytics: true,
        prefix: "noir:ratelimit:signup",
    })
    : createMemoryFallbackLimiter(3, 60 * 60 * 1000);

// 3. Checkout Limiter: 10 attempts per 1 minute per UserID
export const checkoutLimiter = redis
    ? new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(10, "1 m"),
        analytics: true,
        prefix: "noir:ratelimit:checkout",
    })
    : createMemoryFallbackLimiter(10, 60 * 1000);

// 4. API Limiter: 100 attempts per 1 minute per IP (General purpose)
export const apiLimiter = redis
    ? new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(100, "1 m"),
        analytics: true,
        prefix: "noir:ratelimit:api",
    })
    : createMemoryFallbackLimiter(100, 60 * 1000);

/**
 * Helper to extract IP for rate limiting from request headers.
 */
export function getIp(req) {
    const forwarded = req.headers.get("x-forwarded-for");
    if (forwarded) return forwarded.split(",")[0].trim();
    return "127.0.0.1";
}
