"use client";

import { useEffect, useLayoutEffect } from "react";
import { usePathname } from "next/navigation";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { MOTION_EASE, MOTION_EASE_SOFT, setupMotion } from "@/lib/motion";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

function responsive() {
  const mobile = window.matchMedia("(max-width: 767px)").matches;
  return {
    y: mobile ? 12 : 20,
    dur: mobile ? 0.45 : 0.7,
    stagger: mobile ? 0.06 : 0.1,
  };
}

export function MotionEffects() {
  const pathname = usePathname();

  useIsoLayoutEffect(() => {
    setupMotion();

    let mm: ReturnType<typeof gsap.matchMedia> | null = null;
    let settle = 0;
    let frame = 0;
    let started = false;
    let observer: MutationObserver | null = null;
    let poll = 0;

    // Elemen yang dianimasikan hanya punya fiber React setelah subtree-nya
    // selesai di-hydrate. Ini sinyal paling andal untuk menunda GSAP.
    const hydrated = () => {
      const target = document.querySelector(
        "[data-motion='hero-section'],[data-motion='headline'],[data-motion='split-section'],[data-motion='reveal'],[data-motion='stagger']",
      );
      if (!target) return true;
      return Object.getOwnPropertyNames(target).some(
        (key) => key.startsWith("__reactFiber$") || key.startsWith("__reactProps$"),
      );
    };

    const start = () => {
      if (started || !document.querySelector("[data-motion='page-end']")) return;
      if (!hydrated()) return;
      started = true;
      window.clearInterval(poll);
      observer?.disconnect();
      observer = null;

      mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const { y, dur, stagger } = responsive();
        const cleanups: Array<() => void> = [];

        document.documentElement.classList.add("gsap-motion");
        document.documentElement.style.scrollBehavior = "auto";
        cleanups.push(() => {
          document.documentElement.classList.remove("gsap-motion");
          document.documentElement.style.scrollBehavior = "";
        });

        // Hero: satu timeline dengan urutan yang jelas.
        const hero = document.querySelector<HTMLElement>("[data-motion='hero-section']");
        if (hero) {
          const headline = hero.querySelector<HTMLElement>("[data-motion='headline']");
          const heroItems = Array.from(hero.querySelectorAll<HTMLElement>("[data-motion='hero-item']"));
          const ctaItems = Array.from(hero.querySelectorAll<HTMLElement>(".hero-actions > *"));
          const heroArt = hero.querySelector<SVGElement>("[data-motion='hero-art']");
          const drawPaths = Array.from(hero.querySelectorAll<SVGElement>("[data-motion='draw']"));

          const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
          if (headline) {
            const split = SplitText.create(headline, {
              type: "words",
              mask: "words",
              aria: "auto",
              autoSplit: true,
              wordsClass: "motion-word",
              onSplit(self) {
                return gsap.from(self.words, {
                  yPercent: 110,
                  autoAlpha: 0,
                  duration: 0.8,
                  stagger: 0.055,
                  ease: "power3.out",
                });
              },
            });
            cleanups.push(() => split.revert());
          }
          if (heroItems.length) {
            tl.from(heroItems, { y, autoAlpha: 0, duration: dur, stagger: 0.08 }, 0.12);
          }
          if (ctaItems.length) {
            tl.from(ctaItems, { y: 12, autoAlpha: 0, duration: dur, stagger: 0.08 }, 0.24);
          }
          if (heroArt) {
            tl.from(heroArt, { autoAlpha: 0, duration: 0.9, ease: "power2.out" }, 0.18);
          }
          if (drawPaths.length) {
            gsap.from(drawPaths, {
              drawSVG: 0,
              duration: 1.2,
              stagger: 0.1,
              ease: "power2.inOut",
            });
          }
        }

        // Judul section: SplitText ringan saat masuk viewport.
        gsap.utils.toArray<HTMLElement>("[data-motion='split-section']").forEach((element) => {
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
                duration: 0.7,
                stagger: 0.04,
                ease: "power3.out",
                scrollTrigger: { trigger: element, start: "top 88%", once: true },
              });
            },
          });
          cleanups.push(() => split.revert());
        });

        // Reveal sederhana untuk elemen tunggal.
        gsap.utils.toArray<HTMLElement>("[data-motion='reveal']").forEach((element) => {
          if (element.parentElement?.closest("[data-motion='stagger'],[data-motion-stagger]")) return;
          gsap.from(element, {
            y,
            autoAlpha: 0,
            duration: dur,
            ease: "power2.out",
            scrollTrigger: { trigger: element, start: "top 88%", once: true },
          });
        });

        // Stagger untuk grup (service cards, highlights, workflow).
        gsap.utils.toArray<HTMLElement>("[data-motion='stagger'],[data-motion-stagger]").forEach((element) => {
          const children = Array.from(element.children) as HTMLElement[];
          if (!children.length) return;
          gsap.from(children, {
            y: Math.round(y * 0.8),
            autoAlpha: 0,
            duration: dur * 0.9,
            stagger: stagger * 0.8,
            ease: "power2.out",
            scrollTrigger: { trigger: element, start: "top 86%", once: true },
          });
        });

        // Count-up hanya untuk angka aktual dari server.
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
            duration: 1.0,
            ease: "power2.out",
            scrollTrigger: { trigger: element, start: "top 90%", once: true },
            onUpdate: () => {
              element.textContent = `${before}${Math.round(proxy.value).toLocaleString("id-ID")}${after}`;
            },
            onComplete: restore,
            onInterrupt: restore,
          });
        });

        // FAQ native <details>, GSAP hanya menghaluskan isi.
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
                duration: 0.35,
                ease: MOTION_EASE_SOFT,
                clearProps: "height,opacity,visibility",
              },
            );
          };
          details.addEventListener("toggle", onToggle);
          cleanups.push(() => details.removeEventListener("toggle", onToggle));
        });

        // Anchor internal memakai ScrollTo, tanpa scroll hijacking.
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
          const link = target instanceof Element ? target.closest<HTMLAnchorElement>("a[href^='#']") : null;
          const href = link?.getAttribute("href");
          if (!link || !href || href === "#") return;
          const id = decodeURIComponent(href.slice(1));
          const destination = document.getElementById(id);
          if (!destination) return;
          event.preventDefault();
          if (link.classList.contains("skip-link")) {
            destination.focus({ preventScroll: true });
          }
          const topbarHeight = document.querySelector<HTMLElement>(".topbar")?.getBoundingClientRect().height ?? 64;
          gsap.to(window, {
            duration: 0.8,
            ease: MOTION_EASE,
            overwrite: true,
            scrollTo: { y: destination, offsetY: Math.round(topbarHeight + 20), autoKill: true },
          });
          window.history.replaceState(null, "", href);
        };
        document.addEventListener("click", onAnchorClick);
        cleanups.push(() => document.removeEventListener("click", onAnchorClick));

        requestAnimationFrame(() => ScrollTrigger.refresh());
        const refreshTimers = [420, 900, 1600].map((delay) =>
          window.setTimeout(() => ScrollTrigger.refresh(), delay),
        );
        void document.fonts?.ready.then(() => ScrollTrigger.refresh());
        cleanups.push(() => refreshTimers.forEach((timer) => window.clearTimeout(timer)));

        return () => {
          cleanups.forEach((cleanup) => cleanup());
        };
      });
    };

    const schedule = () => {
      if (started || settle || frame) return;
      // Tunggu React selesai hidrasi agar GSAP tidak mengubah DOM lebih awal.
      if (document.documentElement.dataset.hydrated !== "1") return;
      if (!hydrated()) return;
      if (document.readyState !== "complete") return;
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
    poll = window.setInterval(schedule, 200);
    observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("load", schedule);
    document.addEventListener("DOMContentLoaded", schedule);
    window.addEventListener("intorma:hydrated", schedule);

    return () => {
      observer?.disconnect();
      observer = null;
      window.removeEventListener("load", schedule);
      document.removeEventListener("DOMContentLoaded", schedule);
      window.removeEventListener("intorma:hydrated", schedule);
      window.clearInterval(poll);
      window.clearTimeout(settle);
      if (frame) cancelAnimationFrame(frame);
      mm?.revert();
    };
  }, [pathname]);

  return null;
}