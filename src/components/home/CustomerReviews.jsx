"use client";

import { motion } from "framer-motion";
import { Sparkles, ShieldCheck, Box, Headphones } from "lucide-react";

const PILLARS = [
    {
        icon: Box,
        title: "Interactive 3D Showroom",
        desc: "Walk through five curated gallery rooms, orbit garments in 360°, and inspect fabrics up close before adding to your bag.",
    },
    {
        icon: ShieldCheck,
        title: "Verified Checkout",
        desc: "Prices, stock levels, coupons, and Razorpay payment amounts are verified server-side on every order.",
    },
    {
        icon: Sparkles,
        title: "Tailored Design Language",
        desc: "Minimal noir silhouettes, matte and satin textures, and restrained gold detailing built for a focused browsing experience.",
    },
    {
        icon: Headphones,
        title: "Direct Support",
        desc: "Reach out anytime through the contact page for sizing help, order questions, or custom inquiries.",
    },
];

export default function CustomerReviews() {
    return (
        <section className="py-20 lg:py-28 bg-noir-black relative px-6 lg:px-24 overflow-hidden">
            <div className="max-w-7xl mx-auto relative z-10">
                <header className="mb-16 text-center space-y-4">
                    <motion.h4
                        initial={{ opacity: 0, y: 10 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        className="text-noir-gold text-[10px] uppercase tracking-[0.6em] font-black italic"
                    >
                        The Maison Standard
                    </motion.h4>
                    <motion.h3
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        className="text-4xl md:text-6xl font-playfair text-white tracking-wide italic leading-tight"
                    >
                        Built for Modern Digital Retail
                    </motion.h3>
                </header>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                    {PILLARS.map((pillar, idx) => {
                        const Icon = pillar.icon;
                        return (
                            <motion.div
                                key={pillar.title}
                                initial={{ opacity: 0, y: 20 }}
                                whileInView={{ opacity: 1, y: 0 }}
                                transition={{ delay: idx * 0.08 }}
                                className="p-8 rounded-3xl border border-white/5 bg-noir-surface/25 hover:border-noir-gold/25 transition-colors space-y-5"
                            >
                                <div className="w-11 h-11 rounded-2xl bg-noir-gold/10 border border-noir-gold/20 flex items-center justify-center text-noir-gold">
                                    <Icon size={20} strokeWidth={1.5} />
                                </div>
                                <h4 className="text-white font-playfair text-xl italic">{pillar.title}</h4>
                                <p className="text-white/50 text-sm font-inter leading-relaxed">{pillar.desc}</p>
                            </motion.div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}
