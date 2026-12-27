"use client";

import { usePathname } from "next/navigation";

export default function PageWrapper({ children }) {
    const pathname = usePathname();
    const isShowroomPage = pathname === "/showroom";
    const isFullBleedPage =
        ["/login", "/register", "/forgot-password"].includes(pathname) ||
        isShowroomPage ||
        pathname.startsWith("/admin");

    // Full-bleed edge-to-edge layout; showroom locks viewport height so wheel zoom never scrolls the page.
    return (
        <main className={isShowroomPage ? "h-[100dvh] w-full overflow-hidden relative" : isFullBleedPage ? "min-h-screen" : "min-h-screen pt-4 lg:pt-20 pb-28 lg:pb-0"}>
            {children}
        </main>
    );
}
