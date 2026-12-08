import React from 'react';
import { Ban, CheckCircle2, Clock, Hammer, RotateCcw } from 'lucide-react';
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
      className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium ${meta.textClass}`}
    >
      <StatusIcon name={meta.icon} className="size-3.5 shrink-0" />
      <span>{compact ? meta.short : meta.label}</span>
    </span>
  );
}
