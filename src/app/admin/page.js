import prisma from "@/lib/prisma";
import { requireAdminPage } from "@/lib/auth/guards";
import { Users, CreditCard, Package, TrendingUp } from "lucide-react";

export const dynamic = "force-dynamic";

const PAID_STATUSES = ["PROCESSING", "SHIPPED", "DELIVERED"];

export default async function AdminDashboard() {
    await requireAdminPage("/admin");
    // Analytics gathering
    const [totalUsers, totalOrders, totalProducts, orders, statusGroups, revenue] = await Promise.all([
        prisma.user.count(),
        prisma.order.count(),
        prisma.product.count(),
        prisma.order.findMany({
            take: 5,
            orderBy: { createdAt: "desc" },
            include: { user: true }
        }),
        prisma.order.groupBy({
            by: ["status"],
            _count: { status: true },
        }),
        prisma.order.aggregate({
            _sum: { totalAmount: true },
            where: { status: { in: PAID_STATUSES } },
        }),
    ]);

    const statusCounts = Object.fromEntries(statusGroups.map((g) => [g.status, g._count.status]));
    const paidOrdersCount = PAID_STATUSES.reduce((sum, s) => sum + (statusCounts[s] || 0), 0);

    const formattedRevenue = new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0
    }).format(revenue._sum.totalAmount || 0);

    const kpis = [
        { label: "Paid Revenue", value: formattedRevenue, sub: `${paidOrdersCount} paid orders`, icon: TrendingUp },
        { label: "Total Orders", value: totalOrders.toString(), sub: `${statusCounts.PENDING || 0} pending`, icon: CreditCard },
        { label: "Registered Users", value: totalUsers.toString(), sub: "All accounts", icon: Users },
        { label: "Catalog Items", value: totalProducts.toString(), sub: "In database", icon: Package },
    ];

    return (
        <div className="space-y-8">
            <header className="mb-8">
                <h1 className="text-3xl font-playfair text-white italic">Intelligence</h1>
                <p className="text-white/40 text-sm mt-1">Real-time commerce overview.</p>
            </header>

            {/* KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {kpis.map((kpi, i) => (
                    <div key={i} className="glass-effect p-6 rounded-2xl border border-white/5 bg-noir-surface/40 hover:bg-noir-surface transition-all duration-300">
                        <div className="flex justify-between items-start mb-4">
                            <div className="p-3 bg-white/5 rounded-xl text-[#C6A972]">
                                <kpi.icon size={20} />
                            </div>
                            <span className="text-[10px] font-mono text-white/40 uppercase tracking-widest">
                                {kpi.sub}
                            </span>
                        </div>
                        <h3 className="text-white/40 text-[10px] uppercase tracking-widest font-bold mb-1">{kpi.label}</h3>
                        <p className="text-3xl font-inter font-semibold text-white tracking-tight">{kpi.value}</p>
                    </div>
                ))}
            </div>

            {/* Charts & Tables Section */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Recent Orders */}
                <div className="lg:col-span-2 glass-effect p-8 rounded-2xl border border-white/5 bg-noir-surface/40 overflow-hidden">
                    <h2 className="text-[10px] uppercase tracking-widest text-[#C6A972] font-bold mb-6">Recent Transactions</h2>
                    
                    <div className="overflow-x-auto no-scrollbar">
                        <table className="w-full text-left border-collapse min-w-[500px]">
                            <thead>
                                <tr className="text-[9px] uppercase tracking-widest text-white/30 border-b border-white/5">
                                    <th className="pb-4 font-semibold">Order ID</th>
                                    <th className="pb-4 font-semibold">Client</th>
                                    <th className="pb-4 font-semibold">Date</th>
                                    <th className="pb-4 font-semibold">Status</th>
                                    <th className="pb-4 font-semibold text-right">Amount</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5">
                                {orders.length === 0 ? (
                                    <tr><td colSpan="5" className="py-8 text-center text-white/20 text-xs italic">No recent transactions.</td></tr>
                                ) : orders.map((order) => (
                                    <tr key={order.id} className="text-sm text-white-[#C6A972] hover:text-black hover:border-[#C6A972]/[0.02] transition-colors">
                                        <td className="py-4 font-mono text-xs">{order.id.slice(0, 8)}...</td>
                                        <td className="py-4">{order.user?.name || "Client"}</td>
                                        <td className="py-4 text-white/40 text-xs">
                                            {new Date(order.createdAt).toLocaleDateString('en-US', { day: 'numeric', month: 'short' })}
                                        </td>
                                        <td className="py-4">
                                            <span className={`px-2 py-1 text-[9px] uppercase tracking-widest rounded-md font-bold ${
                                                order.status === "DELIVERED" ? "bg-emerald-500/10 text-emerald-400" :
                                                order.status === "PENDING" ? "bg-amber-500/10 text-amber-400" :
                                                order.status === "CANCELLED" ? "bg-rose-500/10 text-rose-400" :
                                                "bg-blue-500/10 text-blue-400"
                                            }`}>
                                                {order.status}
                                            </span>
                                        </td>
                                        <td className="py-4 text-right font-medium text-[#C6A972]">₹{order.totalAmount.toLocaleString('en-IN')}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Live Order Status Breakdown (replaces hardcoded mock chart) */}
                <div className="glass-effect p-8 rounded-2xl border border-white/5 bg-noir-surface/40">
                    <h2 className="text-[10px] uppercase tracking-widest text-[#C6A972] font-bold mb-6">Order Status Breakdown</h2>

                    <div className="space-y-4 mt-4">
                        {["PENDING", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED", "REFUNDED"].map((status) => {
                            const count = statusCounts[status] || 0;
                            const pct = totalOrders > 0 ? Math.round((count / totalOrders) * 100) : 0;
                            return (
                                <div key={status} className="space-y-1.5">
                                    <div className="flex justify-between text-[10px] uppercase tracking-widest font-bold">
                                        <span className="text-white/50">{status}</span>
                                        <span className="text-white font-mono">{count} ({pct}%)</span>
                                    </div>
                                    <div className="w-full h-1.5 bg-white/5 rounded-full overflow-hidden">
                                        <div
                                            className="h-full bg-[#C6A972] rounded-full transition-all"
                                            style={{ width: `${pct}%` }}
                                        />
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    <p className="mt-8 text-[10px] text-white/30 uppercase tracking-widest">
                        Revenue counts only Processing, Shipped, and Delivered orders.
                    </p>
                </div>
            </div>
        </div>
    );
}
