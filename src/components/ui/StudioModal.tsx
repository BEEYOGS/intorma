import React, { useEffect, useId, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { gsap } from 'gsap';
import { X } from './d2-icons';
import { MOTION_EASE, setupMotion } from '../../lib/motion';

interface StudioModalProps {
  open: boolean;
  onClose: () => void;
  eyebrow?: string;
  title: string;
  maxWidthClass?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

export function StudioModal({
  open,
  onClose,
  eyebrow,
  title,
  maxWidthClass = 'max-w-xl',
  children,
  footer,
}: StudioModalProps) {
  const titleId = useId();
  const backdropRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  useIsoLayoutEffect(() => {
    if (!open || !dialogRef.current || !backdropRef.current) return;
    setupMotion();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const tl = gsap.timeline({ defaults: { ease: MOTION_EASE } });
    tl.fromTo(backdropRef.current, { opacity: 0 }, { opacity: 1, duration: 0.16 }, 0);
    tl.fromTo(
      dialogRef.current,
      { opacity: 0, y: 12, scale: 0.97 },
      { opacity: 1, y: 0, scale: 1, duration: 0.22, clearProps: 'transform' },
      0,
    );
    return () => {
      tl.kill();
    };
  }, [open]);

  if (!open) return null;

  const modalContent = (
    <div
      ref={backdropRef}
      onClick={(e) => {
        if (e.target === backdropRef.current) onClose();
      }}
      className="fixed inset-0 z-[95] flex items-end justify-center bg-black/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        ref={dialogRef}
        className={`max-h-[92dvh] w-full ${maxWidthClass} overflow-y-auto overscroll-contain rounded-t-lg border border-[var(--border)] bg-[var(--bg)] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] shadow-[var(--v2-elevation-floating)] sm:max-h-[90dvh] sm:rounded-lg sm:p-6`}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--border-strong)]/60 sm:hidden" aria-hidden="true" />
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            {eyebrow && (
              <p className="font-mono text-xs text-[var(--text-muted)]">{eyebrow}</p>
            )}
            <h2 id={titleId} className="mt-1 font-display text-xl font-semibold text-[var(--text-primary)]">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Tutup ${title}`}
            className="comfort-target relative -mr-1 -mt-1 inline-flex size-10 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="mt-4">{children}</div>

        {footer && (
          <div className="mt-6 flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border)] pt-4">
            {footer}
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : null;
}
