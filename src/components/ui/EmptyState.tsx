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
    <div className="flex flex-col items-center justify-center rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] px-6 py-12 text-center">
      <div className="flex size-10 items-center justify-center rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] text-[var(--v2-text-faint)]">
        <Inbox aria-hidden="true" className="size-5" />
      </div>
      <h3 className="mt-4 text-sm font-semibold text-[var(--v2-text-base)]">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-[var(--v2-text-muted)]">{description}</p>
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
      className="flex flex-col items-start gap-3 rounded-[6px] border-[0.5px] border-[var(--v2-danger-border)] bg-[var(--v2-danger-bg)] p-5 text-sm"
    >
      <div className="flex items-center gap-2 font-semibold text-[var(--v2-danger-fg)]">
        <AlertCircle aria-hidden="true" className="size-4 shrink-0 text-[var(--v2-danger-fg)]" />
        <span>{title}</span>
      </div>
      <p className="text-[var(--v2-text-muted)]">{description}</p>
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
          className="h-14 w-full animate-pulse rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)]"
        />
      ))}
    </div>
  );
}
