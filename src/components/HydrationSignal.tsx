"use client";

import { useEffect } from "react";

/**
 * Menandai bahwa React sudah selesai hidrasi.
 *
 * MotionEffects menunggu sinyal ini sebelum GSAP mengubah DOM. Tanpa sinyal,
 * animasi hero bisa berjalan saat hidrasi belum selesai dan memicu
 * hydration mismatch di Next.js.
 */
export function HydrationSignal() {
  useEffect(() => {
    document.documentElement.dataset.hydrated = "1";
    window.dispatchEvent(new Event("intorma:hydrated"));
  }, []);

  return null;
}
