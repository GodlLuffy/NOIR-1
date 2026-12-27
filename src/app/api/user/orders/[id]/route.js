import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth-options";
import { isAdminRole } from "@/lib/auth/guards";
import prisma from "@/lib/prisma";

export async function GET(req, { params }) {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user?.id) {
            return NextResponse.json({ error: "Authentication required" }, { status: 401 });
        }

        const { id } = await params;

        const order = await prisma.order.findUnique({
            where: { id },
            include: {
                orderItems: {
                    include: {
                        product: true,
                    },
                },
            },
        });

        if (!order) {
            return NextResponse.json({ error: "Order Not Found" }, { status: 404 });
        }

        // Only the order owner or an admin may view order details
        if (order.userId !== session.user.id && !isAdminRole(session.user.role)) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        return NextResponse.json(order);
    } catch (error) {
        console.error("API_ORDER_FETCH_ERROR:", error);
        return NextResponse.json({ error: "Failed to fetch order details" }, { status: 500 });
    }
}
