"use client";

import { useEffect, useState, Suspense, useRef, useCallback } from "react";
import { Canvas } from "@react-three/fiber";
import {
    Environment,
    Lightformer,
    PointerLockControls,
    Sparkles,
    useProgress,
} from "@react-three/drei";
import * as THREE from "three";
import { motion } from "framer-motion";
import Player from "./Player";
import Architecture from "./Architecture";
import ProductDisplay from "./ProductDisplay";
import ShowroomMinimap from "./ShowroomMinimap";
import Link from "next/link";
import { RotateCcw, MousePointerClick, X, ShoppingBag, ArrowUpRight, ArrowLeft } from "lucide-react";
import { useCartStore } from "@/store/cartStore";

/* ─── Fallback Exhibition Products ──────────────────────────── */
const FALLBACK_PRODUCTS = [
    { id: "m1", name: "Onyx Silk Trench",       price: "₹85,000",   priceAmount: 85000,  category: "Runway",   image: "https://images.unsplash.com/photo-1490481651871-ab68de25d43d?q=80&w=1000&auto=format&fit=crop" },
    { id: "w1", name: "Velvet Midnight Gown",   price: "₹1,20,000", priceAmount: 120000, category: "Gallery",  image: "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?q=80&w=1000&auto=format&fit=crop" },
    { id: "w3", name: "Noir Sculpted Blazer",   price: "₹92,000",   priceAmount: 92000,  category: "Jackets",  image: "https://images.unsplash.com/photo-1548624313-0396c75e4b1a?q=80&w=1000&auto=format&fit=crop" },
    { id: "m3", name: "Elite Calfskin Jacket",  price: "₹65,000",   priceAmount: 65000,  category: "Archive",  image: "https://images.unsplash.com/photo-1507679799987-c73779587ccf?q=80&w=1000&auto=format&fit=crop" },
    { id: "m2", name: "Noir Cashmere Coat",     price: "₹1,45,000", priceAmount: 145000, category: "Atelier",  image: "https://images.unsplash.com/photo-1558769132-cb1aea458c5e?q=80&w=1000&auto=format&fit=crop" },
    { id: "vip-1", name: "Sovereign Opera Cape", price: "₹3,50,000", priceAmount: 350000, category: "VIP Salon", image: "https://images.unsplash.com/photo-1441986300917-64674bd600d8?q=80&w=1000&auto=format&fit=crop" },
];

/* Exact clear display spots from museum.glb (Blender Z-up -> Three.js Y-up: (x, 0, -y)) */
const PRODUCT_POSITIONS = [
    { position: [0, 0, -8],    rotation: [0, 0, 0] },              // Runway apron (0, 8)
    { position: [-12, 0, -15], rotation: [0, Math.PI / 6, 0] },    // Gallery center (-12, 15)
    { position: [12, 0, -15],  rotation: [0, -Math.PI / 6, 0] },   // Jackets center (12, 15)
    { position: [-18, 0, -25], rotation: [0, Math.PI / 4, 0] },    // Gallery NW (-18, 25)
    { position: [18, 0, -25],  rotation: [0, -Math.PI / 4, 0] },   // Jackets NE (18, 25)
    { position: [0, 0, -35],   rotation: [0, 0, 0] },              // VIP Salon center (0, 35)
];

const ROOM_LABELS = {
    entrance: "Entrance Hall",
    runway: "Runway Hall",
    gallery: "Gallery Wing",
    jackets: "Jackets Wing",
    vip: "VIP Salon",
};

/* Map exported Blender garments onto matching museum display pieces */
const GARMENT_GLB_BY_KEY = {
    m1: "/models/garments/onyx_silk_trench.glb",
    "onyx silk trench": "/models/garments/onyx_silk_trench.glb",
    w1: "/models/garments/velvet_midnight_gown.glb",
    "velvet midnight gown": "/models/garments/velvet_midnight_gown.glb",
    w3: "/models/garments/noir_sculpted_blazer.glb",
    "noir sculpted blazer": "/models/garments/noir_sculpted_blazer.glb",
    "vip-1": "/models/garments/sovereign_cape_gown.glb",
    "sovereign opera cape": "/models/garments/sovereign_cape_gown.glb",
};

const VIP_CENTERPIECE = {
    id: "vip-1",
    name: "Sovereign Opera Cape",
    price: "₹3,50,000",
    priceAmount: 350000,
    category: "VIP Salon",
    image: "https://images.unsplash.com/photo-1441986300917-64674bd600d8?q=80&w=1000&auto=format&fit=crop",
};

/* Prioritize curated hero pieces into their matching museum rooms:
 * Slot 0 (Runway) -> m1 Onyx Silk Trench
 * Slot 1 (Gallery) -> w1 Velvet Midnight Gown
 * Slot 2 (Jackets) -> w3 Noir Sculpted Blazer
 * Slot 5 (VIP Salon) -> vip-1 Sovereign Opera Cape */
const PREFERRED_SLOT_ORDER = ["m1", "w1", "w3"];

function curateShowroomOrder(list) {
    const remaining = list.filter((p) => String(p.id || "").toLowerCase() !== "vip-1");
    const ordered = [];
    for (const key of PREFERRED_SLOT_ORDER) {
        const idx = remaining.findIndex((p) => String(p.id || "").toLowerCase() === key);
        if (idx !== -1) ordered.push(remaining.splice(idx, 1)[0]);
    }
    const merged = [...ordered, ...remaining].slice(0, 5);
    while (merged.length < 5) {
        merged.push(FALLBACK_PRODUCTS[merged.length]);
    }
    merged.push(VIP_CENTERPIECE);
    return merged;
}

function resolveGarmentUrl(product) {
    if (!product) return null;
    if (product.garmentUrl) return product.garmentUrl;
    const idKey = String(product.id || "").toLowerCase();
    const nameKey = String(product.name || "").toLowerCase();
    return GARMENT_GLB_BY_KEY[idKey] || GARMENT_GLB_BY_KEY[nameKey] || null;
}

/* ─── Fast Procedural Reflections (Zero CDN fetches) ─────────── */
function MuseumEnvironment() {
    return (
        <Environment resolution={128} frames={1} environmentIntensity={0.9}>
            {/* Ceiling champagne cove reflections */}
            <Lightformer form="rect" intensity={2.2} color="#FFE9C7" position={[0, 10, 5]}   rotation={[Math.PI / 2, 0, 0]} scale={[12, 12, 1]} />
            <Lightformer form="rect" intensity={2.6} color="#FFF0D8" position={[0, 10, -15]} rotation={[Math.PI / 2, 0, 0]} scale={[10, 16, 1]} />
            <Lightformer form="rect" intensity={2.2} color="#FFECD2" position={[-15, 10, -15]} rotation={[Math.PI / 2, 0, 0]} scale={[12, 16, 1]} />
            <Lightformer form="rect" intensity={2.2} color="#FFECD2" position={[15, 10, -15]}  rotation={[Math.PI / 2, 0, 0]} scale={[12, 16, 1]} />
            <Lightformer form="ring" intensity={2.8} color="#FFE4B5" position={[0, 9, -35]}  rotation={[Math.PI / 2, 0, 0]} scale={[8, 8, 1]} />
            {/* Warm vertical accent strips so brushed gold trim gleams cleanly */}
            <Lightformer form="rect" intensity={1.1} color="#C6A972" position={[-20, 4, -15]} rotation={[0, Math.PI / 2, 0]} scale={[20, 6, 1]} />
            <Lightformer form="rect" intensity={1.1} color="#C6A972" position={[20, 4, -15]}  rotation={[0, -Math.PI / 2, 0]} scale={[20, 6, 1]} />
            <Lightformer form="rect" intensity={1.4} color="#FFE4B5" position={[0, 4, -40]}   rotation={[0, 0, 0]} scale={[12, 6, 1]} />
            <Lightformer form="rect" intensity={0.45} color="#26242A" position={[0, -2, -15]} rotation={[-Math.PI / 2, 0, 0]} scale={[50, 60, 1]} />
        </Environment>
    );
}

/* ─── Minimal Ambient Dust (Low-cost, zero React re-renders) ─── */
function MuseumDust() {
    return (
        <Sparkles
            count={65}
            scale={[42, 7.5, 48]}
            position={[0, 4.2, -14]}
            size={1.4}
            speed={0.18}
            opacity={0.16}
            color="#C6A972"
        />
    );
}

/* ─── Full-Screen Cinematic Loading Overlay ──────────────────── */
function LoadingScreen() {
    const { active, progress, loaded, total } = useProgress();
    const [dismissed, setDismissed] = useState(false);

    useEffect(() => {
        if (!active && progress >= 100) {
            const t = setTimeout(() => setDismissed(true), 420);
            return () => clearTimeout(t);
        }
        // Grace fallback when all compressed models are already warm in memory cache
        if (!active && total === 0) {
            const t = setTimeout(() => setDismissed(true), 650);
            return () => clearTimeout(t);
        }
        return undefined;
    }, [active, progress, total]);

    if (dismissed) return null;
    const pct = Math.min(100, Math.round(active ? progress : (total > 0 ? progress : 100)));

    return (
        <div
            className={`absolute inset-0 z-50 bg-[#060607] flex flex-col items-center justify-center p-8 transition-opacity duration-500 ${
                !active && pct >= 100 ? "opacity-0 pointer-events-none" : "opacity-100"
            }`}
        >
            <div className="absolute inset-0 opacity-20 bg-[radial-gradient(circle_at_center,rgba(198,169,114,0.2)_0%,transparent_60%)]" />
            <div className="relative z-10 flex flex-col items-center gap-6 select-none max-w-xs w-full text-center">
                <div className="relative w-20 h-20">
                    <div className="w-20 h-20 border border-white/10 rounded-full" />
                    <motion.div
                        animate={{ rotate: 360 }}
                        transition={{ duration: 1.6, repeat: Infinity, ease: "linear" }}
                        className="absolute inset-0 border-t-2 border-[#C6A972] rounded-full"
                    />
                    <div className="absolute inset-0 flex items-center justify-center">
                        <span className="text-white text-xs font-mono">{pct}%</span>
                    </div>
                </div>
                <div className="space-y-2 w-full">
                    <h3 className="text-[#C6A972] font-playfair text-2xl italic tracking-wide">
                        Entering Maison NOIR
                    </h3>
                    <div className="w-full h-[2px] bg-white/10 rounded-full overflow-hidden">
                        <div
                            className="h-full bg-[#C6A972] transition-all duration-200"
                            style={{ width: `${pct}%` }}
                        />
                    </div>
                    <p className="text-white/35 text-[8px] uppercase tracking-[0.4em] font-mono">
                        {total > 0 ? `Loading ${loaded} / ${total} Compressed Assets` : "Preparing 3D Museum"}
                    </p>
                </div>
            </div>
        </div>
    );
}

/* ─── Main BoutiqueScene ─────────────────────────────────────── */
export default function BoutiqueScene() {
    const [start, setStart] = useState(false);
    const [products, setProducts] = useState(FALLBACK_PRODUCTS);
    const [currentRoom, setCurrentRoom] = useState("entrance");
    const [teleportRequest, setTeleportRequest] = useState(null);
    const [inspectTarget, setInspectTarget] = useState(null);
    const [isLocked, setIsLocked] = useState(false);
    const teleportIdRef = useRef(0);
    const controlsRef = useRef(null);
    const addItem = useCartStore((s) => s.addItem);

    /* Fetch real products cleanly (API now falls back gracefully if DB offline) */
    useEffect(() => {
        fetch("/api/products?limit=12")
            .then((r) => (r.ok ? r.json() : null))
            .then((data) => {
                if (Array.isArray(data) && data.length > 0) {
                    const normalized = data.map((p) => {
                        const rawAmount = Number(p.priceAmount ?? p.price);
                        const formattedPrice =
                            typeof p.price === "string" && p.price.includes("₹")
                                ? p.price
                                : `₹${(Number.isFinite(rawAmount) ? rawAmount : 0).toLocaleString("en-IN")}`;
                        return {
                            id: p.id,
                            name: p.name,
                            price: formattedPrice,
                            priceAmount: Number.isFinite(rawAmount) ? rawAmount : 0,
                            category: p.category || "Archive",
                            image: p.image || p.images?.[0] || "",
                        };
                    });
                    setProducts(curateShowroomOrder(normalized));
                }
            })
            .catch(() => {});
    }, []);

    const handleTeleport = useCallback((coords, roomId, yaw = 0) => {
        setInspectTarget(null);
        teleportIdRef.current += 1;
        setTeleportRequest({ id: teleportIdRef.current, position: coords, yaw, pitch: 0.0 });
        setCurrentRoom(roomId);
    }, []);

    const handleExitInspect = useCallback(() => {
        setInspectTarget(null);
    }, []);

    const handleInspectAcquire = useCallback(() => {
        if (!inspectTarget?.product) return;
        const p = inspectTarget.product;
        addItem({
            id: p.id,
            name: p.name,
            price: p.price,
            priceAmount: Number(p.priceAmount) || 0,
            category: p.category,
            image: p.image || "",
            size: "M",
        });
    }, [inspectTarget, addItem]);

    const handleResetView = useCallback(() => {
        handleTeleport([0, 1.65, 9.2], "entrance", 0);
    }, [handleTeleport]);

    const handleBack = useCallback(() => {
        if (typeof window === "undefined") return;
        const ref = document.referrer;
        if (ref && ref.startsWith(window.location.origin) && !ref.includes("/showroom")) {
            window.location.assign(ref);
            return;
        }
        window.location.assign("/");
    }, []);

    if (!start) {
        return (
            <div className="absolute inset-0 bg-[#070708] z-[100] flex flex-col items-center justify-center p-8 md:p-12 overflow-hidden">
                <button
                    onClick={handleBack}
                    className="absolute top-6 right-6 z-20 h-10 px-4 rounded-full border border-white/15 bg-black/60 backdrop-blur-xl flex items-center gap-2 text-white/80 hover:text-black hover:bg-[#C6A972] hover:border-[#C6A972] transition-all text-[9px] uppercase tracking-[0.25em] font-black"
                    aria-label="Back to website"
                >
                    <ArrowLeft size={14} />
                    Back
                </button>

                <div className="absolute inset-0 opacity-25 bg-[radial-gradient(circle_at_center,rgba(198,169,114,0.18)_0%,transparent_65%)]" />

                <div className="text-center space-y-10 relative z-10 max-w-2xl">
                    <header className="space-y-5">
                        <div className="flex items-center justify-center gap-3 text-[#C6A972] text-[10px] uppercase tracking-[0.55em] font-black italic">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#C6A972] animate-pulse" />
                            Virtual Fashion Museum
                        </div>
                        <h2 className="text-5xl md:text-8xl font-playfair tracking-tight text-white italic leading-[1.02]">
                            The Boutique <br />
                            <span className="text-[#C6A972]">Museum.</span>
                        </h2>
                    </header>

                    <div className="grid grid-cols-2 gap-6 text-white/45 font-mono text-[9px] uppercase tracking-widest border-y border-white/10 py-6">
                        <div>[W][A][S][D] / Arrows Walk</div>
                        <div>[DRAG] or [Q][E] Look Around</div>
                        <div>[CLICK] Inspect Mannequin 360°</div>
                        <div>[MAP] Instant Zone Teleport</div>
                    </div>

                    <div className="flex flex-col items-center gap-4">
                        <p className="text-white/30 text-[9px] uppercase tracking-[0.35em]">
                            5 Curated Spaces · Black Marble &amp; #C6A972 Gold · 60 FPS
                        </p>
                        <button
                            onClick={() => setStart(true)}
                            className="group relative px-16 py-5 bg-white text-black font-black uppercase text-[10px] tracking-[0.45em] rounded-2xl hover:bg-[#C6A972] transition-all duration-300 shadow-[0_0_50px_rgba(198,169,114,0.18)]"
                        >
                            Enter Experience
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="absolute inset-0 bg-[#050506] selection:bg-[#C6A972] selection:text-black">
            <Canvas
                dpr={[1, 1.5]}
                camera={{ position: [0, 1.65, 9.2], fov: 58, near: 0.1, far: 120 }}
                gl={{
                    antialias: true,
                    powerPreference: "high-performance",
                    toneMapping: THREE.ACESFilmicToneMapping,
                    toneMappingExposure: 1.18,
                }}
            >
                <color attach="background" args={["#060607"]} />
                <fog attach="fog" args={["#060607", 22, 68]} />

                <Suspense fallback={null}>
                    <MuseumEnvironment />
                    <Architecture />
                    <MuseumDust />

                    {/* Optional FPS pointer-lock triggered only via dedicated button (never steals card clicks!) */}
                    <PointerLockControls
                        ref={controlsRef}
                        selector="#showroom-fps-lock"
                        onLock={() => setIsLocked(true)}
                        onUnlock={() => setIsLocked(false)}
                    />
                    <Player
                        teleportRequest={teleportRequest}
                        inspectTarget={inspectTarget}
                        onExitInspect={handleExitInspect}
                        onRoomChange={setCurrentRoom}
                    />

                    {products.map((product, i) => {
                        const slot = PRODUCT_POSITIONS[i] || PRODUCT_POSITIONS[0];
                        return (
                            <ProductDisplay
                                key={product.id}
                                index={i}
                                position={slot.position}
                                rotation={slot.rotation}
                                product={product}
                                garmentUrl={resolveGarmentUrl(product)}
                                isInspected={inspectTarget?.id === product.id}
                                anyInspected={Boolean(inspectTarget)}
                                onInspect={setInspectTarget}
                            />
                        );
                    })}
                </Suspense>
            </Canvas>

            {/* Full-screen HTML loading overlay (smooth fade-out once compressed GLBs finish streaming) */}
            <LoadingScreen />

            {/* ── Top-left HUD (pure full-screen showroom — responsive on mobile & desktop) ── */}
            <div className="absolute top-4 left-4 sm:top-6 sm:left-16 flex flex-col gap-1 z-10 pointer-events-none max-w-[55vw]">
                <span className="text-[8px] sm:text-[9px] uppercase tracking-[0.35em] sm:tracking-[0.5em] text-[#C6A972] font-black italic truncate">
                    Maison NOIR · Virtual Museum
                </span>
                <span className="hidden sm:block text-[8px] uppercase tracking-[0.3em] text-white/40 font-mono">
                    {inspectTarget
                        ? "Inspect Mode · Drag to Orbit · Scroll to Zoom"
                        : isLocked
                            ? "FPS Look Active · ESC to Unlock"
                            : "Drag to Look · WASD to Walk · Click Mannequin"}
                </span>
                <span className="sm:hidden text-[7px] uppercase tracking-[0.22em] text-white/45 font-mono">
                    {inspectTarget ? "Swipe Orbit · Pinch Zoom" : "Swipe Look · Tap Piece"}
                </span>
            </div>

            {/* ── Active Inspect Mode Pill ── */}
            {inspectTarget && (
                <div className="absolute top-16 sm:top-6 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2.5 sm:gap-3 px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-full bg-black/80 backdrop-blur-xl border border-[#C6A972]/40 shadow-[0_10px_30px_rgba(0,0,0,0.65)] max-w-[92vw]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#C6A972] animate-pulse shrink-0" />
                    <span className="text-[8px] sm:text-[9px] uppercase tracking-[0.25em] sm:tracking-[0.3em] text-white/80 font-mono truncate">
                        Inspecting <strong className="text-[#C6A972] font-playfair italic normal-case tracking-normal text-xs ml-1">{inspectTarget.product.name}</strong>
                    </span>
                    <button
                        onClick={handleExitInspect}
                        className="ml-1 flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 hover:bg-[#C6A972] hover:text-black text-white/80 text-[8px] uppercase tracking-[0.25em] font-black transition-colors shrink-0"
                    >
                        <X size={11} />
                        Exit
                    </button>
                </div>
            )}

            {/* ── Top-right Controls + Back Button ── */}
            <div className="absolute top-4 right-4 sm:top-6 sm:right-6 z-20 flex items-center gap-1.5 sm:gap-2.5">
                <button
                    id="showroom-fps-lock"
                    className="hidden sm:flex h-10 px-4 rounded-full border border-white/10 bg-black/60 backdrop-blur-xl items-center gap-2 text-white/60 hover:text-[#C6A972] hover:border-[#C6A972]/40 transition-all text-[8px] uppercase tracking-[0.25em] font-bold"
                    title="Enable full-screen mouse look (ESC to exit)"
                >
                    <MousePointerClick size={13} />
                    FPS Look
                </button>
                <button
                    onClick={handleResetView}
                    className="w-9 h-9 sm:w-10 sm:h-10 rounded-full border border-white/10 bg-black/60 backdrop-blur-xl flex items-center justify-center text-white/60 hover:text-[#C6A972] hover:border-[#C6A972]/40 transition-all"
                    title="Reset to Entrance"
                    aria-label="Reset view"
                >
                    <RotateCcw size={14} />
                </button>
                <div className="hidden md:block bg-black/60 backdrop-blur-xl border border-[#C6A972]/20 px-4 py-2 rounded-full">
                    <p className="text-white/30 text-[7px] uppercase tracking-widest font-black">Zone</p>
                    <p className="text-white text-[10px] tracking-widest font-playfair italic">
                        {ROOM_LABELS[currentRoom] ?? "Entrance Hall"}
                    </p>
                </div>
                <button
                    onClick={handleBack}
                    className="h-9 sm:h-10 px-3 sm:px-4 rounded-full border border-[#C6A972]/40 bg-black/75 backdrop-blur-xl flex items-center gap-1.5 text-white hover:bg-[#C6A972] hover:text-black transition-all text-[9px] uppercase tracking-[0.2em] sm:tracking-[0.25em] font-black"
                    title="Back to Maison NOIR"
                    aria-label="Back to website"
                >
                    <ArrowLeft size={14} />
                    Back
                </button>
            </div>

            {/* ── Inspect Card (bottom sheet on mobile, right-side docked panel on desktop) ── */}
            {inspectTarget && (
                <div className="fixed md:absolute bottom-4 left-4 right-4 md:bottom-auto md:left-auto md:right-6 md:top-1/2 md:-translate-y-1/2 z-30 md:w-64 bg-black/84 backdrop-blur-2xl border border-[#C6A972]/35 rounded-2xl p-4 md:p-5 text-white shadow-[0_16px_50px_rgba(0,0,0,0.85)] select-none">
                    <div className="flex justify-between items-start gap-3 mb-2 md:mb-3">
                        <div className="min-w-0">
                            <span className="text-[#C6A972] text-[8px] uppercase tracking-[0.4em] font-black block mb-0.5 md:mb-1">
                                {inspectTarget.product.category || "Archive"}
                            </span>
                            <h3 className="font-playfair text-lg md:text-xl italic tracking-tight leading-snug truncate">
                                {inspectTarget.product.name}
                            </h3>
                        </div>
                        <button
                            onClick={handleExitInspect}
                            className="w-7 h-7 rounded-full border border-white/10 flex items-center justify-center text-white/45 hover:text-white hover:border-white/30 transition-colors shrink-0"
                            aria-label="Exit inspect mode"
                        >
                            <X size={13} />
                        </button>
                    </div>

                    <div className="flex items-center justify-between py-2 md:py-3 mb-3 md:mb-4 border-y border-white/10">
                        <span className="text-[#C6A972] font-inter text-sm font-black tracking-wide">
                            {inspectTarget.product.price}
                        </span>
                        <span className="text-white/35 font-mono text-[8px] uppercase tracking-widest">
                            Archive {String((inspectTarget.index ?? 0) + 1).padStart(2, "0")}
                        </span>
                    </div>

                    <div className="flex gap-2 mb-2 md:mb-3">
                        <button
                            onClick={handleInspectAcquire}
                            className="flex-1 h-10 bg-white text-black text-[9px] uppercase tracking-[0.25em] font-black rounded-xl hover:bg-[#C6A972] transition-colors flex items-center justify-center gap-2"
                        >
                            <ShoppingBag size={13} />
                            Acquire
                        </button>
                        <Link
                            href={`/product/${inspectTarget.product.id}`}
                            className="w-10 h-10 border border-white/15 hover:border-[#C6A972]/60 flex items-center justify-center rounded-xl text-white/70 hover:text-[#C6A972] transition-colors"
                            title="View Details"
                        >
                            <ArrowUpRight size={14} />
                        </Link>
                    </div>

                    <p className="text-white/35 text-[8px] font-mono uppercase tracking-widest text-center">
                        <span className="hidden sm:inline">Drag to orbit · Scroll to zoom</span>
                        <span className="sm:hidden">Swipe to orbit · Pinch to zoom</span>
                    </p>
                </div>
            )}

            {/* ── Minimap (collapsible pill on mobile, expanded map on desktop) ── */}
            <ShowroomMinimap
                currentRoom={currentRoom}
                onTeleport={handleTeleport}
                hideMobile={Boolean(inspectTarget)}
            />

            {/* ── Bottom-right Navigation Hint (desktop only) ── */}
            <div className="hidden sm:block absolute bottom-6 right-6 z-10 pointer-events-none text-right">
                <p className="text-[#C6A972] text-[8px] uppercase tracking-[0.35em] font-black italic mb-0.5">
                    Controls
                </p>
                <p className="text-white/40 text-[8px] uppercase tracking-widest font-mono">
                    {inspectTarget
                        ? "Drag Orbit · Scroll Zoom · ESC / WASD Exit"
                        : "WASD Walk · Shift Sprint · Click Mannequin"}
                </p>
            </div>
        </div>
    );
}
