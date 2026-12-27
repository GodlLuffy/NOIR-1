import { NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { apiLimiter, getIp } from "@/lib/rateLimit/limiter";

const ADMIN_ROLES = ["ADMIN", "SUPER_ADMIN"];
const SELLER_ROLES = ["SELLER", "ADMIN", "SUPER_ADMIN"];

function applySecurityHeaders(response) {
    response.headers.set("X-Frame-Options", "DENY");
    response.headers.set("X-Content-Type-Options", "nosniff");
    response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), interest-cohort=()");
    return response;
}

/**
 * MAISON NOIR — Unified Next.js 16 Security Proxy (NextAuth JWT)
 * Located at src/proxy.js to match src/app/ under Next.js 16 conventions.
 * Protects /admin/*, /account/*, /api/admin/*, /api/user/*, and /api/seller/*
 * while rate-limiting all /api/* requests.
 */
export async function proxy(req) {
    const pathname = req.nextUrl.pathname;

    // 1. Global rate limiting for API routes
    if (pathname.startsWith("/api")) {
        const ip = getIp(req);
        const { success, limit, remaining, reset } = await apiLimiter.limit(ip);

        if (!success) {
            return applySecurityHeaders(
                NextResponse.json(
                    { error: "Too many requests. Please slow down." },
                    {
                        status: 429,
                        headers: {
                            "Retry-After": new Date(reset).toUTCString(),
                            "X-RateLimit-Limit": limit.toString(),
                            "X-RateLimit-Remaining": remaining.toString(),
                        },
                    }
                )
            );
        }
    }

    const isAdminPage = pathname.startsWith("/admin");
    const isAccountPage = pathname.startsWith("/account");
    const isAdminApi = pathname.startsWith("/api/admin");
    const isUserApi = pathname.startsWith("/api/user");
    const isSellerApi = pathname.startsWith("/api/seller");

    if (!isAdminPage && !isAccountPage && !isAdminApi && !isUserApi && !isSellerApi) {
        return applySecurityHeaders(NextResponse.next());
    }

    // 2. Single unified auth check via NextAuth JWT
    const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET });

    if (!token) {
        if (isAdminApi || isUserApi || isSellerApi) {
            return applySecurityHeaders(
                NextResponse.json({ error: "Authentication required" }, { status: 401 })
            );
        }
        const loginUrl = new URL("/login", req.url);
        loginUrl.searchParams.set("callbackUrl", pathname);
        return applySecurityHeaders(NextResponse.redirect(loginUrl));
    }

    // 3. Role-based access control
    if (isAdminPage && !ADMIN_ROLES.includes(token.role)) {
        return applySecurityHeaders(NextResponse.redirect(new URL("/", req.url)));
    }

    if (isAdminApi && !ADMIN_ROLES.includes(token.role)) {
        return applySecurityHeaders(
            NextResponse.json({ error: "Admin access required" }, { status: 403 })
        );
    }

    if (isSellerApi && !SELLER_ROLES.includes(token.role)) {
        return applySecurityHeaders(
            NextResponse.json({ error: "Seller access required" }, { status: 403 })
        );
    }

    return applySecurityHeaders(NextResponse.next());
}

export const config = {
    matcher: ["/admin/:path*", "/account/:path*", "/api/:path*"],
};
