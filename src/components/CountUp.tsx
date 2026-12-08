"use client";

import { useLayoutEffect, useRef, useState } from "react";

/**
 * Angka yang naik dari `from` ke `to` saat terlihat. Nilai awal state adalah `to`,
 * sehingga HTML server memuat angka akhir; tanpa JS atau dengan reduced motion angka tetap utuh.
 */
export function CountUp({
  to,
  from = 0,
  duration = 1.2,
  className = "",
}: {
  to: number;
  from?: number;
  duration?: number;
  className?: string;
}) {
  const [value, setValue] = useState(to);
  const ref = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let raf = 0;
    let started = false;

    const run = () => {
      if (started) return;
      started = true;
      const startAt = performance.now();
      setValue(from);
      const step = (now: number) => {
        const t = Math.min(1, (now - startAt) / (duration * 1000));
        const eased = 1 - Math.pow(1 - t, 3);
        setValue(from + (to - from) * eased);
        if (t < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          run();
        }
      },
      { threshold: 0.6 },
    );
    observer.observe(node);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf);
      setValue(to);
    };
  }, [to, from, duration]);

  return (
    <span ref={ref} className={`tabular-nums ${className}`}>
      {Math.round(value).toLocaleString("id-ID")}
    </span>
  );
}
