import { NextResponse } from "next/server";
import Razorpay from "razorpay";
import prisma from "@/lib/prisma";

function getRazorpayClient() {
    if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
        throw new Error("Razorpay credentials are not configured");
    }
    return new Razorpay({
        key_id: process.env.RAZORPAY_KEY_ID,
        key_secret: process.env.RAZORPAY_KEY_SECRET,
    });
}

export async function POST(req) {
    try {
        const body = await req.json();
        const { orderId } = body;

        if (!orderId || typeof orderId !== "string") {
            return NextResponse.json({ error: "orderId is required" }, { status: 400 });
        }

        // Derive payable amount strictly from the database order (never trust client amount)
        const dbOrder = await prisma.order.findUnique({
            where: { id: orderId },
            select: { id: true, totalAmount: true, status: true },
        });

        if (!dbOrder) {
            return NextResponse.json({ error: "Order not found" }, { status: 404 });
        }

        if (dbOrder.status !== "PENDING") {
            return NextResponse.json({ error: "Order is not awaiting payment" }, { status: 409 });
        }

        const rzpAmount = Math.round(Number(dbOrder.totalAmount) * 100); // paise
        if (!Number.isFinite(rzpAmount) || rzpAmount < 100) {
            return NextResponse.json({ error: "Invalid order amount" }, { status: 400 });
        }

        const razorpay = getRazorpayClient();
        const order = await razorpay.orders.create({
            amount: rzpAmount,
            currency: "INR",
            receipt: `noir_${dbOrder.id.slice(0, 32)}`,
            notes: { internalOrderId: dbOrder.id },
        });

        await prisma.orderlog.create({
            data: {
                orderId: dbOrder.id,
                status: "PENDING",
                changedBy: "SYSTEM",
                message: `Razorpay Order Created: ${order.id} (${rzpAmount} paise)`,
            },
        });

        return NextResponse.json(order, { status: 200 });
    } catch (error) {
        console.error("CRITICAL Razorpay Order Error:", error.message);
        const errorDetails = error.error?.description || error.message || "Unknown error";
        return NextResponse.json(
            { error: "Failed to create Razorpay order", details: errorDetails },
            { status: 500 }
        );
    }
}
