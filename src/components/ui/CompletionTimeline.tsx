import { useEffect, useState } from 'react';

interface CompletionTimelineProps {
  days: number;
  requiresFile: boolean;
}

/** Simulasi tahapan waktu pengerjaan: bar terisi dari pesan sampai siap, sesuai estimasi hari. */
export function CompletionTimeline({ days, requiresFile }: CompletionTimelineProps) {
  const [filled, setFilled] = useState(false);

  useEffect(() => {
    setFilled(false);
    const id = requestAnimationFrame(() => setFilled(true));
    return () => cancelAnimationFrame(id);
  }, [days]);

  return (
    <div className="space-y-2">
      <div className="relative h-1 overflow-hidden rounded-[2px] bg-[var(--v2-bg-layer-03)]">
        <div
          className="absolute inset-y-0 left-0 rounded-[2px] bg-[var(--v2-bg-accent)] transition-[width] duration-700 ease-out"
          style={{ width: filled ? '100%' : '0%' }}
        />
      </div>
      <div className="flex items-start justify-between gap-2 font-mono text-[10px]">
        <span className="text-[var(--v2-text-faint)]">Dikonfirmasi</span>
        <span className="tabular-nums text-[var(--v2-text-muted)]">
          ± {days} hari{requiresFile ? ' setelah file' : ''}
        </span>
        <span className="text-[var(--v2-text-faint)]">Siap</span>
      </div>
    </div>
  );
}
