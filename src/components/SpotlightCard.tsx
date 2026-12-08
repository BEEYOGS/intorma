"use client";

import type { PointerEvent, ReactNode } from "react";

/**
 * Kartu dengan sorotan putih netral yang mengikuti kursor.
 * Tanpa warna; posisi ditulis ke CSS variable agar tidak memicu render ulang.
 */
export function SpotlightCard({
  className = "",
  motion,
  children,
}: {
  className?: string;
  motion?: "reveal";
  children: ReactNode;
}) {
  function track(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--spot-x", `${event.clientX - rect.left}px`);
    event.currentTarget.style.setProperty("--spot-y", `${event.clientY - rect.top}px`);
  }

  return (
    <div data-motion={motion} onPointerMove={track} className={`spotlight-card ${className}`}>
      {children}
    </div>
  );
}
