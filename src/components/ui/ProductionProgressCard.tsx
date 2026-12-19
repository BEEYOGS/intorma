import { Check, CheckCircle2, ListChecks } from 'lucide-react';
import { tanggalJam } from '../../lib/format';
import { productionProgress } from '../../lib/production';
import type { Order } from '../../lib/types';

interface ProductionProgressCardProps {
  order: Order;
  className?: string;
}

export function ProductionProgressCard({ order, className = '' }: ProductionProgressCardProps) {
  const tasks = order.production_tasks ?? [];
  const progress = productionProgress(tasks);
  if (progress.total === 0) return null;

  return (
    <section
      aria-labelledby="customer-checklist-title"
      className={`detail-rise rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] p-4 sm:p-5 space-y-4 ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-[image:var(--gradient-brand)]/10 text-[var(--accent)] dark:text-[var(--accent)]">
            <ListChecks aria-hidden="true" className="size-4" />
          </span>
          <div className="min-w-0">
            <h2 id="customer-checklist-title" className="font-display text-base font-semibold">
              Progres Produksi
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
              {progress.complete
                ? 'Semua tahap sudah beres. Studio akan melakukan pengecekan akhir sebelum menyerahkan pesanan.'
                : `Lacak tahap pengerjaan pesananmu secara langsung. ${progress.remaining} tahap lagi menuju serah terima.`}
            </p>
          </div>
        </div>
        <div className="text-right shrink-0">
          <p className="font-mono text-2xl font-semibold tabular-nums">
            {progress.done}/{progress.total}
          </p>
          <p className="font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
            tahap · {progress.percent}%
          </p>
        </div>
      </div>

      <div
        className="h-2 overflow-hidden rounded-full bg-[var(--border)]"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress.percent}
        aria-label={`Progres produksi ${progress.percent}%`}
      >
        <div
          className={`h-full rounded-full transition-[width] duration-700 ease-out ${
            progress.complete
              ? 'bg-[var(--success)]'
              : 'bg-[image:var(--gradient-brand)] dark:bg-[image:var(--gradient-brand)]'
          }`}
          style={{ width: `${progress.percent}%` }}
        />
      </div>

      <ol className="space-y-1.5">
        {tasks.map((task) => (
          <li
            key={task.id}
            className={`flex items-start gap-2.5 rounded-md border px-3 py-2 transition-colors ${
              task.done
                ? 'border-[var(--success)]/20 bg-[var(--success)]/[0.04]'
                : 'border-[var(--border)] bg-[var(--bg)]'
            }`}
          >
            <span
              aria-hidden="true"
              className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border ${
                task.done
                  ? 'border-[var(--success)] bg-[var(--success)] text-[var(--on-status)]'
                  : 'border-[var(--border-strong)] bg-[var(--bg)] text-[var(--text-muted)]'
              }`}
            >
              {task.done ? <Check className="size-3" /> : <span className="size-1.5 rounded-full bg-current" />}
            </span>
            <div className="min-w-0 flex-1">
              <p
                className={`text-sm leading-snug ${
                  task.done
                    ? 'text-[var(--text-secondary)] line-through decoration-[var(--border-strong)]'
                    : 'font-medium text-[var(--text-primary)]'
                }`}
              >
                {task.label}
              </p>
              {task.done && task.done_at && (
                <p className="mt-0.5 font-mono text-[10px] text-[var(--success-fg)]">
                  Selesai {tanggalJam(task.done_at)}
                </p>
              )}
            </div>
            <span className="sr-only">{task.done ? 'Selesai' : 'Belum selesai'}</span>
          </li>
        ))}
      </ol>

      {progress.complete && (
        <p className="flex items-start gap-2 rounded-md border border-[var(--success)]/25 bg-[var(--success)]/10 px-3 py-2 text-xs leading-relaxed text-[var(--success)]">
          <CheckCircle2 aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          <span>Checklist produksi lengkap. Terima kasih sudah sabar menunggu!</span>
        </p>
      )}
    </section>
  );
}
