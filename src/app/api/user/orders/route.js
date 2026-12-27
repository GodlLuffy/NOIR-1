import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth-options";
import prisma from "@/lib/prisma";

export async function GET() {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user?.id) {
            return NextResponse.json({ error: "Authentication required" }, { status: 401 });
        }

        const orders = await prisma.order.findMany({
            where: { userId: session.user.id },
            orderBy: { createdAt: "desc" },
            include: {
                _count: { select: { orderItems: true } },
            },
        });

        return NextResponse.json({ orders }, { status: 200 });
    } catch (error) {
        console.error("USER_ORDERS_FETCH_ERROR:", error.message);
        return NextResponse.json(
            { error: "Unable to load order history right now." },
            { status: 500 }
        );
    }
}
