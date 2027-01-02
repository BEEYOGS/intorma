import { useEffect, useRef, useState } from 'react';
import {
  clampAnimationProgress,
  easeOutCubicValue,
  normalizeZero,
} from '../../lib/animation-math';
import { rupiah } from '../../lib/format';

const DURATION_MS = 450;

/** Menampilkan nominal Rupiah dengan efek hitung naik/turun saat nilai berubah. */
export function AnimatedRupiah({
  value,
  className,
}: {
  value: number | null;
  className?: string;
}) {
  const [shown, setShown] = useState<number | null>(value);
  const shownRef = useRef<number | null>(value);

  useEffect(() => {
    const from = shownRef.current;
    const to = value;
    if (to == null || from == null || from === to) {
      shownRef.current = to;
      setShown(to);
      return;
    }
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      shownRef.current = to;
      setShown(to);
      return;
    }

    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = clampAnimationProgress(now, start, DURATION_MS);
      const next = normalizeZero(Math.round(easeOutCubicValue(from, to, t)));
      shownRef.current = next;
      setShown(next);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);

  return <span className={className}>{rupiah(shown == null ? null : normalizeZero(shown))}</span>;
}
