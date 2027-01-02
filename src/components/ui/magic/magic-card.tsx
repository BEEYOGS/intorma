import React, { useRef } from 'react';
import { cn } from '../../../lib/utils';

/**
 * MagicCard — komponen dari Magic UI (magicui.design).
 * Sorotan radial mengikuti kursor di atas permukaan gelap/terang.
 */
interface MagicCardProps extends React.HTMLAttributes<HTMLDivElement> {
  gradientColor?: string;
  gradientOpacity?: number;
  gradientSize?: number;
}

export function MagicCard({
  children,
  className,
  gradientColor = 'var(--v2-text-accent)',
  gradientOpacity = 0.14,
  gradientSize = 260,
  ...props
}: MagicCardProps) {
  const ref = useRef<HTMLDivElement>(null);

  return (
    <div
      ref={ref}
      {...props}
      onMouseMove={(event) => {
        props.onMouseMove?.(event);
        const el = ref.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        el.style.setProperty('--mx', event.clientX - rect.left + 'px');
        el.style.setProperty('--my', event.clientY - rect.top + 'px');
      }}
      className={cn('group/magic-card relative rounded-[var(--radius-lg)]', className)}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover/magic-card:opacity-100"
        style={{
          background:
            'radial-gradient(' +
            gradientSize +
            'px circle at var(--mx, 50%) var(--my, 50%), color-mix(in oklab, ' +
            gradientColor +
            ' ' +
            Math.round(gradientOpacity * 100) +
            '%, transparent), transparent 72%)',
        }}
      />
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
}
