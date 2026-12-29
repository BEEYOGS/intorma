import React from 'react';
import { Ban, CheckCircle2, Clock, Hammer, RotateCcw } from './d2-icons';
import { asStatus, STATUS_META, type StatusIconName } from '../../lib/status';

function StatusIcon({ name, className }: { name: StatusIconName; className?: string }) {
  switch (name) {
    case 'clock':
      return <Clock aria-hidden="true" className={className} />;
    case 'hammer':
      return <Hammer aria-hidden="true" className={className} />;
    case 'rotate':
      return <RotateCcw aria-hidden="true" className={className} />;
    case 'check':
      return <CheckCircle2 aria-hidden="true" className={className} />;
    case 'ban':
      return <Ban aria-hidden="true" className={className} />;
  }
}

/**
 * Status pesanan selalu tampil sebagai pil berwarna: kuning (menunggu),
 * indigo (dikerjakan), magenta (revisi), hijau (selesai), merah (batal).
 */
export function StatusBadge({
  status,
  compact = false,
  variant = 'pill',
}: {
  status: string;
  compact?: boolean;
  variant?: 'pill' | 'inline';
}) {
  const safe = asStatus(status);
  const meta = STATUS_META[safe];

  if (variant === 'inline') {
    return (
      <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium ${meta.textClass}`}>
        <StatusIcon name={meta.icon} className="size-3.5 shrink-0" />
        <span>{compact ? meta.short : meta.label}</span>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-[4px] border-[0.5px] px-2 py-0.5 font-mono text-[10px] font-medium leading-4 tabular-nums ${meta.bgClass} ${meta.textClass} ${meta.borderClass}`}
    >
      <StatusIcon name={meta.icon} className="size-3 shrink-0" />
      <span>{compact ? meta.short : meta.label}</span>
    </span>
  );
}
