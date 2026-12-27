import prisma from "@/lib/prisma";
import { requireAdminPage } from "@/lib/auth/guards";
import OrderTableClient from "@/components/admin/OrderTableClient";

export const dynamic = "force-dynamic";

export default async function AdminOrders() {
    await requireAdminPage("/admin/orders");
    const orders = await prisma.order.findMany({
        orderBy: { createdAt: 'desc' },
        include: { user: true, _count: { select: { orderItems: true } } }
    });

    return <OrderTableClient initialOrders={JSON.parse(JSON.stringify(orders))} />;
}
