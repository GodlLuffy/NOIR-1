import { NextResponse } from "next/server";
import crypto from "crypto";
import Razorpay from "razorpay";
import prisma from "@/lib/prisma";

function verifySignature(razorpayOrderId, razorpayPaymentId, signature, secret) {
    const expected = crypto
        .createHmac("sha256", secret)
        .update(`${razorpayOrderId}|${razorpayPaymentId}`)
        .digest("hex");

    const expectedBuf = Buffer.from(expected, "utf8");
    const actualBuf = Buffer.from(String(signature), "utf8");
    if (expectedBuf.length !== actualBuf.length) return false;
    return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export async function POST(req) {
    try {
        const keyId = process.env.RAZORPAY_KEY_ID;
        const keySecret = process.env.RAZORPAY_KEY_SECRET;
        if (!keyId || !keySecret) {
            return NextResponse.json({ error: "Payment gateway is not configured" }, { status: 500 });
        }

        const body = await req.json();
        const {
            razorpay_order_id,
            razorpay_payment_id,
            razorpay_signature,
            orderId,
        } = body;

        if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !orderId) {
            return NextResponse.json(
                { success: false, message: "Missing payment verification fields" },
                { status: 400 }
            );
        }

        // 1. Timing-safe HMAC signature verification
        if (!verifySignature(razorpay_order_id, razorpay_payment_id, razorpay_signature, keySecret)) {
            return NextResponse.json(
                { success: false, message: "Invalid payment signature" },
                { status: 400 }
            );
        }

        // 2. Fetch internal order
        const order = await prisma.order.findUnique({
            where: { id: orderId },
            select: { id: true, totalAmount: true, status: true },
        });
        if (!order) {
            return NextResponse.json({ success: false, message: "Order not found" }, { status: 404 });
        }

        // Idempotent success if already marked paid
        if (["PROCESSING", "SHIPPED", "DELIVERED"].includes(order.status)) {
            return NextResponse.json({ success: true, message: "Payment already verified" }, { status: 200 });
        }

        if (order.status !== "PENDING") {
            return NextResponse.json(
                { success: false, message: `Order cannot be paid in status ${order.status}` },
                { status: 409 }
            );
        }

        // 3. Fetch authoritative payment record from Razorpay & verify exact amount, currency, and order link
        const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
        const payment = await razorpay.payments.fetch(razorpay_payment_id);
        const expectedPaise = Math.round(Number(order.totalAmount) * 100);

        if (
            payment.order_id !== razorpay_order_id ||
            payment.currency !== "INR" ||
            Number(payment.amount) !== expectedPaise ||
            !["captured", "authorized"].includes(payment.status)
        ) {
            console.error("Razorpay payment mismatch:", {
                orderId: order.id,
                expectedPaise,
                paidPaise: payment.amount,
                currency: payment.currency,
                status: payment.status,
            });
            return NextResponse.json(
                { success: false, message: "Payment amount or status mismatch" },
                { status: 400 }
            );
        }

        // 4. Mark order as paid (PROCESSING) inside a transaction
        await prisma.$transaction([
            prisma.order.update({
                where: { id: order.id },
                data: { status: "PROCESSING" },
            }),
            prisma.orderlog.create({
                data: {
                    orderId: order.id,
                    status: "PROCESSING",
                    changedBy: "SYSTEM",
                    message: `Razorpay Payment Verified: ${razorpay_payment_id} (${payment.amount} paise INR)`,
                },
            }),
        ]);

        return NextResponse.json({ success: true, message: "Payment verified successfully" }, { status: 200 });
    } catch (error) {
        console.error("Razorpay Verification Error:", error.message);
        return NextResponse.json({ error: "Failed to verify payment" }, { status: 500 });
    }
}
