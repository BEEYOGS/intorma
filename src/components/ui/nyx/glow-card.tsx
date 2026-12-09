import React from 'react';
import { cn } from '../../../lib/utils';

/**
 * GlowCard — komponen dari Nyx UI (nyxui.com/components/glow-card).
 * Diadaptasi ke token in.torma: cahaya lembut di belakang kartu saat hover.
 */
interface GlowCardProps extends React.HTMLAttributes<HTMLDivElement> {
  glowColor?: string;
  intensity?: number;
  as?: 'div' | 'li';
}

export function GlowCard({
  children,
  className,
  glowColor = 'var(--brand-1)',
  intensity = 0.35,
  as = 'div',
  ...props
}: GlowCardProps) {
  const Tag = as as 'div';

  return (
    <Tag
      {...props}
      className={cn('group/glow relative rounded-[var(--radius-lg)]', className)}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -inset-2 -z-10 rounded-[calc(var(--radius-lg)+8px)] opacity-0 blur-2xl transition-opacity duration-500 group-hover/glow:opacity-100"
        style={{
          background:
            'radial-gradient(60% 60% at 50% 100%, color-mix(in oklab, ' +
            glowColor +
            ' ' +
            Math.round(intensity * 100) +
            '%, transparent), transparent 70%)',
        }}
      />
      {children}
    </Tag>
  );
}
