import React from 'react';
import { AlertCircle, Inbox } from './d2-icons';
import { Button } from './Button';

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl rounded-bl-none border border-[var(--border)] dark:border-white/[0.08] bg-[var(--bg-subtle)] dark:bg-[#0a0a0d] px-6 py-12 text-center">
      <div className="flex size-10 items-center justify-center rounded-md rounded-bl-none border border-[var(--border)] dark:border-white/[0.1] bg-[var(--bg)] dark:bg-[#050506] text-[var(--text-muted)]">
        <Inbox aria-hidden="true" className="size-5" />
      </div>
      <h3 className="mt-4 text-sm font-semibold text-[var(--text-primary)]">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-[var(--text-secondary)]">{description}</p>
      {actionLabel && onAction && (
        <Button variant="secondary" size="sm" onClick={onAction} className="mt-4">
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

export function ErrorState({
  title = 'Terjadi kendala memuat data',
  description,
  onRetry,
}: {
  title?: string;
  description: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-3 rounded-xl rounded-bl-none border border-[var(--danger)]/55 bg-[var(--danger)]/12 p-5 text-sm shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
    >
      <div className="flex items-center gap-2 font-semibold text-[var(--danger-fg)]">
        <AlertCircle aria-hidden="true" className="size-4 shrink-0 text-[var(--danger)]" />
        <span>{title}</span>
      </div>
      <p className="text-[var(--text-secondary)]">{description}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Coba lagi
        </Button>
      )}
    </div>
  );
}

export function LoadingSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Memuat data">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-14 w-full animate-pulse rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)]"
        />
      ))}
    </div>
  );
}
