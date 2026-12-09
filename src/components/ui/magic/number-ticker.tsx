import React, { useEffect, useRef, useState } from 'react';
import { cn } from '../../../lib/utils';

/**
 * NumberTicker — komponen dari Magic UI (magicui.design), diadaptasi tanpa
 * dependensi animasi eksternal. Menghormati prefers-reduced-motion.
 */
interface NumberTickerProps {
  value: number;
  decimalPlaces?: number;
  prefix?: string;
  suffix?: string;
  duration?: number;
  className?: string;
}

export function NumberTicker({
  value,
  decimalPlaces = 0,
  prefix = '',
  suffix = '',
  duration = 1200,
  className,
}: NumberTickerProps) {
  const [display, setDisplay] = useState(value);
  const frame = useRef<number | null>(null);
  const started = useRef(false);

  useEffect(() => {
    const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || started.current) {
      setDisplay(value);
      return;
    }
    started.current = true;
    const from = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(from + (value - from) * eased);
      if (progress < 1) {
        frame.current = requestAnimationFrame(tick);
      } else {
        setDisplay(value);
      }
    };
    frame.current = requestAnimationFrame(tick);
    return () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    };
  }, [value, duration]);

  const formatted = display.toLocaleString('id-ID', {
    minimumFractionDigits: decimalPlaces,
    maximumFractionDigits: decimalPlaces,
  });

  return (
    <span className={cn('tabular-nums', className)}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}
