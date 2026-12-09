import React from 'react';
import { cn } from '../../../lib/utils';

/**
 * HaloRing — komponen dari Nyx UI (nyxui.com/components/halo-ring).
 * Cincin gradien berputar sebagai aksen dekoratif di sekitar konten.
 */
interface HaloRingProps {
  children?: React.ReactNode;
  className?: string;
  ringClassName?: string;
  duration?: number;
  thickness?: number;
}

export function HaloRing({
  children,
  className,
  ringClassName,
  duration = 12,
  thickness = 1.5,
}: HaloRingProps) {
  return (
    <span className={cn('relative inline-flex items-center justify-center', className)}>
      <span
        aria-hidden="true"
        className={cn(
          'absolute inset-0 rounded-full [animation:halo-spin_var(--halo-duration)_linear_infinite]',
          ringClassName,
        )}
        style={
          {
            '--halo-duration': duration + 's',
            padding: thickness + 'px',
            background:
              'conic-gradient(from 0deg, transparent 0 30%, var(--brand-2) 48%, var(--brand-1) 62%, var(--brand-3) 76%, transparent 92%)',
            WebkitMask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
            WebkitMaskComposite: 'xor',
            maskComposite: 'exclude',
          } as React.CSSProperties
        }
      />
      {children}
    </span>
  );
}
