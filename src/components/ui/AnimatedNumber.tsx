import { useEffect, useRef, useState } from 'react';
import {
  clampAnimationProgress,
  easeOutCubicValue,
  normalizeZero,
} from '../../lib/animation-math';

const DURATION_MS = 520;

/** Angka dengan hitungan halus saat data pertama kali muncul atau berubah. */
export function AnimatedNumber({
  value,
  className,
  suffix = '',
}: {
  value: number | null | undefined;
  className?: string;
  suffix?: string;
}) {
  const target = value != null && Number.isFinite(value) ? Math.round(value) : null;
  const shownRef = useRef(0);
  const [shown, setShown] = useState(0);

  useEffect(() => {
    if (target == null) {
      shownRef.current = 0;
      setShown(0);
      return;
    }
    const from = shownRef.current;
    if (from === target) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      shownRef.current = target;
      setShown(target);
      return;
    }

    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = clampAnimationProgress(now, start, DURATION_MS);
      const next = normalizeZero(Math.round(easeOutCubicValue(from, target, t)));
      shownRef.current = next;
      setShown(next);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target]);

  if (target == null) return <span className={className}>-</span>;

  return (
    <span className={className}>
      {normalizeZero(shown).toLocaleString('id-ID')}
      {suffix}
    </span>
  );
}