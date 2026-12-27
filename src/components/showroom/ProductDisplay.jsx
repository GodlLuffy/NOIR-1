"use client";

import { Html, useGLTF } from "@react-three/drei";
import { Component, useState, useRef, useMemo, useEffect, Suspense } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import Link from "next/link";
import { ShoppingBag, ArrowUpRight } from "lucide-react";
import { useCartStore } from "@/store/cartStore";

const DRACO_PATH = "/draco/";
const MANNEQUIN_GLB = "/models/mannequin.glb";
const PEDESTAL_GLB = "/models/pedestal.glb";
const HERO_GARMENT_GLB = "/models/garments/onyx_silk_trench.glb";
const GOWN_GARMENT_GLB = "/models/garments/velvet_midnight_gown.glb";
const BLAZER_GARMENT_GLB = "/models/garments/noir_sculpted_blazer.glb";
const VIP_CAPE_GLB = "/models/garments/sovereign_cape_gown.glb";
const PEDESTAL_HEIGHT = 0.2;

/**
 * Per-garment ErrorBoundary so a missing or corrupt garment GLB automatically
 * falls back to the bare gloss-black mannequin without crashing the museum.
 */
class GarmentErrorBoundary extends Component {
    constructor(props) {
        super(props);
        this.state = { hasError: false };
    }
    static getDerivedStateFromError() {
        return { hasError: true };
    }
    componentDidUpdate(prevProps) {
        if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
            this.setState({ hasError: false });
        }
    }
    render() {
        if (this.state.hasError) return null;
        return this.props.children;
    }
}

/**
 * Extracts drawable primitives (geometry + cloned/tuned PBR material) from a GLB scene
 * so all 6 museum displays share clean materials without redundant allocations.
 */
function extractPrimitives(gltfScene, tuneFn) {
    const prims = [];
    gltfScene.updateMatrixWorld(true);
    gltfScene.traverse((child) => {
        if (!child.isMesh || !child.geometry) return;
        const srcMat = Array.isArray(child.material) ? child.material[0] : child.material;
        const mat = srcMat ? tuneFn(srcMat.clone()) : new THREE.MeshStandardMaterial({ color: "#111" });
        prims.push({
            key: child.uuid,
            geometry: child.geometry,
            material: mat,
        });
    });
    return prims;
}

function tuneMannequinMat(mat) {
    const name = mat.name || "";
    if (name.includes("Gold")) {
        mat.color = new THREE.Color("#C6A972");
        mat.metalness = 0.96;
        mat.roughness = 0.2;
        mat.envMapIntensity = 2.0;
    } else {
        mat.color = new THREE.Color("#0C0C10");
        mat.metalness = 0.14;
        mat.roughness = 0.15;
        mat.envMapIntensity = 1.55;
        if ("clearcoat" in mat) {
            mat.clearcoat = 0.7;
            mat.clearcoatRoughness = 0.06;
        }
    }
    return mat;
}

function tunePedestalMat(mat) {
    const name = mat.name || "";
    if (name.includes("Gold")) {
        mat.color = new THREE.Color("#C6A972");
        mat.metalness = 0.96;
        mat.roughness = 0.22;
        mat.envMapIntensity = 1.9;
    } else {
        mat.color = new THREE.Color("#0E0D11");
        mat.metalness = 0.14;
        mat.roughness = 0.18;
        mat.envMapIntensity = 1.15;
    }
    return mat;
}

function tuneGarmentMat(mat) {
    const name = mat.name || "";
    if (name.includes("Gold")) {
        mat.color = new THREE.Color("#C6A972");
        mat.metalness = 0.96;
        mat.roughness = 0.22;
        mat.envMapIntensity = 2.0;
    } else if (name.includes("Button")) {
        mat.color = new THREE.Color("#0D0D12");
        mat.metalness = 0.16;
        mat.roughness = 0.2;
        mat.envMapIntensity = 1.4;
    } else if (name.includes("Ivory")) {
        // Warm luminous champagne-alabaster duchesse silk opera cape
        mat.color = new THREE.Color("#FFFFFF");
        mat.metalness = 0.0;
        mat.roughness = 1.0; // driven directly by tex_sovereign_ivory_rough (0.33..0.49)
        mat.envMapIntensity = 1.05;
        mat.side = THREE.DoubleSide;
        if (mat.normalScale) {
            mat.normalScale.set(0.24, 0.24);
        }
        for (const key of ["map", "roughnessMap", "normalMap"]) {
            if (mat[key]) {
                mat[key].anisotropy = 4;
            }
        }
    } else if (name.includes("Obsidian")) {
        // Rich liquid-noir silk column dress contrasting dramatically inside ivory cape
        mat.color = new THREE.Color("#0E0E14");
        mat.metalness = 0.03;
        mat.roughness = 0.34;
        mat.envMapIntensity = 1.25;
        mat.side = THREE.DoubleSide;
    } else if (name.includes("Satin")) {
        // Liquid gloss duchesse satin lapels, collar, cuffs, pocket welts, back tab
        mat.color = new THREE.Color("#0B0B10");
        mat.metalness = 0.08;
        mat.roughness = 0.2;
        mat.envMapIntensity = 1.9;
        mat.side = THREE.DoubleSide;
        if ("clearcoat" in mat) {
            mat.clearcoat = 0.45;
            mat.clearcoatRoughness = 0.12;
        }
    } else if (name.includes("Wool")) {
        // Matte fine barathea suiting wool contrasting sharply against satin lapels
        mat.color = new THREE.Color("#FFFFFF");
        mat.metalness = 0.0;
        mat.roughness = 1.0; // driven directly by tex_blazer_wool_rough (0.52..0.70)
        mat.envMapIntensity = 0.85;
        mat.side = THREE.DoubleSide;
        if (mat.normalScale) {
            mat.normalScale.set(0.28, 0.28);
        }
        for (const key of ["map", "roughnessMap", "normalMap"]) {
            if (mat[key]) {
                mat[key].anisotropy = 4;
            }
        }
    } else if (name.includes("Velvet")) {
        // Lush matte-pile midnight velvet (distinct contrast vs sleek silk trench)
        const isDrape = name.includes("Drape");
        mat.color = new THREE.Color(isDrape ? "#D4DCFF" : "#FFFFFF");
        mat.metalness = 0.0;
        mat.roughness = 1.0; // driven directly by tex_midnight_velvet_rough (0.66..0.86)
        mat.envMapIntensity = isDrape ? 1.15 : 0.95;
        mat.side = THREE.DoubleSide;
        if (mat.normalScale) {
            mat.normalScale.set(0.24, 0.24);
        }
        for (const key of ["map", "roughnessMap", "normalMap"]) {
            if (mat[key]) {
                mat[key].anisotropy = 4;
            }
        }
    } else {
        // Keep embedded 1024px silk twill albedo/roughness/normal maps; give subtle contrast to trim
        const isTrim = name.includes("Trim");
        mat.color = new THREE.Color(isTrim ? "#C8C8D2" : "#FFFFFF");
        mat.metalness = 0.0;
        mat.roughness = 1.0; // driven directly by tex_noir_silk_rough (0.34..0.52)
        mat.envMapIntensity = isTrim ? 1.15 : 1.35;
        mat.side = THREE.DoubleSide; // visible inside open lapels, collar, cuffs, and hem
        if (mat.normalScale) {
            mat.normalScale.set(0.32, 0.32);
        }
        for (const key of ["map", "roughnessMap", "normalMap"]) {
            if (mat[key]) {
                mat[key].anisotropy = 4;
            }
        }
    }
    return mat;
}

/**
 * Renders a fitted garment GLB sharing the mannequin's exact (0,0,0) origin so it rotates seamlessly in lockstep.
 */
function GarmentLayer({ url }) {
    const gltf = useGLTF(url, DRACO_PATH);
    const prims = useMemo(
        () => extractPrimitives(gltf.scene, tuneGarmentMat),
        [gltf.scene]
    );

    useEffect(() => {
        return () => {
            for (const p of prims) p.material.dispose();
        };
    }, [prims]);

    return (
        <group name="garment_layer">
            {prims.map((p) => (
                <mesh key={p.key} geometry={p.geometry} material={p.material} />
            ))}
        </group>
    );
}

/**
 * Physical angled matte-black & brushed-gold museum plaque with crisp CanvasTexture lettering.
 * Zero DOM overhead (unlike <Html>), renders cleanly in 3D space at 60 FPS.
 */
function MuseumPlaque({ index, name, price, category }) {
    const tex = useMemo(() => {
        if (typeof document === "undefined") return null;
        const canvas = document.createElement("canvas");
        canvas.width = 512;
        canvas.height = 192;
        const ctx = canvas.getContext("2d");

        // Deep matte obsidian card background
        ctx.fillStyle = "#0B0B0D";
        ctx.fillRect(0, 0, 512, 192);

        // Thin hairline gold inner border (#C6A972)
        ctx.strokeStyle = "#C6A972";
        ctx.lineWidth = 4;
        ctx.strokeRect(10, 10, 492, 172);

        // Subtle archive index + category header
        ctx.fillStyle = "#C6A972";
        ctx.font = "bold 20px sans-serif";
        ctx.textAlign = "center";
        const label = `ARCHIVE ${String(index + 1).padStart(2, "0")}  ·  ${String(category || "COUTURE").toUpperCase()}`;
        ctx.fillText(label, 256, 56);

        // Garment title
        ctx.fillStyle = "#F5F2EB";
        ctx.font = "italic 34px Georgia, serif";
        const title = String(name || "Maison NOIR").slice(0, 26);
        ctx.fillText(title, 256, 112);

        // Price
        ctx.fillStyle = "#C6A972";
        ctx.font = "bold 24px sans-serif";
        ctx.fillText(String(price || ""), 256, 154);

        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 4;
        texture.needsUpdate = true;
        return texture;
    }, [index, name, price, category]);

    useEffect(() => {
        return () => {
            if (tex) tex.dispose();
        };
    }, [tex]);

    if (!tex) return null;

    return (
        <group position={[0, 0.0, 0.90]}>
            {/* Low angled black plinth stem */}
            <mesh position={[0, 0.11, 0]}>
                <boxGeometry args={[0.028, 0.22, 0.028]} />
                <meshStandardMaterial color="#121215" metalness={0.5} roughness={0.35} />
            </mesh>
            {/* Weighted round base disc */}
            <mesh position={[0, 0.009, 0]}>
                <cylinderGeometry args={[0.085, 0.095, 0.018, 24]} />
                <meshStandardMaterial color="#C6A972" metalness={0.92} roughness={0.25} />
            </mesh>
            {/* Angled plaque plate */}
            <group position={[0, 0.23, 0.01]} rotation={[-0.68, 0, 0]}>
                <mesh position={[0, 0, -0.006]}>
                    <boxGeometry args={[0.42, 0.165, 0.01]} />
                    <meshStandardMaterial color="#C6A972" metalness={0.92} roughness={0.24} />
                </mesh>
                <mesh position={[0, 0, 0]}>
                    <planeGeometry args={[0.40, 0.15]} />
                    <meshBasicMaterial map={tex} toneMapped={false} />
                </mesh>
            </group>
        </group>
    );
}

/**
 * Maison NOIR — Museum Exhibition Display Node
 * Renders the exported Blender pedestal.glb (1.2 m × 0.2 m) flush at y = 0.0
 * with the exported mannequin.glb (1.8 m, gloss black + gold joints) poised cleanly on top at y = 0.2.
 */
export default function ProductDisplay({ position, rotation = [0, 0, 0], product, index = 0, garmentUrl = null, isInspected = false, anyInspected = false, onInspect }) {
    const mannequinGltf = useGLTF(MANNEQUIN_GLB, DRACO_PATH);
    const pedestalGltf = useGLTF(PEDESTAL_GLB, DRACO_PATH);

    const mannequinPrims = useMemo(
        () => extractPrimitives(mannequinGltf.scene, tuneMannequinMat),
        [mannequinGltf.scene]
    );
    const pedestalPrims = useMemo(
        () => extractPrimitives(pedestalGltf.scene, tunePedestalMat),
        [pedestalGltf.scene]
    );

    useEffect(() => {
        return () => {
            for (const p of mannequinPrims) p.material.dispose();
            for (const p of pedestalPrims) p.material.dispose();
        };
    }, [mannequinPrims, pedestalPrims]);

    const [hovered, setHovered] = useState(false);
    const [isNear, setIsNear] = useState(false);
    const isNearRef = useRef(false);
    const turntableRef = useRef(null);
    const get = useThree((s) => s.get);
    const addItem = useCartStore((s) => s.addItem);

    const showCard = isNear && !anyInspected;

    // Gentle highlight rim on gold joints when hovered or active (traverses scene graph cleanly)
    useEffect(() => {
        const root = turntableRef.current;
        if (!root) return;
        const active = hovered || isInspected || showCard;
        root.traverse((obj) => {
            if (obj.isMesh && obj.material && (obj.material.name || "").includes("Gold")) {
                obj.material.emissive.set("#C6A972");
                obj.material.emissiveIntensity = active ? 0.28 : 0.0;
            }
        });
    }, [hovered, isInspected, showCard]);

    useFrame((_, rawDelta) => {
        const dt = Math.min(rawDelta, 0.05);

        if (turntableRef.current) {
            turntableRef.current.rotation.y += dt * (isInspected ? 0.08 : hovered ? 0.55 : 0.16);
        }

        const cam = get().camera;
        const dx = cam.position.x - position[0];
        const dz = cam.position.z - position[2];
        const nextNear = (dx * dx + dz * dz) < 28.0; // radius ~5.3m
        if (nextNear !== isNearRef.current) {
            isNearRef.current = nextNear;
            setIsNear(nextNear);
        }
    });

    const handleAcquire = (e) => {
        e.stopPropagation();
        addItem({
            id: product.id,
            name: product.name,
            price: product.price,
            priceAmount: Number(product.priceAmount) || 0,
            category: product.category,
            image: product.image || "",
            size: "M",
        });
    };

    const goldGlow = hovered || isInspected || showCard;

    return (
        <group
            position={position}
            rotation={rotation}
            onPointerOver={(e) => { e.stopPropagation(); setHovered(true); document.body.style.cursor = "pointer"; }}
            onPointerOut={() => { setHovered(false); document.body.style.cursor = "auto"; }}
            onClick={(e) => {
                e.stopPropagation();
                onInspect?.({ id: product.id, index, position, product });
            }}
        >
            {/* Stationary round black + gold-rim pedestal grounded strictly at y = 0.0 */}
            <group name={`pedestal_${index}`}>
                {pedestalPrims.map((p) => (
                    <mesh key={p.key} geometry={p.geometry} material={p.material} />
                ))}
            </group>

            {/* Slowly rotating 1.8m faceless gloss-black + gold-joint mannequin standing flush at y = 0.2 */}
            <group ref={turntableRef} position={[0, PEDESTAL_HEIGHT, 0]} name={`mannequin_${index}`}>
                {mannequinPrims.map((p) => (
                    <mesh key={p.key} geometry={p.geometry} material={p.material} />
                ))}
                {garmentUrl && (
                    <GarmentErrorBoundary resetKey={garmentUrl}>
                        <Suspense fallback={null}>
                            <GarmentLayer url={garmentUrl} />
                        </Suspense>
                    </GarmentErrorBoundary>
                )}
            </group>

            {/* Soft overhead gallery spotlight cone (zero shadow cost, highlights dressed pieces) */}
            {garmentUrl && (
                <mesh position={[0, 3.1, 0]}>
                    <coneGeometry args={[1.45, 6.2, 32, 1, true]} />
                    <meshBasicMaterial
                        color="#FFE8C2"
                        transparent
                        opacity={goldGlow ? 0.055 : 0.032}
                        side={THREE.DoubleSide}
                        depthWrite={false}
                        blending={THREE.AdditiveBlending}
                        toneMapped={false}
                    />
                </mesh>
            )}

            {/* Physical brushed-gold & obsidian museum plaque right in front of the pedestal */}
            <MuseumPlaque
                index={index}
                name={product.name}
                price={product.price}
                category={product.category}
            />

            {/* Subtle soft gold floor ring aura around pedestal base */}
            <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[0.62, 0.66, 48]} />
                <meshBasicMaterial
                    color="#C6A972"
                    transparent
                    opacity={goldGlow ? 0.78 : 0.25}
                    toneMapped={false}
                />
            </mesh>

            {/* Compact floating nameplate when walking close (hidden in Inspect Mode so the 360° view stays completely clear) */}
            {showCard && (
                <Html position={[1.15, 1.48, 0]} center zIndexRange={[20, 0]} wrapperClass="hidden sm:block">
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="w-52 bg-black/82 backdrop-blur-2xl border border-[#C6A972]/30 rounded-2xl p-3 text-white shadow-[0_12px_40px_rgba(0,0,0,0.85)] pointer-events-auto select-none"
                    >
                        <div className="mb-1.5 min-w-0">
                            <span className="text-[#C6A972] text-[7px] uppercase tracking-[0.35em] font-black block">
                                {product.category || "Archive"}
                            </span>
                            <h3 className="font-playfair text-sm italic tracking-tight truncate">
                                {product.name}
                            </h3>
                        </div>

                        <div className="flex items-center justify-between mb-2">
                            <span className="text-[#C6A972] font-inter text-xs font-black tracking-wide">
                                {product.price}
                            </span>
                            <button
                                onClick={() => onInspect?.({ id: product.id, index, position, product })}
                                className="text-white/45 hover:text-[#C6A972] font-mono text-[7px] uppercase tracking-widest transition-colors"
                            >
                                Inspect 360°
                            </button>
                        </div>

                        <div className="flex gap-1.5">
                            <button
                                onClick={handleAcquire}
                                className="flex-1 h-8 bg-white text-black text-[8px] uppercase tracking-[0.2em] font-black rounded-xl hover:bg-[#C6A972] transition-colors flex items-center justify-center gap-1.5"
                            >
                                <ShoppingBag size={11} />
                                Acquire
                            </button>
                            <Link
                                href={`/product/${product.id}`}
                                className="w-8 h-8 border border-white/10 hover:border-[#C6A972]/50 flex items-center justify-center rounded-xl text-white/60 hover:text-[#C6A972] transition-colors"
                                title="View Details"
                            >
                                <ArrowUpRight size={12} />
                            </Link>
                        </div>
                    </div>
                </Html>
            )}
        </group>
    );
}

useGLTF.preload(MANNEQUIN_GLB, DRACO_PATH);
useGLTF.preload(PEDESTAL_GLB, DRACO_PATH);
useGLTF.preload(HERO_GARMENT_GLB, DRACO_PATH);
useGLTF.preload(GOWN_GARMENT_GLB, DRACO_PATH);
useGLTF.preload(BLAZER_GARMENT_GLB, DRACO_PATH);
useGLTF.preload(VIP_CAPE_GLB, DRACO_PATH);
