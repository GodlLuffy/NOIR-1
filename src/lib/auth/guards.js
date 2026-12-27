import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth-options";

export const ADMIN_ROLES = ["ADMIN", "SUPER_ADMIN"];

export function isAdminRole(role) {
    return typeof role === "string" && ADMIN_ROLES.includes(role);
}

/**
 * Server Component guard for /admin pages.
 * Redirects unauthenticated users to /login and non-admins to /.
 */
export async function requireAdminPage(callbackUrl = "/admin") {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
        redirect(`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`);
    }
    if (!isAdminRole(session.user.role)) {
        redirect("/");
    }
    return session;
}

/**
 * Route Handler guard for /api/admin/* endpoints.
 * Returns { session, errorResponse } — return errorResponse immediately if present.
 */
export async function requireAdminApi(allowedRoles = ADMIN_ROLES) {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
        return {
            session: null,
            errorResponse: NextResponse.json({ error: "Authentication required" }, { status: 401 }),
        };
    }
    if (!allowedRoles.includes(session.user.role)) {
        return {
            session: null,
            errorResponse: NextResponse.json({ error: "Admin access required" }, { status: 403 }),
        };
    }
    return { session, errorResponse: null };
}
