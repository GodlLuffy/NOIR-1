import prisma from "@/lib/prisma";
import { NextResponse } from "next/server";
import { parseImages } from "@/lib/utils";
import { MOCK_PRODUCTS } from "@/modules/products/product.service";

const FALLBACK_IMAGE = "https://images.unsplash.com/photo-1594932224011-041d83b1d9bc?q=80&w=2080&auto=format&fit=crop";

export async function GET(req) {
    const { searchParams } = new URL(req.url);
    const limit = Math.min(Math.max(parseInt(searchParams.get("limit"), 10) || 10, 1), 100);
    const category = searchParams.get("category");

    try {
        const where = category ? { category } : {};

        const products = await prisma.product.findMany({
            where,
            take: limit,
            orderBy: { createdAt: "desc" }
        });

        const normalized = products.map((p) => {
            const images = parseImages(p.imageUrls);
            const numericPrice = Number(p.price) || 0;
            return {
                ...p,
                price: `₹${numericPrice.toLocaleString("en-IN")}`,
                priceAmount: numericPrice,
                image: images[0] || FALLBACK_IMAGE,
                imageUrls: images
            };
        });

        return NextResponse.json(normalized);
    } catch {
        // Failsafe curation when database is offline (matches product.service.js)
        const pool = category
            ? (MOCK_PRODUCTS[category.toUpperCase()] || [])
            : [...MOCK_PRODUCTS.MENS, ...MOCK_PRODUCTS.WOMENS];

        const fallback = pool.slice(0, limit).map((p) => ({
            ...p,
            price: typeof p.price === "string" ? p.price : `₹${(Number(p.priceAmount || p.price) || 0).toLocaleString("en-IN")}`,
            priceAmount: Number(p.priceAmount ?? p.price) || 0,
            image: p.images?.[0] || FALLBACK_IMAGE,
            imageUrls: p.images || [FALLBACK_IMAGE],
        }));

        return NextResponse.json(fallback);
    }
}
