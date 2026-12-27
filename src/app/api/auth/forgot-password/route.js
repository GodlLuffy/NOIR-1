import { NextResponse } from "next/server";
import crypto from "crypto";
import prisma from "@/lib/prisma";
import { sendPasswordReset } from "@/lib/email";
import { rateLimit } from "@/lib/rate-limit";

const limiter = rateLimit({
    interval: 60 * 1000,
    uniqueTokenPerInterval: 500,
});

function createSignedResetToken(userId, email, secret) {
    const expiresAt = Date.now() + 60 * 60 * 1000; // 1 hour
    const payload = Buffer.from(JSON.stringify({ uid: userId, email, exp: expiresAt })).toString("base64url");
    const sig = crypto.createHmac("sha256", secret).update(payload).digest("base64url");
    return `${payload}.${sig}`;
}

export async function POST(req) {
    try {
        const ip = req.headers.get("x-forwarded-for") || "anonymous";
        const { isRateLimited } = limiter.check(null, 5, ip);
        if (isRateLimited) {
            return NextResponse.json({ error: "Too many reset requests. Please try again in a minute." }, { status: 429 });
        }

        const resendKey = process.env.RESEND_API_KEY;
        const secret = process.env.NEXTAUTH_SECRET;
        if (!resendKey || resendKey.startsWith("re_placeholder") || !secret) {
            return NextResponse.json(
                { error: "Password reset email is not configured on this server yet. Please contact support." },
                { status: 503 }
            );
        }

        const body = await req.json();
        const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
        }

        const user = await prisma.user.findUnique({
            where: { email },
            select: { id: true, name: true, email: true, password: true },
        });

        // Always return generic success message to prevent account enumeration
        if (user && user.password) {
            const token = createSignedResetToken(user.id, user.email, secret);
            const baseUrl = process.env.NEXTAUTH_URL || new URL(req.url).origin;
            const resetUrl = `${baseUrl}/login?resetToken=${encodeURIComponent(token)}`;
            await sendPasswordReset({ to: user.email, name: user.name || "", resetUrl });
        }

        return NextResponse.json(
            { message: "If an account exists for that email, a password reset link has been sent." },
            { status: 200 }
        );
    } catch (error) {
        console.error("FORGOT_PASSWORD_ERROR:", error.message);
        return NextResponse.json({ error: "Unable to process password reset right now." }, { status: 500 });
    }
}
