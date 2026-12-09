import React from 'react';
import { cn } from '../../../lib/utils';

/**
 * ShiningCard — komponen dari Nyx UI (nyxui.com/components/shining-card).
 * Sapuan cahaya tipis melintasi permukaan kartu saat disentuh kursor.
 */
interface ShiningCardProps extends React.HTMLAttributes<HTMLDivElement> {
  shineColor?: string;
  duration?: number;
}

export function ShiningCard({
  children,
  className,
  shineColor = 'rgba(255,255,255,0.28)',
  duration = 1.1,
  ...props
}: ShiningCardProps) {
  return (
    <div
      {...props}
      className={cn(
        'group/shine relative overflow-hidden rounded-[var(--radius-lg)]',
        className,
      )}
    >
      {children}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 opacity-0 transition-opacity group-hover/shine:opacity-100 group-hover/shine:[animation:sheen_var(--shine-duration)_ease-out]"
        style={
          {
            '--shine-duration': duration + 's',
            backgroundImage:
              'linear-gradient(90deg, transparent, ' + shineColor + ', transparent)',
          } as React.CSSProperties
        }
      />
    </div>
  );
}
