import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireAdminApi } from "@/lib/auth/guards";

// GET all coupons (admin only)
export async function GET() {
    const { errorResponse } = await requireAdminApi();
    if (errorResponse) return errorResponse;

    try {
        const coupons = await prisma.coupon.findMany({
            orderBy: { createdAt: "desc" },
        });
        return NextResponse.json(coupons);
    } catch {
        return NextResponse.json({ error: "Server error" }, { status: 500 });
    }
}

// POST create coupon (admin only)
export async function POST(req) {
    const { errorResponse } = await requireAdminApi();
    if (errorResponse) return errorResponse;

    try {
        const body = await req.json();
        const { code, description, discountType, discountValue, minOrderValue, maxUses, expiresAt } = body;

        if (!code || discountValue === undefined || discountValue === null) {
            return NextResponse.json({ error: "code and discountValue are required" }, { status: 400 });
        }

        const numericDiscount = Number(discountValue);
        if (!Number.isFinite(numericDiscount) || numericDiscount <= 0) {
            return NextResponse.json({ error: "discountValue must be a positive number" }, { status: 400 });
        }

        const coupon = await prisma.coupon.create({
            data: {
                code: String(code).toUpperCase().trim(),
                description: description ? String(description) : null,
                discountType: discountType === "FLAT" ? "FLAT" : "PERCENT",
                discountValue: numericDiscount,
                minOrderValue: Math.max(0, Number(minOrderValue || 0)),
                maxUses: maxUses ? Number(maxUses) : null,
                expiresAt: expiresAt ? new Date(expiresAt) : null,
            },
        });
        return NextResponse.json(coupon, { status: 201 });
    } catch (e) {
        if (e.code === "P2002") {
            return NextResponse.json({ error: "Coupon code already exists" }, { status: 409 });
        }
        return NextResponse.json({ error: "Server error" }, { status: 500 });
    }
}
