import { useState } from 'react';
import { calculateInstallmentPlan, type DownPaymentPercent } from '../../lib/payment-installment';
import { rupiah } from '../../lib/format';

const DP_OPTIONS: DownPaymentPercent[] = [30, 50, 70, 100];

export function InstallmentPreview({ total }: { total: number | null | undefined }) {
  const [dpPercent, setDpPercent] = useState<DownPaymentPercent>(50);
  if (!total || total < 50_000) return null;

  const plan = calculateInstallmentPlan(total, dpPercent);

  return (
    <div className="space-y-2.5 rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--v2-text-faint)]">
          Simulasi bayar bertahap (DP)
        </span>
      </div>
      <div className="grid grid-cols-4 gap-1 rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-layer-01)] p-0.5">
        {DP_OPTIONS.map((pct) => {
          const active = dpPercent === pct;
          return (
            <button
              key={pct}
              type="button"
              onClick={() => setDpPercent(pct)}
              aria-pressed={active}
              className={`comfort-target inline-flex h-8 items-center justify-center rounded-[4px] px-1 font-mono text-[11px] tabular-nums transition-colors duration-150 ease-[var(--ease-out-console)] cursor-pointer ${
                active
                  ? 'border-[0.5px] border-[var(--v2-border-strong)] bg-[var(--v2-bg-layer-02)] font-medium text-[var(--v2-text-base)]'
                  : 'text-[var(--v2-text-muted)] hover:text-[var(--v2-text-base)]'
              }`}
            >
              {pct}%
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[6px] border-[0.5px] border-[var(--v2-border-muted)] bg-[var(--v2-border-muted)] text-xs">
        <div className="bg-[var(--v2-bg-layer-01)] px-3 py-2">
          <p className="font-mono text-[10px] text-[var(--v2-text-faint)]">
            {plan.isFullPayment ? 'Bayar penuh' : `DP (${plan.dpPercent}%)`}
          </p>
          <p className="mt-0.5 font-mono font-semibold tabular-nums text-[var(--v2-text-base)]">
            {rupiah(plan.dpAmount)}
          </p>
        </div>
        <div className="bg-[var(--v2-bg-layer-01)] px-3 py-2">
          <p className="font-mono text-[10px] text-[var(--v2-text-faint)]">Sisa pelunasan</p>
          <p className="mt-0.5 font-mono font-semibold tabular-nums text-[var(--v2-text-base)]">
            {rupiah(plan.remainingAmount)}
          </p>
        </div>
      </div>
    </div>
  );
}
