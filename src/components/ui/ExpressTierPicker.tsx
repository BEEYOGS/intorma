import { EXPRESS_TIERS, type ExpressTierId } from '../../lib/express-tier';

interface ExpressTierPickerProps {
  value: ExpressTierId;
  onChange: (next: ExpressTierId) => void;
}

export function ExpressTierPicker({ value, onChange }: ExpressTierPickerProps) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-[var(--v2-text-muted)]">Kecepatan pengerjaan</p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {EXPRESS_TIERS.map((tier) => {
          const active = tier.id === value;
          return (
            <button
              key={tier.id}
              type="button"
              onClick={() => onChange(tier.id)}
              aria-pressed={active}
              className={`comfort-target flex cursor-pointer flex-col items-start rounded-[6px] border px-3 py-2.5 text-left transition-colors ${
                active
                  ? 'border-[var(--v2-info-border)] bg-[var(--v2-info-bg)] text-[var(--v2-info-fg)]'
                  : 'border-[var(--v2-border-muted)] bg-[var(--v2-bg-base)] text-[var(--v2-text-base)] hover:border-[var(--v2-border-strong)]'
              }`}
            >
              <span className="text-xs font-semibold">{tier.label}</span>
              <span className="mt-0.5 font-mono text-[10px] tabular-nums text-[var(--v2-text-faint)]">
                {tier.surchargePercent === 0 ? 'Tanpa biaya tambahan' : `+${tier.surchargePercent}% prioritas`}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
