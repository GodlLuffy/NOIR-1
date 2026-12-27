import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";

const limiter = rateLimit({
    interval: 60 * 1000,
    uniqueTokenPerInterval: 500,
});

export async function POST(req) {
    try {
        const ip = req.headers.get("x-forwarded-for") || "anonymous";
        const { isRateLimited } = limiter.check(null, 5, ip);

        if (isRateLimited) {
            return NextResponse.json(
                { error: "Excessive acquisition attempts. Please wait 60 seconds." },
                { status: 429 }
            );
        }

        const session = await getServerSession(authOptions);
        const body = await req.json();
        const { items, couponCode } = body;

        if (!Array.isArray(items) || items.length === 0) {
            return NextResponse.json({ error: "Cart is empty" }, { status: 400 });
        }

        // Normalize and validate item IDs + positive integer quantities ONLY (never trust client prices/totals)
        const qtyByProductId = new Map();
        for (const item of items) {
            const productId = typeof item?.id === "string" ? item.id.trim() : "";
            const quantity = Number(item?.quantity);
            if (!productId || !Number.isInteger(quantity) || quantity <= 0 || quantity > 99) {
                return NextResponse.json({ error: "Invalid cart item or quantity" }, { status: 400 });
            }
            qtyByProductId.set(productId, (qtyByProductId.get(productId) || 0) + quantity);
        }

        const productIds = [...qtyByProductId.keys()];

        let userId;
        if (session?.user?.id) {
            const existingUser = await prisma.user.findUnique({
                where: { id: session.user.id },
                select: { id: true },
            });
            if (existingUser) userId = existingUser.id;
        }

        if (!userId) {
            const guestUser = await prisma.user.create({
                data: {
                    name: "Guest Client",
                    email: `guest_${Date.now()}_${Math.random().toString(36).slice(2, 8)}@noir.local`,
                    role: "USER",
                },
            });
            userId = guestUser.id;
        }

        // Create order using strictly server-derived prices and atomic stock checks
        const order = await prisma.$transaction(async (tx) => {
            const dbProducts = await tx.product.findMany({
                where: { id: { in: productIds } },
                select: { id: true, name: true, price: true, stock: true },
            });

            if (dbProducts.length !== productIds.length) {
                const found = new Set(dbProducts.map((p) => p.id));
                const missing = productIds.filter((id) => !found.has(id));
                throw new Error(`Product not found in catalog: ${missing.join(", ")}`);
            }

            let subtotal = 0;
            const orderItemsData = [];

            for (const product of dbProducts) {
                const quantity = qtyByProductId.get(product.id);
                const unitPrice = Number(product.price);
                if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
                    throw new Error(`Invalid catalog price for product ${product.name}`);
                }

                // Atomic stock decrement prevents overselling race conditions
                const stockUpdate = await tx.product.updateMany({
                    where: { id: product.id, stock: { gte: quantity } },
                    data: { stock: { decrement: quantity } },
                });
                if (stockUpdate.count !== 1) {
                    throw new Error(`Insufficient stock for ${product.name}`);
                }

                subtotal += unitPrice * quantity;
                orderItemsData.push({
                    productId: product.id,
                    quantity,
                    priceAtBuy: unitPrice,
                });
            }

            // Optional server-side coupon validation (never trust client discountAmount)
            let discount = 0;
            let appliedCouponCode = null;
            if (typeof couponCode === "string" && couponCode.trim()) {
                const normalizedCode = couponCode.toUpperCase().trim();
                const coupon = await tx.coupon.findUnique({ where: { code: normalizedCode } });

                if (!coupon || !coupon.isActive) {
                    throw new Error("Invalid or inactive coupon code");
                }
                if (coupon.expiresAt && coupon.expiresAt < new Date()) {
                    throw new Error("Coupon code has expired");
                }
                if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
                    throw new Error("Coupon usage limit reached");
                }
                if (subtotal < Number(coupon.minOrderValue || 0)) {
                    throw new Error(`Minimum order value of ₹${Number(coupon.minOrderValue).toLocaleString("en-IN")} required`);
                }

                discount = coupon.discountType === "PERCENT"
                    ? (subtotal * Number(coupon.discountValue)) / 100
                    : Number(coupon.discountValue);
                discount = Math.min(Math.max(0, discount), subtotal);
                appliedCouponCode = coupon.code;

                await tx.coupon.update({
                    where: { id: coupon.id },
                    data: { usedCount: { increment: 1 } },
                });
            }

            const serverTotal = Math.max(1, Math.round((subtotal - discount) * 100) / 100);

            const newOrder = await tx.order.create({
                data: {
                    userId,
                    totalAmount: serverTotal,
                    status: "PENDING",
                    isSuspect: serverTotal > 200000,
                },
            });

            await tx.orderlog.create({
                data: {
                    orderId: newOrder.id,
                    status: "PENDING",
                    changedBy: "SYSTEM",
                    message: appliedCouponCode
                        ? `Order placed via digital checkout (Coupon: ${appliedCouponCode})`
                        : "Order placed via digital checkout",
                },
            });

            await tx.orderitem.createMany({
                data: orderItemsData.map((row) => ({
                    orderId: newOrder.id,
                    ...row,
                })),
            });

            await tx.customeractivity.create({
                data: {
                    userId,
                    action: "PURCHASE",
                    metadata: {
                        orderId: newOrder.id,
                        totalAmount: serverTotal,
                        itemCount: orderItemsData.length,
                    },
                },
            });

            return newOrder;
        }, {
            maxWait: 5000,
            timeout: 10000,
        });

        return NextResponse.json(
            { success: true, orderId: order.id, totalAmount: order.totalAmount },
            { status: 200 }
        );
    } catch (error) {
        console.error("Checkout Error:", error.message);
        const isClientError = /not found|stock|coupon|minimum|invalid/i.test(error.message || "");
        return NextResponse.json(
            { error: error.message || "Failed to process checkout" },
            { status: isClientError ? 400 : 500 }
        );
    }
}
