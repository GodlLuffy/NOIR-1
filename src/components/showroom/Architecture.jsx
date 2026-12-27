"use client";

import { useEffect, useMemo } from "react";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const MUSEUM_GLB_PATH = "/models/museum.glb";
const DRACO_PATH = "/draco/";

/**
 * Normalizes a cloned BufferGeometry so mergeGeometries never fails
 * on mixed indexed/non-indexed meshes or missing UV attributes.
 */
function normalizeForMerge(rawGeo, worldMatrix) {
    const geo = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
    geo.applyMatrix4(worldMatrix);

    // Strip any stray attributes outside standard PBR set
    const posAttr = geo.getAttribute("position");
    if (!posAttr) {
        geo.dispose();
        return null;
    }

    if (!geo.getAttribute("normal")) {
        geo.computeVertexNormals();
    }

    if (!geo.getAttribute("uv")) {
        const count = posAttr.count;
        geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }

    for (const key of Object.keys(geo.attributes)) {
        if (key !== "position" && key !== "normal" && key !== "uv") {
            geo.deleteAttribute(key);
        }
    }

    return geo;
}

/**
 * Tunes exported Blender materials for crisp real-time Three.js PBR rendering
 * without expensive per-frame reflector or transmission passes.
 */
function tuneMaterial(sourceMat) {
    const mat = sourceMat.clone();
    const name = mat.name || "";

    if (name === "Mat_BlackMarble") {
        mat.envMapIntensity = 1.05;
        mat.roughness = 1.0; // honors packed roughnessMap cleanly without blowing out hot reflections
        mat.metalness = 0.06;
        if (mat.map) {
            mat.map.anisotropy = 4;
            mat.map.colorSpace = THREE.SRGBColorSpace;
        }
    } else if (name === "Mat_MatteBlackWall") {
        mat.envMapIntensity = 0.55;
        mat.roughness = 0.96;
        if (mat.map) {
            mat.map.anisotropy = 4;
            mat.map.colorSpace = THREE.SRGBColorSpace;
        }
    } else if (name === "Mat_CeilingBlack") {
        mat.color = new THREE.Color("#101012");
        mat.roughness = 0.9;
        mat.envMapIntensity = 0.3;
    } else if (name === "Mat_GoldTrim") {
        mat.color = new THREE.Color("#C6A972");
        mat.metalness = 0.95;
        mat.roughness = 0.24;
        mat.envMapIntensity = 1.85;
    } else if (name === "Mat_DarkBronze") {
        mat.color = new THREE.Color("#2A241D");
        mat.metalness = 0.85;
        mat.roughness = 0.35;
        mat.envMapIntensity = 1.1;
    } else if (name === "Mat_GalleryCoveGlow") {
        mat.color = new THREE.Color("#FFF2DC");
        mat.emissive = new THREE.Color("#FFE2B2");
        mat.emissiveIntensity = 1.85;
        mat.roughness = 0.2;
        mat.toneMapped = false;
    } else if (name === "Mat_CharcoalVelvet") {
        mat.color = new THREE.Color("#1A191E");
        mat.roughness = 0.92;
        mat.metalness = 0.0;
        mat.envMapIntensity = 0.45;
    } else if (name === "Mat_SculptedObsidian") {
        mat.color = new THREE.Color("#16151A");
        mat.roughness = 0.28;
        mat.metalness = 0.15;
        mat.envMapIntensity = 1.0;
    }

    return mat;
}

/**
 * Maison NOIR — Museum Architecture (GLB, Y-up, merged by material)
 * Collapses 901 static meshes into ~8 GPU draw calls for locked 60 FPS.
 */
export default function Architecture() {
    const { scene } = useGLTF(MUSEUM_GLB_PATH, DRACO_PATH);

    const batches = useMemo(() => {
        scene.updateMatrixWorld(true);
        const groups = new Map();

        scene.traverse((child) => {
            if (!child.isMesh || !child.geometry) return;
            const mat = Array.isArray(child.material) ? child.material[0] : child.material;
            if (!mat) return;

            const key = mat.name || mat.uuid;
            if (!groups.has(key)) {
                groups.set(key, { material: tuneMaterial(mat), geos: [] });
            }
            const norm = normalizeForMerge(child.geometry, child.matrixWorld);
            if (norm) {
                groups.get(key).geos.push(norm);
            }
        });

        const merged = [];
        for (const [key, { material, geos }] of groups.entries()) {
            if (geos.length === 0) continue;
            const geometry = mergeGeometries(geos, false);
            for (const g of geos) g.dispose();
            if (!geometry) continue;
            geometry.computeBoundingSphere();
            merged.push({ key, geometry, material });
        }

        return merged;
    }, [scene]);

    useEffect(() => {
        return () => {
            for (const b of batches) {
                b.geometry.dispose();
                b.material.dispose();
            }
        };
    }, [batches]);

    return (
        <group name="noir-museum-root">
            {/* Merged museum geometry: ~8 draw calls total for all 5 rooms */}
            {batches.map(({ key, geometry, material }) => (
                <mesh
                    key={key}
                    name={`museum_batch_${key}`}
                    geometry={geometry}
                    material={material}
                    frustumCulled={false}
                />
            ))}

            {/* Lightweight balanced soft gallery lighting (zero shadow-map churn) */}
            <hemisphereLight args={["#F5E6CC", "#1B191C", 0.55]} />
            <ambientLight intensity={0.22} color="#FFF4E4" />

            {/* Room 1: Entrance Hall */}
            <pointLight position={[0, 7.6, 5]} intensity={55} distance={26} decay={2} color="#FFEBD0" />
            {/* Room 2: Central Runway Hall & Platform */}
            <pointLight position={[0, 8.2, -15]} intensity={85} distance={34} decay={2} color="#FFF0D8" />
            <pointLight position={[0, 6.8, -8]} intensity={40} distance={18} decay={2} color="#FFE6C2" />
            {/* Room 3: Gallery Wing */}
            <pointLight position={[-14.5, 8.2, -15]} intensity={75} distance={32} decay={2} color="#FFECD2" />
            <pointLight position={[-18, 7.2, -25]} intensity={48} distance={22} decay={2} color="#FFE6C2" />
            {/* Room 4: Jackets Wing */}
            <pointLight position={[14.5, 8.2, -15]} intensity={75} distance={32} decay={2} color="#FFECD2" />
            <pointLight position={[18, 7.2, -25]} intensity={48} distance={22} decay={2} color="#FFE6C2" />
            {/* Room 5: VIP Salon */}
            <pointLight position={[0, 8.0, -35]} intensity={80} distance={28} decay={2} color="#FFE8C4" />
            <pointLight position={[0, 4.5, -39.2]} intensity={35} distance={16} decay={2} color="#FFDCA6" />
        </group>
    );
}

useGLTF.preload(MUSEUM_GLB_PATH, DRACO_PATH);
