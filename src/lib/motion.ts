/**
 * Pendaftaran GSAP yang idempoten. Hanya dipanggil dari komponen client.
 * Plugin yang dipakai sengaja dibatasi: tidak ada smooth-scroll buatan, drag,
 * physics, scramble, atau dev tools karena efek itu mengganggu a11y/form.
 */
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ScrollToPlugin } from "gsap/ScrollToPlugin";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import { MotionPathPlugin } from "gsap/MotionPathPlugin";
import { SplitText } from "gsap/SplitText";
import { Flip } from "gsap/Flip";
import { Observer } from "gsap/Observer";
import { CustomEase } from "gsap/CustomEase";

export const MOTION_EASE = "intorma";

let registered = false;

export function setupMotion(): void {
  if (registered || typeof window === "undefined") return;
  gsap.registerPlugin(
    ScrollTrigger,
    ScrollToPlugin,
    DrawSVGPlugin,
    MotionPathPlugin,
    SplitText,
    Flip,
    Observer,
    CustomEase,
  );
  CustomEase.create(MOTION_EASE, "M0,0 C0.16,1 0.3,1 1,1");
  gsap.defaults({ ease: MOTION_EASE, duration: 0.6 });
  registered = true;
}

export function motionEnabled(): boolean {
  return (
    typeof window !== "undefined" &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}
