"use client";

import { useEffect, useLayoutEffect } from "react";
import { usePathname } from "next/navigation";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Observer } from "gsap/Observer";
import { SplitText } from "gsap/SplitText";
import { MOTION_EASE, setupMotion } from "@/lib/motion";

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
    let started = false;
    let observer: MutationObserver | null = null;

    const start = () => {
      if (started || !document.querySelector("[data-motion]")) return;
      started = true;
      observer?.disconnect();
      observer = null;

      mm = gsap.matchMedia();

      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const cleanups: Array<() => void> = [];

        // CSS scroll-driven di repository ini menjadi fallback. Saat GSAP aktif,
        // GSAP yang menguasai reveal agar tidak ada dua animasi bertumpuk.
        document.documentElement.classList.add("gsap-motion");
        cleanups.push(() => document.documentElement.classList.remove("gsap-motion"));

        // Judul dipecah per kata dengan aria otomatis; tidak ada huruf yang dibaca
        // pembaca layar satu per satu.
        gsap.utils.toArray<HTMLElement>("[data-motion='headline']").forEach((element) => {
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
              });
            },
          });
          cleanups.push(() => split.revert());
        });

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

        // SVG hero: garis tergambar, titik mengikuti jalur. Keduanya dekoratif.
        const drawPaths = gsap.utils.toArray<SVGElement>("[data-motion='draw']");
        if (drawPaths.length) {
          gsap.from(drawPaths, {
            drawSVG: 0,
            duration: 1.5,
            stagger: 0.12,
            ease: "power2.inOut",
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

        // Menu ini mendukung dua konvensi yang sudah dipakai halaman: data-motion
        // pada homepage dan data-motion-stagger pada surface lain.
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
          gsap.to(window, {
            duration: 0.8,
            ease: MOTION_EASE,
            overwrite: "auto",
            scrollTo: { y: destination, offsetY: 88, autoKill: true },
          });
          window.history.replaceState(null, "", href);
        };
        document.addEventListener("click", onAnchorClick);
        cleanups.push(() => document.removeEventListener("click", onAnchorClick));

        requestAnimationFrame(() => ScrollTrigger.refresh());

        return () => {
          cleanups.forEach((cleanup) => cleanup());
        };
      });
    };

    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        start();
      });
    };

    schedule();
    observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      observer?.disconnect();
      if (frame) cancelAnimationFrame(frame);
      mm?.revert();
    };
  }, [pathname]);

  return null;
}
