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

if (!hasUpstashConfig && process.env.NODE_ENV === "production" && !isBuildPhase) {
    throw new Error("Upstash Redis environment variables are missing");
}

if (!hasUpstashConfig && !isBuildPhase) {
    console.warn("[RATE-LIMIT] Upstash Redis not configured. Rate limiting disabled in development.");
}

const createDevFallbackLimiter = (maxRequests) => ({
    async limit() {
        return {
            success: true,
            limit: maxRequests,
            remaining: maxRequests,
            reset: Date.now() + 60_000,
        };
    },
});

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
    : createDevFallbackLimiter(5);

// 2. Signup Limiter: 3 attempts per 1 hour per IP
export const signupLimiter = redis
    ? new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(3, "1 h"),
        analytics: true,
        prefix: "noir:ratelimit:signup",
    })
    : createDevFallbackLimiter(3);

// 3. Checkout Limiter: 10 attempts per 1 minute per UserID
export const checkoutLimiter = redis
    ? new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(10, "1 m"),
        analytics: true,
        prefix: "noir:ratelimit:checkout",
    })
    : createDevFallbackLimiter(10);

// 4. API Limiter: 100 attempts per 1 minute per IP (General purpose)
export const apiLimiter = redis
    ? new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(100, "1 m"),
        analytics: true,
        prefix: "noir:ratelimit:api",
    })
    : createDevFallbackLimiter(100);

/**
 * Helper to extract IP for rate limiting from request headers.
 */
export function getIp(req) {
    const forwarded = req.headers.get("x-forwarded-for");
    if (forwarded) return forwarded.split(",")[0].trim();
    return "127.0.0.1";
}
