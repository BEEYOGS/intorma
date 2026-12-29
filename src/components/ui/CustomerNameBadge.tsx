import React from 'react';
import { UserRound } from './d2-icons';

interface CustomerNameBadgeProps {
  name?: string | null;
  wa?: string | null;
  size?: 'sm' | 'md';
  className?: string;
}

export function CustomerNameBadge({
  name,
  wa,
  size = 'sm',
  className = '',
}: CustomerNameBadgeProps) {
  const label = (name || '').trim();
  if (label.length < 2) return null;
  const sizeCls = size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs';
  return (
    <span
      title={wa ? `${label} · ${wa}` : label}
      className={`inline-flex max-w-[10rem] items-center gap-1 rounded-[4px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-02)] ${sizeCls} font-medium text-[var(--v2-text-base)] ${className}`}
    >
      <UserRound className="size-3 shrink-0" aria-hidden="true" />
      <span className="truncate">{label}</span>
    </span>
  );
}
