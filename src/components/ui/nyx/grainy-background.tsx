import React from 'react';
import { cn } from '../../../lib/utils';

/**
 * GrainyBackground — komponen dari Nyx UI (nyxui.com/components/grainy-background).
 * Butiran halus ala kertas cetak; murni dekoratif dan tidak menangkap pointer.
 */
export function GrainyBackground({
  className,
  opacity = 0.22,
}: {
  className?: string;
  opacity?: number;
}) {
  return (
    <div
      aria-hidden="true"
      className={cn('pointer-events-none absolute inset-0 z-0 overflow-hidden', className)}
      style={{ opacity }}
    >
      <svg className="size-full" xmlns="http://www.w3.org/2000/svg">
        <filter id="in-torma-grain">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.9"
            numOctaves={3}
            stitchTiles="stitch"
          />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter="url(#in-torma-grain)" />
      </svg>
    </div>
  );
}
