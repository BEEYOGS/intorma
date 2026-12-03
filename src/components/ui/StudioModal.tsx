import React, { useEffect, useId, useLayoutEffect, useRef } from 'react';
import { gsap } from 'gsap';
import { X } from 'lucide-react';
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

  return (
    <div
      ref={backdropRef}
      onClick={(e) => {
        if (e.target === backdropRef.current) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        ref={dialogRef}
        className={`max-h-[90dvh] w-full ${maxWidthClass} overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--bg)] p-6 shadow-2xl`}
      >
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
            className="shrink-0 rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="mt-4">{children}</div>

        {footer && (
          <div className="mt-6 flex items-center justify-end gap-2 border-t border-zinc-200 dark:border-zinc-800 pt-4">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
