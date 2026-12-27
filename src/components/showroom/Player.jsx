"use client";

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

/**
 * Walkable interior boxes derived strictly from public/models/museum.glb (Three.js Y-up).
 * Allows smooth wall-sliding across all 5 rooms and every wide open doorway.
 */
const WALKABLE_ZONES = [
    // Room 1: Entrance Hall
    { x0: -8.35, x1: 8.35, z0: -3.05, z1: 12.25 },
    // Portal: Entrance <-> Runway (11m wide)
    { x0: -4.95, x1: 4.95, z0: -3.35, z1: -2.25 },
    // Room 2: Central Runway Hall
    { x0: -6.45, x1: 6.45, z0: -29.05, z1: -2.95 },
    // Portals: Runway <-> Gallery (14m main + 4.2m north passage)
    { x0: -8.0, x1: -6.1, z0: -21.55, z1: -8.45 },
    { x0: -8.0, x1: -6.1, z0: -27.15, z1: -23.85 },
    // Portals: Runway <-> Jackets (14m main + 4.2m north passage)
    { x0: 6.1, x1: 8.0, z0: -21.55, z1: -8.45 },
    { x0: 6.1, x1: 8.0, z0: -27.15, z1: -23.85 },
    // Room 3: Gallery Wing
    { x0: -23.1, x1: -7.65, z0: -28.4, z1: -3.6 },
    // Room 4: Jackets Wing
    { x0: 7.65, x1: 23.1, z0: -28.4, z1: -3.6 },
    // Portal: Runway <-> VIP (10m wide)
    { x0: -4.45, x1: 4.45, z0: -29.9, z1: -28.6 },
    // Room 5: VIP Salon
    { x0: -9.2, x1: 9.2, z0: -40.25, z1: -29.65 },
];

const ROOM_DETECT_ZONES = [
    { id: "entrance", test: (x, z) => z > -3.0 },
    { id: "vip",      test: (x, z) => z < -29.2 },
    { id: "gallery",  test: (x) => x < -7.2 },
    { id: "jackets",  test: (x) => x > 7.2 },
    { id: "runway",   test: () => true },
];

function isWalkable(x, z) {
    for (let i = 0; i < WALKABLE_ZONES.length; i++) {
        const b = WALKABLE_ZONES[i];
        if (x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) return true;
    }
    return false;
}

function getFloorHeight(x, z) {
    if (x >= -4.05 && x <= 4.05 && z >= -21.05 && z <= -8.95) {
        return 0.4;
    }
    return 0.0;
}

function detectRoom(x, z) {
    for (let i = 0; i < ROOM_DETECT_ZONES.length; i++) {
        if (ROOM_DETECT_ZONES[i].test(x, z)) return ROOM_DETECT_ZONES[i].id;
    }
    return "runway";
}

const EYE_HEIGHT = 1.65;
const MOVE_SPEED = 7.2;
const TURN_SPEED = 1.9;
const MAX_PITCH = Math.PI * 0.36;

/**
 * Lag-free museum camera controller:
 * - Free-roam: delta-clamped WASD/Arrow walk, Q/E turn, drag look, wall sliding, runway step-up
 * - Click-to-Inspect Orbit: smooth glide into 360° orbit around a clicked mannequin (scroll to zoom)
 * - Uses Zustand's stable `get` selector so parent re-renders NEVER snap the player back!
 */
export default function Player({ teleportRequest, inspectTarget, onExitInspect, onRoomChange }) {
    const get = useThree((s) => s.get);

    const keysRef = useRef({
        w: false, a: false, s: false, d: false,
        arrowup: false, arrowdown: false, arrowleft: false, arrowright: false,
        q: false, e: false, shift: false,
    });
    const eulerRef = useRef(new THREE.Euler(0, 0, 0, "YXZ"));
    const isDraggingRef = useRef(false);
    const lastPointerRef = useRef({ x: 0, y: 0 });
    const roomRef = useRef("entrance");
    const lastTeleportIdRef = useRef(0);
    const initializedRef = useRef(false);

    // Inspect orbit state (refs only — zero React re-renders during drag/glide)
    const inspectRef = useRef(null);
    const orbitRef = useRef({ angle: 0, polar: 0.14, radius: 3.05 });

    // Stable callback refs
    const onRoomChangeRef = useRef(onRoomChange);
    const onExitInspectRef = useRef(onExitInspect);

    // Scratch vectors (zero GC churn)
    const forwardRef = useRef(new THREE.Vector3());
    const rightRef = useRef(new THREE.Vector3());
    const moveRef = useRef(new THREE.Vector3());
    const upRef = useRef(new THREE.Vector3(0, 1, 0));
    const goalPosRef = useRef(new THREE.Vector3());
    const lookTargetRef = useRef(new THREE.Vector3());

    useEffect(() => {
        onRoomChangeRef.current = onRoomChange;
    }, [onRoomChange]);

    useEffect(() => {
        onExitInspectRef.current = onExitInspect;
    }, [onExitInspect]);

    // Sync inspect orbit target (set starting angle from player's current side so glide feels natural)
    useEffect(() => {
        if (!inspectTarget) {
            inspectRef.current = null;
            return;
        }
        const cam = get().camera;
        const [tx, , tz] = inspectTarget.position;
        const dx = cam.position.x - tx;
        const dz = cam.position.z - tz;
        const startAngle = Math.atan2(dx, dz);
        orbitRef.current = {
            angle: Number.isFinite(startAngle) ? startAngle : 0,
            polar: 0.14,
            radius: 3.05,
        };
        inspectRef.current = inspectTarget;
    }, [inspectTarget, get]);

    // Set initial spawn ONCE ONLY
    useEffect(() => {
        if (initializedRef.current) return;
        initializedRef.current = true;
        const cam = get().camera;
        cam.position.set(0, EYE_HEIGHT, 9.2);
        eulerRef.current.set(0.02, 0, 0, "YXZ");
        cam.quaternion.setFromEuler(eulerRef.current);
    }, [get]);

    // Explicit room teleports from minimap / reset
    useEffect(() => {
        if (!teleportRequest || teleportRequest.id === lastTeleportIdRef.current) return;
        lastTeleportIdRef.current = teleportRequest.id;
        inspectRef.current = null;

        const cam = get().camera;
        const [tx, ty, tz] = teleportRequest.position;
        const targetYaw = teleportRequest.yaw ?? 0;
        const targetPitch = teleportRequest.pitch ?? 0.0;
        cam.position.set(tx, ty ?? EYE_HEIGHT, tz);
        eulerRef.current.set(targetPitch, targetYaw, 0, "YXZ");
        cam.quaternion.setFromEuler(eulerRef.current);

        const nextRoom = detectRoom(tx, tz);
        roomRef.current = nextRoom;
        onRoomChangeRef.current?.(nextRoom);
    }, [teleportRequest, get]);

    // Keyboard, drag-look / orbit, and scroll-zoom listeners attached ONCE
    useEffect(() => {
        const dom = get().gl.domElement;
        dom.style.touchAction = "none";
        const activePointers = new Map();
        let lastPinchDist = null;

        const onKeyDown = (e) => {
            const tag = e.target?.tagName;
            if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
            const k = e.key.toLowerCase();
            if (k === "escape" && inspectRef.current) {
                inspectRef.current = null;
                onExitInspectRef.current?.();
                return;
            }
            if (k in keysRef.current) {
                keysRef.current[k] = true;
                // Walking out of inspect mode feels effortless
                if (inspectRef.current && (k === "w" || k === "a" || k === "s" || k === "d" || k === "arrowup" || k === "arrowdown")) {
                    inspectRef.current = null;
                    onExitInspectRef.current?.();
                }
            }
        };

        const onKeyUp = (e) => {
            const k = e.key.toLowerCase();
            if (k in keysRef.current) keysRef.current[k] = false;
        };

        const onBlur = () => {
            for (const k of Object.keys(keysRef.current)) keysRef.current[k] = false;
            isDraggingRef.current = false;
            activePointers.clear();
            lastPinchDist = null;
        };

        const onPointerDown = (e) => {
            if ((e.pointerType === "mouse" && e.button !== 0) || document.pointerLockElement === dom) return;
            activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (activePointers.size === 1) {
                isDraggingRef.current = true;
                lastPointerRef.current.x = e.clientX;
                lastPointerRef.current.y = e.clientY;
            } else if (activePointers.size === 2) {
                const pts = [...activePointers.values()];
                lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
            }
        };

        const onPointerMove = (e) => {
            if (document.pointerLockElement === dom) return;
            if (activePointers.has(e.pointerId)) {
                activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            }
            if (activePointers.size === 2 && inspectRef.current) {
                const pts = [...activePointers.values()];
                const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
                if (lastPinchDist !== null) {
                    const delta = lastPinchDist - dist;
                    orbitRef.current.radius = THREE.MathUtils.clamp(
                        orbitRef.current.radius + delta * 0.008,
                        1.85,
                        4.6
                    );
                }
                lastPinchDist = dist;
                return;
            }
            if (!isDraggingRef.current) return;
            const dx = e.clientX - lastPointerRef.current.x;
            const dy = e.clientY - lastPointerRef.current.y;
            lastPointerRef.current.x = e.clientX;
            lastPointerRef.current.y = e.clientY;

            if (inspectRef.current) {
                // Orbit smoothly 360° around the mannequin
                orbitRef.current.angle -= dx * 0.006;
                orbitRef.current.polar = THREE.MathUtils.clamp(
                    orbitRef.current.polar + dy * 0.004,
                    -0.12,
                    0.62
                );
                return;
            }

            const cam = get().camera;
            eulerRef.current.setFromQuaternion(cam.quaternion, "YXZ");
            eulerRef.current.y -= dx * 0.0032;
            eulerRef.current.x = THREE.MathUtils.clamp(
                eulerRef.current.x - dy * 0.0028,
                -MAX_PITCH,
                MAX_PITCH
            );
            cam.quaternion.setFromEuler(eulerRef.current);
        };

        const onPointerUp = (e) => {
            if (e && activePointers.has(e.pointerId)) {
                activePointers.delete(e.pointerId);
            }
            if (activePointers.size < 2) lastPinchDist = null;
            if (activePointers.size === 0) isDraggingRef.current = false;
        };

        const onWheel = (e) => {
            if (!inspectRef.current) return;
            e.preventDefault();
            orbitRef.current.radius = THREE.MathUtils.clamp(
                orbitRef.current.radius + e.deltaY * 0.0022,
                1.85,
                4.6
            );
        };

        window.addEventListener("keydown", onKeyDown);
        window.addEventListener("keyup", onKeyUp);
        window.addEventListener("blur", onBlur);
        dom.addEventListener("pointerdown", onPointerDown);
        dom.addEventListener("wheel", onWheel, { passive: false });
        window.addEventListener("pointermove", onPointerMove);
        window.addEventListener("pointerup", onPointerUp);
        window.addEventListener("pointercancel", onPointerUp);

        return () => {
            window.removeEventListener("keydown", onKeyDown);
            window.removeEventListener("keyup", onKeyUp);
            window.removeEventListener("blur", onBlur);
            dom.removeEventListener("pointerdown", onPointerDown);
            dom.removeEventListener("wheel", onWheel);
            window.removeEventListener("pointermove", onPointerMove);
            window.removeEventListener("pointerup", onPointerUp);
            window.removeEventListener("pointercancel", onPointerUp);
        };
    }, [get]);

    useFrame((state, rawDelta) => {
        const dt = Math.min(rawDelta, 0.05);
        const cam = state.camera;
        const keys = keysRef.current;

        // ── Mode A: Smooth Click-to-Inspect 360° Orbit Camera ──
        const target = inspectRef.current;
        if (target) {
            const turnInput = (keys.q || keys.arrowleft ? 1 : 0) - (keys.e || keys.arrowright ? 1 : 0);
            if (turnInput !== 0) orbitRef.current.angle += turnInput * 1.4 * dt;

            const [tx, ty, tz] = target.position;
            const { angle, polar, radius } = orbitRef.current;
            const horiz = radius * Math.cos(polar);
            const gx = tx + Math.sin(angle) * horiz;
            const gz = tz + Math.cos(angle) * horiz;
            const gy = ty + 1.18 + Math.sin(polar) * radius;

            const goal = goalPosRef.current.set(gx, Math.max(0.75, Math.min(4.8, gy)), gz);
            cam.position.lerp(goal, Math.min(1, dt * 6.5));

            const lookAt = lookTargetRef.current.set(tx, ty + 1.18, tz);
            cam.lookAt(lookAt);
            eulerRef.current.setFromQuaternion(cam.quaternion, "YXZ");
            return;
        }

        // ── Mode B: Free-Roam Museum Navigation ──
        const turnInput = (keys.q || keys.arrowleft ? 1 : 0) - (keys.e || keys.arrowright ? 1 : 0);
        if (turnInput !== 0) {
            eulerRef.current.setFromQuaternion(cam.quaternion, "YXZ");
            eulerRef.current.y += turnInput * TURN_SPEED * dt;
            cam.quaternion.setFromEuler(eulerRef.current);
        }

        const fwdInput = (keys.w || keys.arrowup ? 1 : 0) - (keys.s || keys.arrowdown ? 1 : 0);
        const sideInput = (keys.d ? 1 : 0) - (keys.a ? 1 : 0);

        if (fwdInput !== 0 || sideInput !== 0) {
            const forward = forwardRef.current;
            cam.getWorldDirection(forward);
            forward.y = 0;
            if (forward.lengthSq() > 1e-6) forward.normalize();

            const right = rightRef.current.crossVectors(forward, upRef.current).normalize();
            const move = moveRef.current.set(0, 0, 0);
            move.addScaledVector(forward, fwdInput);
            move.addScaledVector(right, sideInput);
            if (move.lengthSq() > 0) move.normalize();

            const speed = (keys.shift ? MOVE_SPEED * 1.45 : MOVE_SPEED) * dt;
            const cx = cam.position.x;
            const cz = cam.position.z;
            const nx = cx + move.x * speed;
            const nz = cz + move.z * speed;

            if (isWalkable(nx, nz)) {
                cam.position.x = nx;
                cam.position.z = nz;
            } else if (isWalkable(nx, cz)) {
                cam.position.x = nx;
            } else if (isWalkable(cx, nz)) {
                cam.position.z = nz;
            }
        }

        const targetY = getFloorHeight(cam.position.x, cam.position.z) + EYE_HEIGHT;
        cam.position.y = THREE.MathUtils.lerp(cam.position.y, targetY, Math.min(1, dt * 10));

        const current = detectRoom(cam.position.x, cam.position.z);
        if (current !== roomRef.current) {
            roomRef.current = current;
            onRoomChangeRef.current?.(current);
        }
    });

    return null;
}
