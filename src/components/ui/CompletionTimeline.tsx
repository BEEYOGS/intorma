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
      <div className="relative h-1.5 overflow-hidden rounded-full bg-[var(--border)]">
        <div
          className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-[var(--text-primary)] to-[var(--text-secondary)] transition-[width] duration-700 ease-out"
          style={{ width: filled ? '100%' : '0%' }}
        />
      </div>
      <div className="flex items-start justify-between gap-3 text-xs">
        <span className="text-[var(--text-muted)]">Pesan dikonfirmasi</span>
        <span className="font-mono tabular-nums text-[var(--text-primary)]">
          ± {days} hari{requiresFile ? ' setelah file diterima' : ''}
        </span>
        <span className="text-[var(--text-muted)]">Siap diambil</span>
      </div>
    </div>
  );
}
