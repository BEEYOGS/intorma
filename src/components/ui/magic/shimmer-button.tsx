import React from 'react';
import { cn } from '../../../lib/utils';

/**
 * ShimmerButton — komponen dari Magic UI (magicui.design).
 * CTA bertinta dengan kilau yang menyapu dari kiri ke kanan.
 *
 * shimmerButtonClasses + ShimmerLayer dipisah supaya tautan internal
 * (AppLink) bisa memakai tampilan yang sama tanpa membungkus <button>
 * di dalam <a>.
 */
export function shimmerButtonClasses(className?: string) {
  return cn(
    'group relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-md px-5 py-3',
    'text-sm font-semibold text-[var(--v2-text-inverse)]',
    'bg-[var(--v2-bg-button-contrast)] shadow-[var(--v2-elevation-button-contrast)]',
    'transition-transform duration-200 hover:-translate-y-0.5',
    'hover:shadow-[var(--v2-elevation-raised)] active:translate-y-0',
    'disabled:pointer-events-none disabled:opacity-50',
    className,
  );
}

export function ShimmerLayer({
  duration = 3.2,
  color = 'rgba(255,255,255,0.55)',
}: {
  duration?: number;
  color?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 [animation:sheen_var(--shimmer-duration)_linear_infinite]"
      style={
        {
          '--shimmer-duration': duration + 's',
          backgroundImage: 'linear-gradient(90deg, transparent, ' + color + ', transparent)',
        } as React.CSSProperties
      }
    />
  );
}

interface ShimmerButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  shimmerColor?: string;
  shimmerDuration?: number;
}

export function ShimmerButton({
  children,
  className,
  shimmerColor = 'rgba(255,255,255,0.55)',
  shimmerDuration = 3.2,
  ...props
}: ShimmerButtonProps) {
  return (
    <button
      type="button"
      {...props}
      className={shimmerButtonClasses(cn('cursor-pointer', className))}
    >
      <ShimmerLayer color={shimmerColor} duration={shimmerDuration} />
      <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
    </button>
  );
}
