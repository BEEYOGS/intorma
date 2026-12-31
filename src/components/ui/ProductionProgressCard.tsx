import { Check, CheckCircle2, ListChecks } from './d2-icons';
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
      className={`detail-rise space-y-4 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-layer-01)] p-4 sm:p-5 ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-[4px] border-[0.5px] border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-info-fg)]">
            <ListChecks aria-hidden="true" className="size-4" />
          </span>
          <div className="min-w-0">
            <h2 id="customer-checklist-title" className="font-display text-base font-semibold text-[var(--v2-text-base)]">
              Progres Produksi
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--v2-text-muted)]">
              {progress.complete
                ? 'Semua tahap sudah beres. Studio akan melakukan pengecekan akhir sebelum menyerahkan pesanan.'
                : `Lacak tahap pengerjaan pesananmu secara langsung. ${progress.remaining} tahap lagi menuju serah terima.`}
            </p>
          </div>
        </div>
        <div className="text-right shrink-0">
          <p className="font-mono text-2xl font-semibold tabular-nums text-[var(--v2-text-base)]">
            {progress.done}/{progress.total}
          </p>
          <p className="font-mono text-[10px] uppercase tracking-wide tabular-nums text-[var(--v2-text-faint)]">
            tahap · {progress.percent}%
          </p>
        </div>
      </div>

      <div
        className="h-2 overflow-hidden rounded-[2px] bg-[var(--v2-bg-layer-02)]"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress.percent}
        aria-label={`Progres produksi ${progress.percent}%`}
      >
        <div
          className={`h-full rounded-[2px] transition-[width] duration-700 ease-out ${
            progress.complete
              ? 'bg-[var(--v2-success-fg)]'
              : 'bg-[var(--v2-bg-accent)]'
          }`}
          style={{ width: `${progress.percent}%` }}
        />
      </div>

      <ol className="space-y-1.5">
        {tasks.map((task) => (
          <li
            key={task.id}
            className={`flex items-start gap-2.5 rounded-[4px] border-[0.5px] px-3 py-2 transition-colors ${
              task.done
                ? 'border-[var(--v2-success-border)] bg-[var(--v2-success-bg)]'
                : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)]'
            }`}
          >
            <span
              aria-hidden="true"
              className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border ${
                task.done
                  ? 'border-[var(--v2-success-border)] bg-[var(--v2-success-fg)] text-[#080808]'
                  : 'border-[var(--v2-border-strong)] bg-[var(--v2-bg-base)] text-[var(--v2-text-faint)]'
              }`}
            >
              {task.done ? <Check className="size-3" /> : <span className="size-1.5 rounded-full bg-current" />}
            </span>
            <div className="min-w-0 flex-1">
              <p
                className={`text-sm leading-snug ${
                  task.done
                    ? 'text-[var(--v2-text-muted)] line-through decoration-[var(--v2-border-strong)]'
                    : 'font-medium text-[var(--v2-text-base)]'
                }`}
              >
                {task.label}
              </p>
              {task.done && task.done_at && (
                <p className="mt-0.5 font-mono text-[10px] tabular-nums text-[var(--v2-success-fg)]">
                  Selesai {tanggalJam(task.done_at)}
                </p>
              )}
            </div>
            <span className="sr-only">{task.done ? 'Selesai' : 'Belum selesai'}</span>
          </li>
        ))}
      </ol>

      {progress.complete && (
        <p className="flex items-start gap-2 rounded-[4px] border-[0.5px] border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] px-3 py-2 text-xs leading-relaxed text-[var(--v2-success-fg)]">
          <CheckCircle2 aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          <span>Checklist produksi lengkap. Terima kasih sudah sabar menunggu!</span>
        </p>
      )}
    </section>
  );
}
