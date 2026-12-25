import { useState } from 'react';
import { calculateInstallmentPlan, type DownPaymentPercent } from '../../lib/payment-installment';
import { rupiah } from '../../lib/format';

const DP_OPTIONS: DownPaymentPercent[] = [30, 50, 70, 100];

export function InstallmentPreview({ total }: { total: number | null | undefined }) {
  const [dpPercent, setDpPercent] = useState<DownPaymentPercent>(50);
  if (!total || total < 50_000) return null;

  const plan = calculateInstallmentPlan(total, dpPercent);

  return (
    <div className="rounded-lg border border-[var(--border)] bg-[var(--bg-subtle)] p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
          Simulasi bayar bertahap (DP)
        </span>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {DP_OPTIONS.map((pct) => {
          const active = dpPercent === pct;
          return (
            <button
              key={pct}
              type="button"
              onClick={() => setDpPercent(pct)}
              aria-pressed={active}
              data-active={active}
              className="chip comfort-target h-8 justify-center px-1 font-mono text-[11px] cursor-pointer"
            >
              {pct}%
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-md bg-[var(--bg)] px-2.5 py-2">
          <p className="text-[10px] text-[var(--text-muted)]">
            {plan.isFullPayment ? 'Bayar penuh' : `DP (${plan.dpPercent}%)`}
          </p>
          <p className="mt-0.5 font-mono font-semibold tabular-nums text-[var(--text-primary)]">
            {rupiah(plan.dpAmount)}
          </p>
        </div>
        <div className="rounded-md bg-[var(--bg)] px-2.5 py-2">
          <p className="text-[10px] text-[var(--text-muted)]">Sisa pelunasan</p>
          <p className="mt-0.5 font-mono font-semibold tabular-nums text-[var(--text-primary)]">
            {rupiah(plan.remainingAmount)}
          </p>
        </div>
      </div>
    </div>
  );
}
