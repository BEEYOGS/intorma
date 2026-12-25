import { EXPRESS_TIERS, type ExpressTierId } from '../../lib/express-tier';

interface ExpressTierPickerProps {
  value: ExpressTierId;
  onChange: (next: ExpressTierId) => void;
}

export function ExpressTierPicker({ value, onChange }: ExpressTierPickerProps) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-[var(--text-secondary)]">Kecepatan pengerjaan</p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {EXPRESS_TIERS.map((tier) => {
          const active = tier.id === value;
          return (
            <button
              key={tier.id}
              type="button"
              onClick={() => onChange(tier.id)}
              aria-pressed={active}
              className={`comfort-target flex flex-col items-start rounded-lg border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                active
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent-on-soft)]'
                  : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
              }`}
            >
              <span className="text-xs font-semibold">{tier.label}</span>
              <span className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                {tier.surchargePercent === 0 ? 'Tanpa biaya tambahan' : `+${tier.surchargePercent}% prioritas`}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
