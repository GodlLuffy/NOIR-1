import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requireAdminApi } from "@/lib/auth/guards";

// PATCH update coupon (admin only, allowlisted fields)
export async function PATCH(req, { params }) {
    const { errorResponse } = await requireAdminApi();
    if (errorResponse) return errorResponse;

    try {
        const { id } = await params;
        const body = await req.json();

        const data = {};
        if (body.code !== undefined) data.code = String(body.code).toUpperCase().trim();
        if (body.description !== undefined) data.description = body.description ? String(body.description) : null;
        if (body.discountType !== undefined) data.discountType = body.discountType === "FLAT" ? "FLAT" : "PERCENT";
        if (body.discountValue !== undefined) {
            const val = Number(body.discountValue);
            if (!Number.isFinite(val) || val <= 0) {
                return NextResponse.json({ error: "discountValue must be a positive number" }, { status: 400 });
            }
            data.discountValue = val;
        }
        if (body.minOrderValue !== undefined) data.minOrderValue = Math.max(0, Number(body.minOrderValue) || 0);
        if (body.maxUses !== undefined) data.maxUses = body.maxUses ? Number(body.maxUses) : null;
        if (body.isActive !== undefined) data.isActive = Boolean(body.isActive);
        if (body.expiresAt !== undefined) data.expiresAt = body.expiresAt ? new Date(body.expiresAt) : null;

        const coupon = await prisma.coupon.update({
            where: { id },
            data,
        });
        return NextResponse.json(coupon);
    } catch {
        return NextResponse.json({ error: "Server error" }, { status: 500 });
    }
}

// DELETE coupon (admin only)
export async function DELETE(req, { params }) {
    const { errorResponse } = await requireAdminApi();
    if (errorResponse) return errorResponse;

    try {
        const { id } = await params;
        await prisma.coupon.delete({ where: { id } });
        return NextResponse.json({ success: true });
    } catch {
        return NextResponse.json({ error: "Server error" }, { status: 500 });
    }
}
