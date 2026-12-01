"use client";

import { useEffect, useLayoutEffect } from "react";
import { usePathname } from "next/navigation";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Observer } from "gsap/Observer";
import { SplitText } from "gsap/SplitText";
import { GSDevTools } from "gsap/GSDevTools";
import { MotionPathHelper } from "gsap/MotionPathHelper";
import { MOTION_EASE, MOTION_EASE_SOFT, setupMotion } from "@/lib/motion";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Lapisan motion global. Semua target memakai atribut data-motion sehingga tidak
 * pernah menyentuh input, data pelanggan, atau komponen yang sedang diedit React.
 * gsap.matchMedia membuat seluruh animasi otomatis mati saat pengguna memilih
 * prefers-reduced-motion, termasuk setelah halaman terbuka.
 *
 * App Router menystream konten server setelah shell selesai hydrate. Karena itu
 * efek menunggu sampai marker data-motion benar-benar masuk ke DOM sebelum
 * membangun timeline, lalu berhenti mengamati DOM setelah siap.
 */
export function MotionEffects() {
  const pathname = usePathname();

  useIsoLayoutEffect(() => {
    setupMotion();

    let mm: ReturnType<typeof gsap.matchMedia> | null = null;
    let frame = 0;
    let settle = 0;
    let started = false;
    let observer: MutationObserver | null = null;

    const start = () => {
      // Tunggu seluruh dokumen selesai stream, bukan marker pertama saja.
      if (started || !document.querySelector("[data-motion='page-end']")) return;
      started = true;
      observer?.disconnect();
      observer = null;

      mm = gsap.matchMedia();

      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const cleanups: Array<() => void> = [];

        // CSS scroll-driven di repository ini menjadi fallback. Saat GSAP aktif,
        // GSAP yang menguasai reveal agar tidak ada dua animasi bertumpuk.
        document.documentElement.classList.add("gsap-motion");
        document.documentElement.style.scrollBehavior = "auto";
        cleanups.push(() => {
          document.documentElement.classList.remove("gsap-motion");
          document.documentElement.style.scrollBehavior = "";
        });

        const splitHeadline = (selector: string, options: { scroll?: boolean } = {}) => {
          gsap.utils.toArray<HTMLElement>(selector).forEach((element) => {
            const split = SplitText.create(element, {
              type: "words",
              mask: "words",
              aria: "auto",
              autoSplit: true,
              wordsClass: "motion-word",
              onSplit(self) {
                return gsap.from(self.words, {
                  yPercent: 110,
                  autoAlpha: 0,
                  duration: 0.9,
                  stagger: 0.055,
                  ease: MOTION_EASE,
                  ...(options.scroll
                    ? { scrollTrigger: { trigger: element, start: "top 88%", once: true } }
                    : {}),
                });
              },
            });
            cleanups.push(() => split.revert());
          });
        };

        splitHeadline("[data-motion='headline']");
        splitHeadline("[data-motion='split-section']", { scroll: true });

        const heroItems = gsap.utils.toArray<HTMLElement>("[data-motion='hero-item']");
        if (heroItems.length) {
          gsap.from(heroItems, {
            y: 18,
            autoAlpha: 0,
            duration: 0.75,
            stagger: 0.09,
            ease: MOTION_EASE,
          });
        }

        // Teks dekoratif diacak, lalu selalu kembali ke teks asli. Salinan yang
        // dibaca pembaca layar tetap statis dan tidak ikut berubah.
        gsap.utils.toArray<HTMLElement>("[data-motion='scramble']").forEach((element) => {
          const finalText = element.textContent ?? "";
          if (!finalText.trim()) return;
          gsap.fromTo(
            element,
            { autoAlpha: 0 },
            {
              autoAlpha: 1,
              duration: 1.5,
              ease: "none",
              scrambleText: { text: finalText, chars: "upperCase", speed: 0.35 },
              scrollTrigger: { trigger: element, start: "top 92%", once: true },
              onComplete: () => {
                element.textContent = finalText;
              },
              onInterrupt: () => {
                element.textContent = finalText;
              },
            },
          );
        });

        // SVG hero: garis tergambar, bentuk bermorph, titik mengikuti jalur.
        const drawPaths = gsap.utils.toArray<SVGElement>("[data-motion='draw']");
        if (drawPaths.length) {
          gsap.from(drawPaths, {
            drawSVG: 0,
            duration: 1.5,
            stagger: 0.12,
            ease: "power2.inOut",
          });
        }

        const morph = document.querySelector<SVGPathElement>("[data-motion='morph']");
        if (morph) {
          gsap.to(morph, {
            morphSVG:
              "M348 96 C430 96 486 154 474 236 C462 318 394 354 320 338 C246 322 202 268 214 190 C226 112 292 96 348 96 Z",
            duration: 3.4,
            repeat: -1,
            yoyo: true,
            repeatDelay: 0.9,
            ease: "sine.inOut",
          });
        }

        const orbit = document.querySelector<SVGElement>("[data-motion='orbit']");
        const orbitPath = document.querySelector<SVGPathElement>("[data-motion='orbit-path']");
        if (orbit && orbitPath) {
          gsap.to(orbit, {
            duration: 12,
            repeat: -1,
            ease: "none",
            motionPath: {
              path: orbitPath,
              align: orbitPath,
              alignOrigin: [0.5, 0.5],
            },
          });
        }

        // Potongan kertas dekoratif jatuh dengan fisika, lalu berhenti di posisi
        // semula agar tidak menggeser layout atau menutupi teks.
        gsap.utils.toArray<SVGGElement>("[data-motion='paper']").forEach((element, index) => {
          gsap.from(element, {
            opacity: 0,
            y: -22,
            rotation: index % 2 ? 10 : -10,
            duration: 1.15,
            delay: 0.25 + index * 0.09,
            ease: "none",
            physics2D: { velocity: 120, angle: 72, gravity: 220 },
            onComplete: () => gsap.set(element, { clearProps: "opacity,transform" }),
            onInterrupt: () => gsap.set(element, { clearProps: "opacity,transform" }),
          });
        });

        const physicsBadge = document.querySelector<SVGGElement>("[data-motion='physics']");
        if (physicsBadge) {
          gsap.from(physicsBadge, {
            opacity: 0,
            rotation: -12,
            scale: 0.7,
            duration: 1.1,
            delay: 0.6,
            physicsProps: { rotation: { velocity: 110, friction: 14 } },
            onComplete: () => gsap.set(physicsBadge, { clearProps: "opacity,transform" }),
            onInterrupt: () => gsap.set(physicsBadge, { clearProps: "opacity,transform" }),
          });
        }

        // Parallax tipis pada ilustrasi dekoratif, hanya untuk pointer presisi.
        const hero = document.querySelector<HTMLElement>("[data-motion='hero-section']");
        const heroArt = document.querySelector<SVGElement>("[data-motion='hero-art']");
        if (hero && heroArt) {
          const xTo = gsap.quickTo(heroArt, "x", { duration: 0.7, ease: "power3.out" });
          const yTo = gsap.quickTo(heroArt, "y", { duration: 0.7, ease: "power3.out" });
          const pointerObserver = Observer.create({
            target: hero,
            type: "pointer",
            onMove(self) {
              const pointerEvent = self.event as PointerEvent;
              if (pointerEvent.pointerType === "touch") return;
              xTo(((self.x ?? 0) / window.innerWidth - 0.5) * 14);
              yTo(((self.y ?? 0) / window.innerHeight - 0.5) * 10);
            },
            onHoverEnd() {
              xTo(0);
              yTo(0);
            },
          });
          cleanups.push(() => {
            pointerObserver.kill();
            gsap.set(heroArt, { clearProps: "transform" });
          });
        }

        gsap.utils.toArray<HTMLElement>("[data-motion='reveal']").forEach((element) => {
          if (element.parentElement?.closest("[data-motion='stagger'],[data-motion-stagger]")) return;
          gsap.from(element, {
            y: 22,
            autoAlpha: 0,
            duration: 0.8,
            ease: MOTION_EASE,
            scrollTrigger: { trigger: element, start: "top 88%", once: true },
          });
        });

        // Dua konvensi atribut yang sudah dipakai halaman: data-motion pada
        // homepage dan data-motion-stagger pada surface lain.
        gsap.utils.toArray<HTMLElement>("[data-motion='stagger'],[data-motion-stagger]").forEach((element) => {
          const children = Array.from(element.children) as HTMLElement[];
          if (!children.length) return;
          gsap.from(children, {
            y: 18,
            autoAlpha: 0,
            duration: 0.7,
            stagger: 0.06,
            ease: MOTION_EASE,
            scrollTrigger: { trigger: element, start: "top 86%", once: true },
          });
        });

        // Angka berasal dari teks yang sudah dirender server; tidak ada angka contoh.
        gsap.utils.toArray<HTMLElement>("[data-motion='count']").forEach((element) => {
          const original = element.textContent?.trim() ?? "";
          const match = original.match(/\d[\d.,]*/);
          if (!match || match.index === undefined) return;
          const numeric = Number(match[0].replace(/\./g, "").replace(",", "."));
          if (!Number.isFinite(numeric)) return;
          const before = original.slice(0, match.index);
          const after = original.slice(match.index + match[0].length);
          const proxy = { value: 0 };
          const restore = () => {
            element.textContent = original;
          };
          gsap.to(proxy, {
            value: numeric,
            duration: 1.1,
            ease: "power2.out",
            scrollTrigger: { trigger: element, start: "top 92%", once: true },
            onUpdate: () => {
              element.textContent = `${before}${Math.round(proxy.value).toLocaleString("id-ID")}${after}`;
            },
            onComplete: restore,
            onInterrupt: restore,
          });
        });

        // Marquee dekoratif bergerak mengikuti scroll, bukan autoplay tanpa henti.
        const marqueeTrack = document.querySelector<HTMLElement>("[data-motion='marquee']");
        if (marqueeTrack) {
          gsap.fromTo(
            marqueeTrack,
            { xPercent: 0 },
            {
              xPercent: -50,
              ease: "none",
              scrollTrigger: {
                trigger: marqueeTrack.parentElement,
                start: "top bottom",
                end: "bottom top",
                scrub: 1.1,
              },
            },
          );
        }

        gsap.utils.toArray<HTMLElement>("[data-motion='progress-line']").forEach((line) => {
          gsap.fromTo(
            line,
            { scaleX: 0 },
            {
              scaleX: 1,
              transformOrigin: "left center",
              ease: "none",
              scrollTrigger: {
                trigger: line.parentElement,
                start: "top 85%",
                end: "bottom 55%",
                scrub: 0.8,
              },
            },
          );
        });

        gsap.utils.toArray<HTMLElement>("[data-motion='parallax']").forEach((element) => {
          gsap.fromTo(
            element,
            { yPercent: -6 },
            {
              yPercent: 6,
              ease: "none",
              scrollTrigger: { trigger: element, start: "top bottom", end: "bottom top", scrub: 1.1 },
            },
          );
        });

        // Kartu layanan mendapat tilt tipis; di layar sentuh tetap tanpa tilt.
        if (window.matchMedia("(pointer: fine)").matches) {
          gsap.utils.toArray<HTMLElement>("[data-motion-tilt]").forEach((element) => {
            gsap.set(element, { transformPerspective: 900, transformStyle: "preserve-3d" });
            const rotateX = gsap.quickTo(element, "rotationX", { duration: 0.4, ease: "power3.out" });
            const rotateY = gsap.quickTo(element, "rotationY", { duration: 0.4, ease: "power3.out" });
            const onMove = (event: PointerEvent) => {
              if (event.pointerType === "touch") return;
              const rect = element.getBoundingClientRect();
              rotateX(((event.clientY - (rect.top + rect.height / 2)) / rect.height) * -4);
              rotateY(((event.clientX - (rect.left + rect.width / 2)) / rect.width) * 4);
            };
            const onLeave = () => {
              rotateX(0);
              rotateY(0);
            };
            element.addEventListener("pointermove", onMove);
            element.addEventListener("pointerleave", onLeave);
            cleanups.push(() => {
              element.removeEventListener("pointermove", onMove);
              element.removeEventListener("pointerleave", onLeave);
              gsap.set(element, { clearProps: "transform,transformPerspective,transformStyle" });
            });
          });
        }

        // FAQ memakai native <details>; GSAP hanya menghaluskan isi yang terbuka.
        gsap.utils.toArray<HTMLDetailsElement>("[data-motion='faq'] details").forEach((details) => {
          const content = details.querySelector<HTMLElement>(":scope > div");
          if (!content) return;
          const onToggle = () => {
            if (!details.open) return;
            gsap.fromTo(
              content,
              { height: 0, autoAlpha: 0 },
              {
                height: "auto",
                autoAlpha: 1,
                duration: 0.4,
                ease: MOTION_EASE_SOFT,
                clearProps: "height,opacity,visibility",
              },
            );
          };
          details.addEventListener("toggle", onToggle);
          cleanups.push(() => details.removeEventListener("toggle", onToggle));
        });

        // CTA "magnetic" hanya aktif untuk pointer halus; sentuhan tidak digeser.
        gsap.utils.toArray<HTMLElement>("[data-motion='magnetic']").forEach((element) => {
          const moveX = gsap.quickTo(element, "x", { duration: 0.35, ease: "power3.out" });
          const moveY = gsap.quickTo(element, "y", { duration: 0.35, ease: "power3.out" });
          const onMove = (event: PointerEvent) => {
            if (event.pointerType === "touch") return;
            const rect = element.getBoundingClientRect();
            moveX((event.clientX - (rect.left + rect.width / 2)) * 0.12);
            moveY((event.clientY - (rect.top + rect.height / 2)) * 0.12);
          };
          const onLeave = () => {
            moveX(0);
            moveY(0);
          };
          element.addEventListener("pointermove", onMove);
          element.addEventListener("pointerleave", onLeave);
          cleanups.push(() => {
            element.removeEventListener("pointermove", onMove);
            element.removeEventListener("pointerleave", onLeave);
            gsap.set(element, { clearProps: "transform" });
          });
        });

        // Anchor internal memakai ScrollTo, bukan scroll native yang kaku.
        const onAnchorClick = (event: MouseEvent) => {
          if (
            event.defaultPrevented ||
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey
          ) {
            return;
          }
          const target = event.target;
          const link =
            target instanceof Element ? target.closest<HTMLAnchorElement>("a[href^='#']") : null;
          const href = link?.getAttribute("href");
          if (!link || !href || href === "#") return;
          const id = decodeURIComponent(href.slice(1));
          const destination = document.getElementById(id);
          if (!destination) return;
          event.preventDefault();
          // Skip link harus tetap memindahkan fokus, bukan hanya menggulir.
          if (link.classList.contains("skip-link")) {
            destination.focus({ preventScroll: true });
          }
          const topbarHeight =
            document.querySelector<HTMLElement>(".topbar")?.getBoundingClientRect().height ?? 64;
          gsap.to(window, {
            duration: 0.8,
            ease: MOTION_EASE,
            scrollTo: {
              y: destination,
              offsetY: Math.round(topbarHeight + 20),
              autoKill: true,
            },
            overwrite: true,
          });
          window.history.replaceState(null, "", href);
        };
        document.addEventListener("click", onAnchorClick);
        cleanups.push(() => document.removeEventListener("click", onAnchorClick));

        // Alat bantu GSAP hanya muncul di development dengan flag eksplisit.
        if (process.env.NODE_ENV !== "production") {
          const params = new URLSearchParams(window.location.search);
          if (params.has("gsap-debug")) {
            const tools = GSDevTools.create({ minimal: true });
            cleanups.push(() => tools.kill());
          }
          if (params.has("motionpath") && orbitPath) {
            const helper = MotionPathHelper.create(orbitPath);
            cleanups.push(() => helper.kill());
          }
        }

        // Posisi trigger dihitung ulang setelah font dan sisa stream selesai.
        const refresh = () => ScrollTrigger.refresh();
        requestAnimationFrame(refresh);
        const refreshTimer = window.setTimeout(refresh, 420);
        void document.fonts?.ready.then(refresh);
        cleanups.push(() => window.clearTimeout(refreshTimer));

        return () => {
          cleanups.forEach((cleanup) => cleanup());
        };
      });
    };

    /**
     * React menghidrasi konten App Router secara bertahap. Membelah headline
     * sebelum hidrasi selesai membuat React mengganti DOM hasil SplitText dan
     * memunculkan hydration mismatch. Karena itu efek menunggu halaman selesai
     * dimuat, lalu menunggu DOM tenang beberapa frame sebelum mulai.
     */
    const schedule = () => {
      if (started) return;
      if (document.readyState !== "complete") return;
      window.clearTimeout(settle);
      settle = window.setTimeout(() => {
        settle = 0;
        if (frame) return;
        frame = requestAnimationFrame(() => {
          frame = requestAnimationFrame(() => {
            frame = 0;
            start();
          });
        });
      }, 220);
    };

    schedule();
    observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("load", schedule);
    document.addEventListener("DOMContentLoaded", schedule);

    return () => {
      observer?.disconnect();
      observer = null;
      window.removeEventListener("load", schedule);
      document.removeEventListener("DOMContentLoaded", schedule);
      window.clearTimeout(settle);
      if (frame) cancelAnimationFrame(frame);
      mm?.revert();
    };
  }, [pathname]);

  return null;
}
