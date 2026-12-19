import React from 'react';
import { UserRound } from 'lucide-react';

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
      className={`inline-flex max-w-[10rem] items-center gap-1 rounded-full border border-[var(--accent)]/30 bg-[image:var(--gradient-brand)]/10 ${sizeCls} font-medium text-[var(--accent)] ${className}`}
    >
      <UserRound className="size-3 shrink-0" aria-hidden="true" />
      <span className="truncate">{label}</span>
    </span>
  );
}
