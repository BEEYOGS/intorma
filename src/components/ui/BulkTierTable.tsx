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
    <div className="space-y-2.5 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--v2-text-faint)]">
          Simulasi harga makin banyak makin hemat
        </p>
      </div>
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
        {rows.map((row) => {
          const isActive = activeQty === row.qty;
          return (
            <button
              key={row.qty}
              type="button"
              onClick={() => onSelectQty?.(row.qty)}
              className={`comfort-target flex flex-col items-start rounded-[6px] border-[0.5px] px-2.5 py-2 text-left transition-colors duration-150 ease-[var(--ease-out-console)] cursor-pointer ${
                isActive
                  ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)]/60'
                  : 'border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] hover:border-[var(--v2-border-strong)]'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-1">
                <span className="font-mono text-xs font-semibold tabular-nums text-[var(--v2-text-base)]">
                  {row.qty} {unitLabel}
                </span>
                {row.savingsPercent > 0 && (
                  <span className="rounded-[4px] border-[0.5px] border-[var(--v2-success-border)] bg-[var(--v2-success-bg)] px-1.5 py-0.5 font-mono text-[9px] font-semibold tabular-nums text-[var(--v2-success-fg)]">
                    -{row.savingsPercent}%
                  </span>
                )}
              </div>
              <span className="mt-0.5 font-mono text-[11px] tabular-nums text-[var(--v2-text-muted)]">
                {rupiah(row.unitPrice)}/{unitLabel}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
