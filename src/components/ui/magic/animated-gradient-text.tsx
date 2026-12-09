import React from 'react';
import { cn } from '../../../lib/utils';

/**
 * AnimatedGradientText — komponen dari Magic UI (magicui.design).
 * Gradien bergerak pelan pada teks; berhenti otomatis saat reduced motion.
 */
interface AnimatedGradientTextProps {
  children: React.ReactNode;
  className?: string;
  speed?: number;
  variant?: 'brand' | 'cool' | 'warm';
}

export function AnimatedGradientText({
  children,
  className,
  speed = 9,
  variant = 'brand',
}: AnimatedGradientTextProps) {
  const gradient =
    variant === 'cool'
      ? 'var(--gradient-cool)'
      : variant === 'warm'
        ? 'var(--gradient-warm)'
        : 'var(--gradient-brand)';

  return (
    <span
      className={cn('animate-gradient text-gradient-brand', className)}
      style={{
        backgroundImage: gradient,
        animationDuration: speed + 's',
      }}
    >
      {children}
    </span>
  );
}
