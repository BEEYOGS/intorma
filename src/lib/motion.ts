/**
 * Pendaftaran GSAP yang idempoten. Hanya dipanggil dari komponen client.
 *
 * Plugin dibatasi pada yang benar-benar dipakai: ScrollTrigger, ScrollToPlugin,
 * DrawSVGPlugin, SplitText, dan CustomEase. Plugin dekoratif (morph, physics,
 * drag, scramble) sengaja tidak didaftarkan agar bundle tetap kecil dan motion
 * tetap purposeful.
 */
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ScrollToPlugin } from "gsap/ScrollToPlugin";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import { SplitText } from "gsap/SplitText";
import { CustomEase } from "gsap/CustomEase";

export const MOTION_EASE = "intorma";
export const MOTION_EASE_SOFT = "intorma-soft";

let registered = false;

export function setupMotion(): void {
  if (registered || typeof window === "undefined") return;
  gsap.registerPlugin(ScrollTrigger, ScrollToPlugin, DrawSVGPlugin, SplitText, CustomEase);
  CustomEase.create(MOTION_EASE, "M0,0 C0.16,1 0.3,1 1,1");
  CustomEase.create(MOTION_EASE_SOFT, "M0,0 C0.22,1 0.36,1 1,1");
  gsap.defaults({ ease: MOTION_EASE, duration: 0.6 });
  registered = true;
}

export function motionEnabled(): boolean {
  return (
    typeof window !== "undefined" &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}