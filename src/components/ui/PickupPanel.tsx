import { useEffect, useState } from 'react';
import { CheckCircle2, PackageCheck, RotateCcw } from 'lucide-react';
import { api } from '../../lib/api';
import type { Order } from '../../lib/types';
import { normalizePickup, pickupError, pickupStatus, remainingPickup, PICKUP_NOTE_MAX } from '../../lib/pickup';
import { tanggalJam } from '../../lib/format';
import { Button } from './Button';
import { FormField, Input, Textarea } from './Input';
import { useToast } from './Toast';

interface PickupPanelProps {
  order: Order;
  onOrderChange: (order: Order) => void;
}

export function PickupPanel({ order, onOrderChange }: PickupPanelProps) {
  const { showToast } = useToast();
  const saved = normalizePickup(order.pickup);
  const total = order.qty != null && order.qty > 0 ? order.qty : 1;
  const [qty, setQty] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setQty('');
    setNote('');
    setError('');
  }, [order.code]);

  const remaining = remainingPickup(saved, total);
  const status = pickupStatus(saved, total);
  const locked = order.status === 'batal';

  const handleSave = async () => {
    if (saving || locked) return;
    setError('');
    const localError = pickupError(saved, qty, total, 'admin');
    if (localError) {
      setError(localError);
      return;
    }
    setSaving(true);
    try {
      const res = await api.adminUpdateOrderPickup(order.code, {
        qty: Math.floor(Number(qty)),
        note,
      });
      onOrderChange(res.order);
      setQty('');
      setNote('');
      showToast('Penyerahan dicatat.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mencatat penyerahan.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      aria-labelledby="pickup-title"
      className="rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] p-4 space-y-3.5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-[var(--accent)]/10 text-[var(--accent)]">
            <PackageCheck aria-hidden="true" className="size-4" />
          </span>
          <div className="min-w-0">
            <h3 id="pickup-title" className="text-sm font-semibold">
              Serah terima (pengambilan)
            </h3>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">
              Catat penyerahan parsial; sisa item tetap terlacak.
            </p>
          </div>
        </div>
        <span
          className={`inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${
            status === 'lengkap'
              ? 'bg-[var(--success)]/10 text-[var(--success-fg)] border-[var(--success)]/30'
              : status === 'sebagian'
                ? 'bg-[var(--warning)]/10 text-[var(--warning-fg)] border-[var(--warning)]/30'
                : 'bg-[var(--surface-hover)] text-[var(--text-muted)] border-[var(--border)]'
          }`}
        >
          {status === 'lengkap' ? 'Lengkap' : status === 'sebagian' ? 'Sebagian' : 'Belum'}
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2 rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2.5 text-[11px]">
        <span className="flex flex-col">
          <span className="text-[var(--text-muted)]">Total item</span>
          <span className="font-mono font-semibold">{total}</span>
        </span>
        <span className="flex flex-col">
          <span className="text-[var(--text-muted)]">Diserahkan</span>
          <span className="font-mono font-semibold">{saved.handed}</span>
        </span>
        <span className="flex flex-col">
          <span className="text-[var(--text-muted)]">Sisa</span>
          <span className="font-mono font-semibold">{remaining}</span>
        </span>
      </div>

      {error && (
        <p role="alert" className="text-xs text-[var(--danger-fg)]">
          {error}
        </p>
      )}

      {!locked && remaining > 0 && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <FormField id="pickup-qty" label="Jumlah diserahkan">
              <Input
                id="pickup-qty"
                type="number"
                min={1}
                max={remaining}
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                placeholder={`maks ${remaining}`}
              />
            </FormField>
            <FormField id="pickup-note" label="Catatan">
              <Input
                id="pickup-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="opsional"
              />
            </FormField>
          </div>
          <Button type="button" size="sm" onClick={() => void handleSave()} loading={saving}>
            <PackageCheck className="size-4" />
            Catat penyerahan
          </Button>
        </div>
      )}

      {saved.history.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-[var(--text-muted)]">Riwayat penyerahan</p>
          <ul className="divide-y divide-[var(--border)] rounded-md border border-[var(--border)]">
            {saved.history.map((entry, idx) => (
              <li key={`${entry.at}-${idx}`} className="px-3 py-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold">{entry.qty} item</span>
                  <span className="text-[var(--text-muted)]">{tanggalJam(entry.at)}</span>
                </div>
                {entry.by && <p className="text-[var(--text-muted)]">oleh {entry.by}</p>}
                {entry.note && <p className="text-[var(--text-secondary)]">{entry.note}</p>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
