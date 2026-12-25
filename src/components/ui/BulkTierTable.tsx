import { buildBulkTierTable } from '../../lib/bulk-quote-compare';
import { rupiah } from '../../lib/format';

interface BulkTierTableProps {
  baseUnitPrice: number;
  activeQty?: number;
  unitLabel?: string;
  onSelectQty?: (qty: number) => void;
}

export function BulkTierTable({
  baseUnitPrice,
  activeQty,
  unitLabel = 'pcs',
  onSelectQty,
}: BulkTierTableProps) {
  const rows = buildBulkTierTable(baseUnitPrice);
  if (rows.length === 0) return null;

  return (
    <div className="space-y-2 rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
          Simulasi harga makin banyak makin hemat
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {rows.map((row) => {
          const isActive = activeQty === row.qty;
          return (
            <button
              key={row.qty}
              type="button"
              onClick={() => onSelectQty?.(row.qty)}
              className={`comfort-target flex flex-col items-start rounded-md border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                isActive
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-strong)]'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-1">
                <span className="font-mono text-xs font-semibold text-[var(--text-primary)]">
                  {row.qty} {unitLabel}
                </span>
                {row.savingsPercent > 0 && (
                  <span className="rounded-full bg-[var(--success)]/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-[var(--success-fg)]">
                    -{row.savingsPercent}%
                  </span>
                )}
              </div>
              <span className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                {rupiah(row.unitPrice)}/{unitLabel}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
