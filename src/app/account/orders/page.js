"use client";

import { useEffect, useMemo, useState } from "react";
import DashboardLayout from "@/components/dashboard/DashboardLayout";
import { Search, Package, ArrowRight, Truck, AlertCircle } from "lucide-react";
import Link from "next/link";
import { motion } from "framer-motion";

export default function OrdersPage() {
    const [orders, setOrders] = useState([]);
    const [query, setQuery] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let active = true;
        fetch("/api/user/orders")
            .then(async (res) => {
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                    throw new Error(data.error || "Unable to load orders.");
                }
                if (active) setOrders(Array.isArray(data.orders) ? data.orders : []);
            })
            .catch((err) => {
                if (active) setError(err.message || "Unable to load orders.");
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => { active = false; };
    }, []);

    const filteredOrders = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return orders;
        return orders.filter(
            (o) =>
                String(o.id || "").toLowerCase().includes(q) ||
                String(o.status || "").toLowerCase().includes(q)
        );
    }, [orders, query]);

    return (
        <DashboardLayout>
            <div className="space-y-16">
                <header className="flex flex-col md:flex-row md:items-end justify-between gap-10 pb-12 border-b border-white/5 relative">
                    <div className="absolute -left-12 top-0 bottom-0 w-[2px] bg-gradient-to-b from-noir-gold/0 via-noir-gold/20 to-noir-gold/0" />

                    <div className="space-y-6">
                        <div className="flex items-center gap-4">
                            <span className="flex h-2 w-2 rounded-full bg-noir-gold" />
                            <h2 className="text-noir-gold uppercase tracking-[0.6em] text-[10px] font-black italic">
                                Order History
                            </h2>
                        </div>
                        <h1 className="text-5xl md:text-7xl font-playfair text-white tracking-tight leading-tight">
                            Your <br />
                            <span className="italic text-white/90">Orders</span>
                        </h1>
                        <p className="text-[10px] text-white/30 uppercase tracking-[0.4em] font-black max-w-md leading-relaxed">
                            Track your past and active Maison NOIR orders directly from your account.
                        </p>
                    </div>

                    <div className="relative group min-w-[300px]">
                        <Search className="absolute left-6 top-1/2 -translate-y-1/2 text-white/20 group-focus-within:text-noir-gold transition-colors duration-500" size={18} />
                        <input
                            type="text"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Search by Order ID or status..."
                            className="w-full bg-white/5 border border-white/5 px-16 py-5 rounded-2xl text-[10px] uppercase tracking-[0.25em] outline-none focus:border-noir-gold/30 transition-all font-inter text-white/70 backdrop-blur-xl"
                        />
                    </div>
                </header>

                {loading ? (
                    <div className="py-24 text-center text-white/40 text-xs uppercase tracking-[0.35em]">
                        Loading orders...
                    </div>
                ) : error ? (
                    <div className="py-20 flex flex-col items-center text-center gap-4 border border-white/5 rounded-3xl bg-white/[0.02] p-8">
                        <AlertCircle size={28} className="text-rose-400" />
                        <p className="text-white/70 text-sm">{error}</p>
                        <Link
                            href="/collections"
                            className="px-6 py-3 rounded-xl bg-white/5 border border-white/10 text-white text-[10px] uppercase tracking-[0.3em] hover:border-noir-gold/40 hover:text-noir-gold transition-colors"
                        >
                            Explore Collection
                        </Link>
                    </div>
                ) : filteredOrders.length === 0 ? (
                    <div className="py-28 flex flex-col items-center text-center gap-6">
                        <div className="w-20 h-20 bg-white/5 rounded-full flex items-center justify-center border border-white/10">
                            <Package size={32} strokeWidth={1} className="text-white/50" />
                        </div>
                        <div className="space-y-2">
                            <p className="font-playfair text-2xl text-white italic tracking-tight">No Orders Yet</p>
                            <p className="text-[10px] uppercase tracking-[0.3em] text-white/35 max-w-xs leading-relaxed">
                                {query ? "No orders match your search filter." : "Completed purchases will appear here automatically."}
                            </p>
                        </div>
                        <Link
                            href="/collections"
                            className="inline-flex items-center gap-3 px-8 py-4 rounded-xl bg-[#C6A972] text-black text-[10px] uppercase tracking-[0.3em] font-black hover:bg-white transition-colors"
                        >
                            Browse Collection
                            <ArrowRight size={14} />
                        </Link>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 gap-8">
                        {filteredOrders.map((order, i) => {
                            const isDelivered = order.status === "DELIVERED";
                            const formattedDate = new Date(order.createdAt).toLocaleDateString("en-IN", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                            });
                            const formattedTotal = `₹${Number(order.totalAmount || 0).toLocaleString("en-IN")}`;
                            const itemCount = order._count?.orderItems ?? 0;

                            return (
                                <motion.div
                                    key={order.id}
                                    initial={{ opacity: 0, y: 16 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{ delay: i * 0.06, duration: 0.45 }}
                                    className="glass-effect bg-noir-surface/40 p-8 md:p-10 rounded-[2rem] border border-white/5 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8 hover:border-noir-gold/20 transition-all"
                                >
                                    <div className="flex items-center gap-6">
                                        <div className={`w-16 h-16 rounded-2xl flex items-center justify-center border border-white/10 ${isDelivered ? "bg-emerald-500/10 text-emerald-400" : "bg-noir-gold/10 text-noir-gold"}`}>
                                            {isDelivered ? <Package size={26} strokeWidth={1.2} /> : <Truck size={26} strokeWidth={1.2} />}
                                        </div>
                                        <div className="space-y-2">
                                            <p className="text-[9px] uppercase tracking-[0.4em] text-white/30 font-black">Order ID</p>
                                            <p className="text-xl font-mono text-white tracking-wider">#{String(order.id).slice(-8).toUpperCase()}</p>
                                            <span className={`inline-block text-[9px] uppercase tracking-widest px-3 py-1 border rounded-full font-bold ${isDelivered ? "border-emerald-500/30 text-emerald-400 bg-emerald-500/10" : "border-noir-gold/30 text-noir-gold bg-noir-gold/10"}`}>
                                                {order.status}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-3 gap-8 lg:gap-14 w-full lg:w-auto">
                                        <div>
                                            <p className="text-[8px] uppercase tracking-[0.35em] text-white/30 mb-1">Date</p>
                                            <p className="text-xs text-white/80">{formattedDate}</p>
                                        </div>
                                        <div>
                                            <p className="text-[8px] uppercase tracking-[0.35em] text-white/30 mb-1">Items</p>
                                            <p className="text-xs text-white/80">{itemCount}</p>
                                        </div>
                                        <div>
                                            <p className="text-[8px] uppercase tracking-[0.35em] text-white/30 mb-1">Total</p>
                                            <p className="text-sm text-noir-gold font-bold">{formattedTotal}</p>
                                        </div>
                                    </div>
                                </motion.div>
                            );
                        })}
                    </div>
                )}
            </div>
        </DashboardLayout>
    );
}
