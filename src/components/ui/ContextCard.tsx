import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { ArrowUpRight, Info } from './d2-icons';
import { AppLink } from '../../lib/router';
import { MOTION_EASE, setupMotion } from '../../lib/motion';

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
        className={`inline-flex cursor-pointer items-center gap-1.5 text-left underline decoration-[var(--v2-text-faint)] decoration-dashed underline-offset-4 transition-colors hover:text-[var(--v2-text-accent)] hover:decoration-[var(--v2-text-accent)] ${triggerClassName}`}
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
          className={`absolute z-50 w-[min(300px,calc(100vw-32px))] rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] p-4 text-left shadow-[var(--v2-elevation-floating)] ${alignCls} ${sideCls}`}
        >
          {eyebrow && (
            <p className="font-mono text-[10px] tracking-wide text-[var(--v2-text-accent)]">
              {eyebrow}
            </p>
          )}
          <h4 className="mt-1 font-display text-sm font-semibold text-[var(--v2-text-base)]">
            {title}
          </h4>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--v2-text-muted)]">
            {description}
          </p>

          {meta && meta.length > 0 && (
            <dl className="mt-3 space-y-1.5 border-t border-[var(--v2-border-muted)] pt-2.5 text-xs">
              {meta.map((row) => (
                <div key={row.label} className="flex items-center justify-between gap-3">
                  <dt className="text-[var(--v2-text-faint)]">{row.label}</dt>
                  <dd className="font-mono text-[11px] font-medium tabular-nums text-[var(--v2-text-base)]">
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}

          {action && (
            <div className="mt-3 border-t border-[var(--v2-border-muted)] pt-2.5">
              {action.href ? (
                <AppLink
                  href={action.href}
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--v2-text-accent)] hover:underline"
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
                  className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-[var(--v2-text-accent)] hover:underline"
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
