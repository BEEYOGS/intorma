import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  ListChecks,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api } from '../../lib/api';
import type { Order, ProductionTask } from '../../lib/types';
import {
  PRODUCTION_LABEL_MAX,
  appendProductionTask,
  mergeProductionTemplate,
  moveProductionTask,
  productionLabelError,
  productionProgress,
  removeProductionTask,
  toggleProductionTask,
} from '../../lib/production';
import { tanggalJam } from '../../lib/format';
import { Button } from './Button';
import { ConfirmationDialog } from './ConfirmationDialog';
import { Input } from './Input';
import { useToast } from './Toast';

interface ProductionChecklistProps {
  order: Order;
  onOrderChange: (order: Order) => void;
}

export function ProductionChecklist({ order, onOrderChange }: ProductionChecklistProps) {
  const { showToast } = useToast();
  const [tasks, setTasks] = useState<ProductionTask[]>(order.production_tasks ?? []);
  const [label, setLabel] = useState('');
  const [labelError, setLabelError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProductionTask | null>(null);

  useEffect(() => {
    setTasks(order.production_tasks ?? []);
    setLabel('');
    setLabelError('');
  }, [order.code]);

  const progress = useMemo(() => productionProgress(tasks), [tasks]);
  const ordered = tasks.map((task, index) => ({ task, index }));

  const commit = async (next: ProductionTask[], successMessage?: string) => {
    if (saving) return;
    const previous = tasks;
    setTasks(next);
    setSaving(true);
    try {
      const res = await api.adminUpdateOrderProduction(order.code, { production_tasks: next });
      setTasks(res.order.production_tasks ?? []);
      onOrderChange(res.order);
      if (successMessage) showToast(successMessage, 'success');
    } catch (err) {
      setTasks(previous);
      showToast(
        err instanceof Error ? err.message : 'Gagal menyimpan checklist produksi.',
        'error',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleAdd = (event: React.FormEvent) => {
    event.preventDefault();
    const error = productionLabelError(tasks, label);
    if (error) {
      setLabelError(error);
      return;
    }
    const next = appendProductionTask(tasks, label);
    setLabel('');
    setLabelError('');
    void commit(next, 'Tahap produksi ditambahkan.');
  };

  const handleTemplate = () => {
    const next = mergeProductionTemplate(tasks, order.service_id, order.category);
    if (next.length === tasks.length) {
      showToast('Semua tahap template sudah ada di checklist.', 'info');
      return;
    }
    void commit(next, 'Template checklist layanan diterapkan.');
  };

  const handleRemove = () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    void commit(removeProductionTask(tasks, target.id), 'Tahap dihapus dari checklist.');
  };

  return (
    <section
      aria-labelledby="checklist-title"
      className="rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] p-4 space-y-3.5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-[image:var(--gradient-brand)]/10 text-[var(--accent)] dark:text-[var(--accent)]">
            <ListChecks aria-hidden="true" className="size-4" />
          </span>
          <div className="min-w-0">
            <h3 id="checklist-title" className="text-sm font-semibold text-[var(--text-primary)]">
              Checklist Produksi
            </h3>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">
              Tahap yang dicentang ikut tampil di halaman lacak pelanggan.
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums text-[var(--text-secondary)]">
            {progress.total > 0 ? `${progress.done}/${progress.total}` : 'Belum ada'}
          </span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={handleTemplate}
            disabled={saving}
            title={`Tambahkan tahap template ${order.service_label}`}
            className="px-2 text-[11px]"
          >
            <Sparkles className="size-3.5" />
            <span className="hidden sm:inline">Template</span>
          </Button>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between gap-3 font-mono text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
          <span>Progres</span>
          <span className="tabular-nums">{progress.percent}%</span>
        </div>
        <div
          className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--border)]"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress.percent}
          aria-label={`Progres checklist: ${progress.percent}%`}
        >
          <div
            className={`h-full rounded-full transition-[width] duration-500 ${
              progress.complete ? 'bg-[var(--success)]' : 'bg-[image:var(--gradient-brand)]'
            }`}
            style={{ width: `${progress.percent}%` }}
          />
        </div>
      </div>

      {tasks.length === 0 ? (
        <button
          type="button"
          onClick={handleTemplate}
          disabled={saving}
          className="flex w-full items-start gap-2 rounded-md border border-dashed border-[var(--border-strong)] bg-[var(--bg)] px-3 py-3 text-left transition-colors hover:bg-[var(--surface-hover)] disabled:opacity-50 cursor-pointer"
        >
          <Sparkles aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[var(--text-muted)]" />
          <span>
            <span className="block text-sm font-medium text-[var(--text-primary)]">
              Mulai dari template layanan
            </span>
            <span className="mt-0.5 block text-xs leading-relaxed text-[var(--text-muted)]">
              Tahap umum {order.service_label} langsung tersusun, bisa diubah sesukamu.
            </span>
          </span>
        </button>
      ) : (
        <ul className="space-y-1.5">
          {ordered.map(({ task, index }) => (
            <li
              key={task.id}
              className={`group flex items-start gap-2 rounded-md border px-2.5 py-2 transition-colors ${
                task.done
                  ? 'border-[var(--success)]/20 bg-[var(--success)]/[0.04]'
                  : 'border-[var(--border)] bg-[var(--bg)]'
              }`}
            >
              <button
                type="button"
                onClick={() => void commit(toggleProductionTask(tasks, task.id))}
                disabled={saving}
                aria-pressed={task.done}
                aria-label={`${task.done ? 'Batalkan' : 'Tandai selesai'}: ${task.label}`}
                className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-sm border transition-colors cursor-pointer disabled:opacity-50 ${
                  task.done
                    ? 'border-[var(--success)] bg-[var(--success)] text-[var(--on-status)]'
                    : 'border-[var(--border-strong)] bg-[var(--bg)] text-transparent hover:border-[var(--accent)]'
                }`}
              >
                <Check aria-hidden="true" className="size-3.5" />
              </button>

              <div className="min-w-0 flex-1">
                <p
                  className={`text-sm leading-snug ${
                    task.done
                      ? 'text-[var(--text-muted)] line-through decoration-[var(--text-muted)]/50'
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

              <div className="flex shrink-0 items-center gap-0.5 opacity-60 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                <button
                  type="button"
                  onClick={() => void commit(moveProductionTask(tasks, task.id, 'up'))}
                  disabled={saving || index === 0}
                  aria-label={`Naikkan tahap ${task.label}`}
                  className="rounded-sm p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] disabled:opacity-25 cursor-pointer"
                >
                  <ArrowUp aria-hidden="true" className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void commit(moveProductionTask(tasks, task.id, 'down'))}
                  disabled={saving || index === tasks.length - 1}
                  aria-label={`Turunkan tahap ${task.label}`}
                  className="rounded-sm p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] disabled:opacity-25 cursor-pointer"
                >
                  <ArrowDown aria-hidden="true" className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(task)}
                  disabled={saving}
                  aria-label={`Hapus tahap ${task.label}`}
                  className="rounded-sm p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--danger)]/10 hover:text-[var(--danger-fg)] disabled:opacity-25 cursor-pointer"
                >
                  <Trash2 aria-hidden="true" className="size-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {progress.complete && (
        <p className="flex items-start gap-2 rounded-md border border-[var(--success)]/25 bg-[var(--success)]/10 px-3 py-2 text-xs leading-relaxed text-[var(--success)]">
          <CheckCircle2 aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          <span>Semua tahap beres. Pesanan siap di-QC akhir dan diserahkan ke pelanggan.</span>
        </p>
      )}

      <form onSubmit={handleAdd} className="space-y-1.5">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <Input
              value={label}
              onChange={(e) => {
                setLabel(e.target.value);
                if (labelError) setLabelError('');
              }}
              placeholder="Tambah tahap, mis. Finishing jahit…"
              aria-label="Nama tahap produksi baru"
              aria-invalid={Boolean(labelError)}
              maxLength={PRODUCTION_LABEL_MAX}
              disabled={saving}
              className="h-9 text-xs"
            />
          </div>
          <Button type="submit" size="sm" loading={saving} disabled={saving || !label.trim()}>
            {!saving && <Plus className="size-3.5" />}
            <span>Tambah</span>
          </Button>
        </div>
        {labelError && (
          <p role="alert" className="text-xs text-[var(--danger-fg)]">
            {labelError}
          </p>
        )}
        {saving && (
          <p className="flex items-center gap-1.5 font-mono text-[10px] text-[var(--text-muted)]" role="status">
            <Loader2 aria-hidden="true" className="size-3 animate-spin" />
            Menyimpan checklist…
          </p>
        )}
      </form>

      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        title={`Hapus tahap “${deleteTarget?.label ?? ''}”?`}
        description="Tahap ini akan hilang dari checklist dan halaman lacak pelanggan."
        confirmLabel="Ya, Hapus Tahap"
        destructive
        onConfirm={handleRemove}
        onCancel={() => setDeleteTarget(null)}
      />
    </section>
  );
}
