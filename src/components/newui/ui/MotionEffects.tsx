import { useEffect, useLayoutEffect } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useApp } from '../../../lib/newui/router';
import { MOTION_EASE, setupMotion } from '../../../lib/newui/motion';

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export function MotionEffects() {
  const { location } = useApp();

  useIsoLayoutEffect(() => {
    setupMotion();

    let mm: ReturnType<typeof gsap.matchMedia> | null = null;
    let refreshTimer: number | undefined;

    const frame = requestAnimationFrame(() => {
      mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const mobile = window.matchMedia('(max-width: 767px)').matches;
        const y = mobile ? 6 : 10;
        const dur = mobile ? 0.28 : 0.36;

        // Hero entrance (subtle y shift, immediate legibility)
        const hero = document.querySelector<HTMLElement>("[data-motion='hero-section']");
        if (hero) {
          const heroItems = Array.from(hero.querySelectorAll<HTMLElement>("[data-motion='hero-item']"));
          const heroArt = hero.querySelector<HTMLElement>("[data-motion='hero-art']");
          const drawPaths = Array.from(hero.querySelectorAll<SVGGeometryElement>("[data-motion='draw']"));

          const tl = gsap.timeline({ defaults: { ease: MOTION_EASE } });
          if (heroItems.length) {
            tl.from(
              heroItems,
              {
                y,
                opacity: 0,
                duration: dur,
                stagger: 0.04,
                clearProps: 'opacity,transform',
              },
              0,
            );
          }
          if (heroArt) {
            tl.from(
              heroArt,
              {
                y: 8,
                opacity: 0,
                duration: dur + 0.05,
                clearProps: 'opacity,transform',
              },
              0.04,
            );
          }
          if (drawPaths.length) {
            tl.from(
              drawPaths,
              {
                drawSVG: 0,
                duration: 0.72,
                stagger: 0.05,
                ease: 'power2.inOut',
                clearProps: 'strokeDashoffset,strokeDasharray',
              },
              0.06,
            );
          }
        }

        // Scroll-triggered reveals with immediate fallback so zero elements stay hidden
        gsap.utils.toArray<HTMLElement>("[data-motion='reveal']").forEach((el) => {
          if (el.parentElement?.closest("[data-motion='stagger']")) return;
          gsap.fromTo(
            el,
            { y, opacity: 0.25 },
            {
              y: 0,
              opacity: 1,
              duration: dur,
              clearProps: 'opacity,transform',
              scrollTrigger: {
                trigger: el,
                start: 'top 98%',
                once: true,
                fastScrollEnd: true,
              },
            },
          );
        });

        // Scroll-triggered staggered grids / lists
        gsap.utils.toArray<HTMLElement>("[data-motion='stagger']").forEach((container) => {
          const children = Array.from(container.children) as HTMLElement[];
          if (!children.length) return;
          gsap.fromTo(
            children,
            { y: Math.round(y * 0.7), opacity: 0.25 },
            {
              y: 0,
              opacity: 1,
              duration: dur * 0.85,
              stagger: 0.035,
              clearProps: 'opacity,transform',
              scrollTrigger: {
                trigger: container,
                start: 'top 98%',
                once: true,
                fastScrollEnd: true,
              },
            },
          );
        });

        // Subtle SVG line draw inside scroll sections
        gsap.utils.toArray<SVGGeometryElement>("[data-motion='svg-draw']").forEach((pathEl) => {
          gsap.from(pathEl, {
            drawSVG: 0,
            duration: 0.7,
            ease: 'power2.out',
            clearProps: 'strokeDashoffset,strokeDasharray',
            scrollTrigger: {
              trigger: pathEl,
              start: 'top 98%',
              once: true,
              fastScrollEnd: true,
            },
          });
        });

        ScrollTrigger.refresh();
        if (document.fonts?.ready) {
          document.fonts.ready.then(() => ScrollTrigger.refresh()).catch(() => {});
        }
        refreshTimer = window.setTimeout(() => ScrollTrigger.refresh(), 160);
      });
    });

    return () => {
      cancelAnimationFrame(frame);
      if (refreshTimer !== undefined) window.clearTimeout(refreshTimer);
      mm?.revert();
    };
  }, [location.pathname]);

  return null;
}

