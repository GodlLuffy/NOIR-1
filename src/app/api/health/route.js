import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export async function GET() {
    const start = Date.now();
    
    try {
        // 1. Check Database Health
        await prisma.$queryRaw`SELECT 1`;
        
        const uptime = process.uptime();
        const latency = Date.now() - start;

        return NextResponse.json({
            status: "healthy",
            timestamp: new Date().toISOString(),
            service: "MAISON NOIR API",
            latency: `${latency}ms`,
            uptime: `${Math.floor(uptime)}s`,
            checks: {
                database: "connected",
                cache: "standby" // Redis placeholder
            },
            version: "1.2.0-SOVEREIGN"
        }, { status: 200 });

    } catch (error) {
        const raw = process.env.DATABASE_URL || "";
        const afterAt = raw.includes("@") ? raw.slice(raw.lastIndexOf("@") + 1) : "";
        let parsed = null;
        try {
            parsed = new URL(raw);
        } catch {
            parsed = null;
        }
        const diag = {
            hasValue: raw.length > 0,
            totalLength: raw.length,
            validUrl: Boolean(parsed),
            protocol: parsed?.protocol || null,
            parsedHostnameLength: parsed?.hostname?.length ?? 0,
            parsedPort: parsed?.port || null,
            parsedPath: parsed?.pathname || null,
            afterLastAtLength: afterAt.length,
            afterLastAtHasPooler: afterAt.includes("pooler.supabase.com"),
            afterLastAtHas5432: afterAt.includes(":5432"),
            atCount: (raw.match(/@/g) || []).length,
            hasWhitespace: /\s/.test(raw),
            hasBrackets: /[\[\]]/.test(raw),
            hasQuotes: /["']/.test(raw),
            hasHash: raw.includes("#"),
            hasEnvPrefix: raw.startsWith("DATABASE_URL="),
            endsWithPostgres: raw.trim().endsWith("/postgres"),
            errorCode: error?.code || null,
            errorCauseCode: error?.cause?.code || null,
        };
        return NextResponse.json({
            status: "unhealthy",
            timestamp: new Date().toISOString(),
            error: "DATABASE_CONNECTION_FAILURE",
            details: error.message,
            diag,
        }, { status: 503 });
    }
}
