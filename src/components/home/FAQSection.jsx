"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { ChevronRight, HelpCircle } from "lucide-react";

const FAQS = [
    {
        q: "How does shipping work?",
        a: "Orders are dispatched via insured courier partners within 2–4 business days. Tracking details are sent by email once your order ships.",
    },
    {
        q: "Can I return an order?",
        a: "Unworn items with original tags may be returned within 14 days of delivery. Contact our support team with your order ID to start a return.",
    },
    {
        q: "How do I use the 3D Showroom?",
        a: "Open Showroom, walk with W/A/S/D or use the room map to jump between galleries, and click any mannequin to spin 360° and add the piece to your bag.",
    },
    {
        q: "Which payment methods are supported?",
        a: "Payments are processed securely via Razorpay in INR using UPI, debit/credit cards, and net banking. Prices are always verified on the server.",
    },
];

export default function FAQSection() {
    return (
        <section className="py-24 lg:py-40 bg-noir-black border-t border-white/5 relative px-6 lg:px-24">
            <div className="max-w-7xl mx-auto flex flex-col lg:flex-row gap-20 items-center">
                <div className="flex-1 space-y-12">
                    <header className="space-y-6">
                        <motion.div
                            initial={{ opacity: 0, x: -30 }}
                            whileInView={{ opacity: 1, x: 0 }}
                            className="flex items-center gap-4 text-noir-gold text-[10px] uppercase tracking-[0.5em] font-black italic"
                        >
                            <HelpCircle size={16} />
                            Help &amp; Support
                        </motion.div>
                        <h3 className="text-5xl md:text-7xl font-playfair text-white tracking-widest italic leading-tight">
                            Common <br /> Questions
                        </h3>
                        <p className="text-white/40 text-lg md:text-xl font-inter max-w-lg leading-relaxed italic">
                            Clear details on shipping, returns, payments, and exploring the 3D Showroom.
                        </p>
                    </header>

                    <Link href="/faq" className="group flex items-center gap-4 text-noir-gold text-[10px] uppercase tracking-[0.4em] font-black">
                        View All FAQs
                        <ChevronRight size={14} className="group-hover:translate-x-1 transition-transform" />
                    </Link>
                </div>

                <div className="flex-1 w-full grid grid-cols-1 md:grid-cols-2 gap-8">
                    {FAQS.map((item, i) => (
                        <motion.div
                            key={item.q}
                            initial={{ opacity: 0, y: 20 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            transition={{ delay: i * 0.08 }}
                            className="p-8 bg-noir-surface/20 border border-white/5 rounded-3xl hover:border-noir-gold/20 transition-all group"
                        >
                            <h4 className="text-white font-playfair text-lg italic mb-4 group-hover:text-noir-gold transition-colors">
                                {item.q}
                            </h4>
                            <p className="text-white/55 text-sm font-inter leading-relaxed">
                                {item.a}
                            </p>
                        </motion.div>
                    ))}
                </div>
            </div>
        </section>
    );
}
