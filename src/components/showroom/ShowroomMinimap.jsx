"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Map as MapIcon, X } from "lucide-react";

/**
 * Minimap mirrors the exact museum.glb floorplan:
 * Entrance (0,-5) -> Runway (0,15) <-> Gallery (-12,15) & Jackets (12,15) -> VIP (0,35)
 * Each teleport lands clear of display pedestals, facing the room's hero sightline.
 */
const ROOMS = [
    { id: "entrance", label: "Entrance",  pos: { x: 50, y: 84 }, teleport: [0, 1.65, 9.2],     yaw: 0 },
    { id: "runway",   label: "Runway",    pos: { x: 50, y: 55 }, teleport: [0, 1.65, -4.4],    yaw: 0 },
    { id: "gallery",  label: "Gallery",   pos: { x: 20, y: 55 }, teleport: [-9.6, 1.65, -8.2], yaw: 0.68 },
    { id: "jackets",  label: "Jackets",   pos: { x: 80, y: 55 }, teleport: [9.6, 1.65, -8.2],  yaw: -0.68 },
    { id: "vip",      label: "VIP Salon", pos: { x: 50, y: 18 }, teleport: [0, 1.65, -30.5],   yaw: 0 },
];

const ROOM_CONNECTIONS = [
    ["entrance", "runway"],
    ["gallery", "runway"],
    ["runway", "jackets"],
    ["runway", "vip"],
];

export default function ShowroomMinimap({ currentRoom, onTeleport, hideMobile = false }) {
    const [mobileOpen, setMobileOpen] = useState(false);
    const getRoomById = (id) => ROOMS.find((r) => r.id === id);

    return (
        <>
            {/* Mobile compact toggle button (hidden on sm+ desktop where map stays expanded) */}
            {!hideMobile && !mobileOpen && (
                <button
                    onClick={() => setMobileOpen(true)}
                    className="sm:hidden fixed bottom-4 left-4 z-20 h-10 px-4 rounded-full bg-black/80 backdrop-blur-xl border border-[#C6A972]/35 text-white flex items-center gap-2 text-[9px] uppercase tracking-[0.25em] font-black shadow-xl"
                >
                    <MapIcon size={13} className="text-[#C6A972]" />
                    {ROOMS.find((r) => r.id === currentRoom)?.label ?? "Map"}
                </button>
            )}

            <motion.div
                initial={{ opacity: 0, scale: 0.94, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ delay: 0.3, duration: 0.45 }}
                className={`${mobileOpen ? "block" : "hidden"} sm:block fixed sm:absolute bottom-4 left-4 sm:bottom-6 sm:left-16 z-20 w-52 select-none`}
                style={{
                    background: "rgba(10,10,10,0.86)",
                    backdropFilter: "blur(16px)",
                    border: "1px solid rgba(198,169,114,0.22)",
                    borderRadius: "16px",
                    padding: "14px",
                }}
            >
                <div className="flex items-center justify-between mb-2">
                    <span className="text-[8px] uppercase tracking-[0.4em] text-white/40 font-black">Museum Map</span>
                    <div className="flex items-center gap-1.5">
                        <div className="w-1.5 h-1.5 rounded-full bg-[#C6A972]" />
                        <span className="text-[7px] text-[#C6A972] uppercase tracking-widest font-bold">5 Zones</span>
                        <button
                            onClick={() => setMobileOpen(false)}
                            className="sm:hidden ml-1 text-white/50 hover:text-white"
                            aria-label="Collapse map"
                        >
                            <X size={12} />
                        </button>
                    </div>
                </div>

            <div className="relative w-full" style={{ height: "126px" }}>
                <svg width="100%" height="100%" viewBox="0 0 100 100" className="absolute inset-0">
                    {/* Subtle room footprint outlines */}
                    <rect x="40" y="75" width="20" height="18" rx="2" fill="rgba(198,169,114,0.04)" stroke="rgba(198,169,114,0.14)" strokeWidth="0.6" />
                    <rect x="40" y="38" width="20" height="34" rx="2" fill="rgba(198,169,114,0.04)" stroke="rgba(198,169,114,0.14)" strokeWidth="0.6" />
                    <rect x="10" y="38" width="27" height="34" rx="2" fill="rgba(198,169,114,0.04)" stroke="rgba(198,169,114,0.14)" strokeWidth="0.6" />
                    <rect x="63" y="38" width="27" height="34" rx="2" fill="rgba(198,169,114,0.04)" stroke="rgba(198,169,114,0.14)" strokeWidth="0.6" />
                    <rect x="36" y="10" width="28" height="24" rx="2" fill="rgba(198,169,114,0.04)" stroke="rgba(198,169,114,0.14)" strokeWidth="0.6" />

                    {/* Runway platform bar */}
                    <rect x="45.5" y="47" width="9" height="15" rx="1" fill="rgba(198,169,114,0.22)" />

                    {ROOM_CONNECTIONS.map(([a, b], i) => {
                        const ra = getRoomById(a);
                        const rb = getRoomById(b);
                        return (
                            <line
                                key={i}
                                x1={ra.pos.x}
                                y1={ra.pos.y}
                                x2={rb.pos.x}
                                y2={rb.pos.y}
                                stroke="rgba(198,169,114,0.22)"
                                strokeWidth="0.8"
                            />
                        );
                    })}
                </svg>

                {ROOMS.map((room) => {
                    const isActive = currentRoom === room.id;
                    return (
                        <button
                            key={room.id}
                            onClick={() => {
                                onTeleport(room.teleport, room.id, room.yaw);
                                setMobileOpen(false);
                            }}
                            title={`Teleport to ${room.label}`}
                            className="absolute group"
                            style={{
                                left: `${room.pos.x}%`,
                                top: `${room.pos.y}%`,
                                transform: "translate(-50%, -50%)",
                            }}
                        >
                            <div
                                className={`w-3 h-3 rounded-full border transition-all duration-200 group-hover:scale-125 ${
                                    isActive
                                        ? "bg-[#C6A972] border-[#C6A972] shadow-[0_0_10px_rgba(198,169,114,0.8)]"
                                        : "bg-white/25 border-white/30 group-hover:bg-[#C6A972]/60 group-hover:border-[#C6A972]"
                                }`}
                            />
                            <span
                                className="absolute top-3.5 left-1/2 -translate-x-1/2 text-[7px] uppercase tracking-wider whitespace-nowrap font-bold"
                                style={{ color: isActive ? "#C6A972" : "rgba(255,255,255,0.45)" }}
                            >
                                {room.label}
                            </span>
                        </button>
                    );
                })}
            </div>

            <div className="mt-2 pt-2.5 border-t border-white/10 flex items-center justify-between">
                <div>
                    <p className="text-[7px] text-white/30 uppercase tracking-widest">Current Zone</p>
                    <p className="text-xs text-white font-playfair italic mt-0.5">
                        {ROOMS.find((r) => r.id === currentRoom)?.label ?? "Entrance"}
                    </p>
                </div>
                <span className="text-[7px] text-white/25 uppercase tracking-wider font-mono">Click dot</span>
            </div>
            </motion.div>
        </>
    );
}
