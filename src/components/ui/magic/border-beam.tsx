import React from 'react';
import { cn } from '../../../lib/utils';

/**
 * BorderBeam — komponen dari Magic UI (magicui.design).
 * Versi in.torma memakai conic-gradient berputar dengan mask cincin sehingga
 * aman di semua browser (tanpa offset-path) dan tetap hemat GPU.
 */
interface BorderBeamProps {
  className?: string;
  duration?: number;
  delay?: number;
  colorFrom?: string;
  colorTo?: string;
  borderWidth?: number;
}

export function BorderBeam({
  className,
  duration = 7,
  delay = 0,
  colorFrom = 'var(--brand-1)',
  colorTo = 'var(--brand-3)',
  borderWidth = 1.5,
}: BorderBeamProps) {
  return (
    <div
      aria-hidden="true"
      className={cn('pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]', className)}
    >
      <div
        className="absolute inset-0 rounded-[inherit] [animation:halo-spin_var(--beam-duration)_linear_infinite]"
        style={
          {
            '--beam-duration': duration + 's',
            animationDelay: delay + 's',
            padding: borderWidth + 'px',
            background:
              'conic-gradient(from 0deg, transparent 0 58%, ' +
              colorFrom +
              ' 76%, ' +
              colorTo +
              ' 86%, transparent 100%)',
            WebkitMask:
              'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
            WebkitMaskComposite: 'xor',
            maskComposite: 'exclude',
          } as React.CSSProperties
        }
      />
    </div>
  );
}
