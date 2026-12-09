import React from 'react';
import { cn } from '../../../lib/utils';

/**
 * Marquee — komponen dari Magic UI (https://magicui.design/docs/components/marquee).
 * Diadaptasi ke token tema in.torma: tanpa dependensi eksternal, memakai
 * keyframes marquee-x / marquee-y di index.css.
 */
interface MarqueeProps extends React.HTMLAttributes<HTMLDivElement> {
  reverse?: boolean;
  pauseOnHover?: boolean;
  vertical?: boolean;
  repeat?: number;
  duration?: number;
  gap?: number;
}

export function Marquee({
  className,
  reverse = false,
  pauseOnHover = false,
  vertical = false,
  repeat = 4,
  duration = 38,
  gap = 3,
  children,
  ...props
}: MarqueeProps) {
  const style = {
    '--marquee-gap': gap + 'rem',
    '--marquee-duration': duration + 's',
  } as React.CSSProperties;

  return (
    <div
      {...props}
      style={{ ...style, ...props.style }}
      className={cn(
        'group flex overflow-hidden [gap:var(--marquee-gap)]',
        vertical ? 'flex-col' : 'flex-row',
        className,
      )}
    >
      {Array.from({ length: repeat }, (_, index) => (
        <div
          key={index}
          aria-hidden={index > 0 ? true : undefined}
          className={cn(
            'flex shrink-0 justify-around [gap:var(--marquee-gap)] [will-change:transform]',
            vertical ? 'flex-col' : 'flex-row',
            pauseOnHover && 'group-hover:[animation-play-state:paused]',
          )}
          style={{
            animation:
              (vertical ? 'marquee-y' : 'marquee-x') +
              ' var(--marquee-duration) linear infinite' +
              (reverse ? ' reverse' : ''),
          }}
        >
          {children}
        </div>
      ))}
    </div>
  );
}
