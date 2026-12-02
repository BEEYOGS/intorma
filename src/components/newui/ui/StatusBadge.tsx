import React from 'react';
import { Ban, Brush, CheckCircle2, Clock, RotateCcw } from 'lucide-react';
import { asStatus, STATUS_META, type StatusIconName } from '../../../lib/newui/status';

function StatusIcon({ name, className }: { name: StatusIconName; className?: string }) {
  switch (name) {
    case 'clock':
      return <Clock aria-hidden="true" className={className} />;
    case 'brush':
      return <Brush aria-hidden="true" className={className} />;
    case 'rotate':
      return <RotateCcw aria-hidden="true" className={className} />;
    case 'check':
      return <CheckCircle2 aria-hidden="true" className={className} />;
    case 'ban':
      return <Ban aria-hidden="true" className={className} />;
  }
}

export function StatusBadge({
  status,
  compact = false,
}: {
  status: string;
  compact?: boolean;
}) {
  const safe = asStatus(status);
  const meta = STATUS_META[safe];

  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-medium ${meta.bgClass} ${meta.textClass} ${meta.borderClass}`}
    >
      <StatusIcon name={meta.icon} className="size-3.5 shrink-0" />
      <span>{compact ? meta.short : meta.label}</span>
    </span>
  );
}

