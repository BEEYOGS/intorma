import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { ArrowUpRight, Info } from 'lucide-react';
import { AppLink } from '../../../lib/newui/router';
import { MOTION_EASE, setupMotion } from '../../../lib/newui/motion';

export interface ContextCardAction {
  label: string;
  href?: string;
  onClick?: () => void;
}

interface ContextCardProps {
  triggerLabel: string;
  triggerAriaLabel?: string;
  triggerClassName?: string;
  showInfoIcon?: boolean;
  eyebrow?: string;
  title: string;
  description: string;
  meta?: Array<{ label: string; value: string }>;
  action?: ContextCardAction;
  align?: 'start' | 'center' | 'end';
  side?: 'top' | 'bottom';
  className?: string;
}

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export function ContextCard({
  triggerLabel,
  triggerAriaLabel,
  triggerClassName = '',
  showInfoIcon = true,
  eyebrow,
  title,
  description,
  meta,
  action,
  align = 'start',
  side = 'bottom',
  className = '',
}: ContextCardProps) {
  const cardId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<number | undefined>(undefined);
  const openTimer = useRef<number | undefined>(undefined);

  const [open, setOpen] = useState(false);

  const cancelTimers = () => {
    if (closeTimer.current !== undefined) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = undefined;
    }
    if (openTimer.current !== undefined) {
      window.clearTimeout(openTimer.current);
      openTimer.current = undefined;
    }
  };

  useEffect(() => {
    return () => cancelTimers();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  useIsoLayoutEffect(() => {
    if (!open || !panelRef.current) return;
    setupMotion();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const tween = gsap.fromTo(
      panelRef.current,
      { opacity: 0, y: side === 'top' ? 6 : -6, scale: 0.97 },
      { opacity: 1, y: 0, scale: 1, duration: 0.18, ease: MOTION_EASE, clearProps: 'transform' },
    );
    return () => {
      tween.kill();
    };
  }, [open, side]);

  const handleMouseEnter = () => {
    cancelTimers();
    openTimer.current = window.setTimeout(() => setOpen(true), 90);
  };

  const handleMouseLeave = () => {
    cancelTimers();
    closeTimer.current = window.setTimeout(() => setOpen(false), 150);
  };

  const alignCls =
    align === 'end'
      ? 'right-0'
      : align === 'center'
        ? 'left-1/2 -translate-x-1/2'
        : 'left-0';

  const sideCls = side === 'top' ? 'bottom-full mb-2' : 'top-full mt-2';

  return (
    <div
      ref={rootRef}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className={`relative inline-flex items-center ${className}`}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? cardId : undefined}
        aria-label={triggerAriaLabel || triggerLabel}
        onClick={() => {
          cancelTimers();
          setOpen((prev) => !prev);
        }}
        className={`inline-flex items-center gap-1.5 text-left transition-colors cursor-pointer underline decoration-dashed underline-offset-4 decoration-zinc-400 dark:decoration-zinc-600 hover:text-[#0070f3] dark:hover:text-sky-400 hover:decoration-[#0070f3] ${triggerClassName}`}
      >
        <span>{triggerLabel}</span>
        {showInfoIcon && <Info aria-hidden="true" className="size-3.5 shrink-0 opacity-75" />}
      </button>

      {open && (
        <div
          id={cardId}
          ref={panelRef}
          role="dialog"
          aria-label={title}
          className={`intorma-frame absolute z-50 w-[min(300px,calc(100vw-32px))] border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#0c0c0f] p-4 text-left shadow-[0_20px_50px_-14px_rgba(0,0,0,0.45)] ${alignCls} ${sideCls}`}
        >
          {eyebrow && (
            <p className="font-mono text-2xs tracking-wide text-[#0070f3] dark:text-sky-400">
              {eyebrow}
            </p>
          )}
          <h4 className="mt-1 font-display text-sm font-semibold text-zinc-950 dark:text-zinc-50">
            {title}
          </h4>
          <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
            {description}
          </p>

          {meta && meta.length > 0 && (
            <dl className="mt-3 space-y-1.5 border-t border-zinc-200 dark:border-zinc-800 pt-2.5 text-xs">
              {meta.map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-3">
                  <dt className="text-zinc-500">{row.label}</dt>
                  <dd className="font-mono text-2xs font-medium text-zinc-900 dark:text-zinc-100">
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}

          {action && (
            <div className="mt-3 border-t border-zinc-200 dark:border-zinc-800 pt-2.5">
              {action.href ? (
                <AppLink
                  href={action.href}
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#0070f3] hover:underline"
                >
                  <span>{action.label}</span>
                  <ArrowUpRight aria-hidden="true" className="size-3.5" />
                </AppLink>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    action.onClick?.();
                    setOpen(false);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#0070f3] hover:underline cursor-pointer"
                >
                  <span>{action.label}</span>
                  <ArrowUpRight aria-hidden="true" className="size-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

