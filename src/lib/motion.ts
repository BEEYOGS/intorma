/**
 * Pendaftaran GSAP yang idempoten. Hanya dipanggil dari komponen client.
 *
 * Semua plugin resmi GSAP didaftarkan agar surface baru bisa memakai efek yang
 * sama tanpa membuat instance plugin baru. Yang diaktifkan secara global tetap
 * dipilih hati-hati: ScrollSmoother tidak dipasang karena mengubah containing
 * block sehingga header sticky dan form admin kehilangan perilaku native.
 */
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ScrollSmoother } from "gsap/ScrollSmoother";
import { ScrollToPlugin } from "gsap/ScrollToPlugin";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import { MorphSVGPlugin } from "gsap/MorphSVGPlugin";
import { MotionPathPlugin } from "gsap/MotionPathPlugin";
import { MotionPathHelper } from "gsap/MotionPathHelper";
import { Flip } from "gsap/Flip";
import { Draggable } from "gsap/Draggable";
import { InertiaPlugin } from "gsap/InertiaPlugin";
import { Observer } from "gsap/Observer";
import { SplitText } from "gsap/SplitText";
import { ScrambleTextPlugin } from "gsap/ScrambleTextPlugin";
import { TextPlugin } from "gsap/TextPlugin";
import { Physics2DPlugin } from "gsap/Physics2DPlugin";
import { PhysicsPropsPlugin } from "gsap/PhysicsPropsPlugin";
import { GSDevTools } from "gsap/GSDevTools";
import { CustomEase } from "gsap/CustomEase";

export const MOTION_EASE = "intorma";
export const MOTION_EASE_SOFT = "intorma-soft";

let registered = false;

export function setupMotion(): void {
  if (registered || typeof window === "undefined") return;
  gsap.registerPlugin(
    ScrollTrigger,
    ScrollSmoother,
    ScrollToPlugin,
    DrawSVGPlugin,
    MorphSVGPlugin,
    MotionPathPlugin,
    MotionPathHelper,
    Flip,
    Draggable,
    InertiaPlugin,
    Observer,
    SplitText,
    ScrambleTextPlugin,
    TextPlugin,
    Physics2DPlugin,
    PhysicsPropsPlugin,
    GSDevTools,
    CustomEase,
  );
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
