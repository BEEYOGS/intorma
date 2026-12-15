import type { Service, ServiceOptionGroup } from '../../lib/types';
import {
  MAX_COUNT_PIECES,
  countGroupFree,
  countGroupOption,
  optionPriceLabel,
} from '../../lib/pricing';

interface CountOptionGroupProps {
  service: Service;
  group: ServiceOptionGroup;
  value: string | undefined;
  onChange: (value: string) => void;
  className?: string;
}

/** Grup opsi berbasis jumlah (mis. mata ayam): pcs pertama gratis, sisanya kena tarif per pcs. */
export function CountOptionGroup({ service, group, value, onChange, className }: CountOptionGroupProps) {
  const opt = countGroupOption(group);
  const free = countGroupFree(opt);

  return (
    <div className={className ?? 'space-y-2.5 border-t border-[var(--border)] pt-5'}>
      <div>
        <p className="text-sm font-medium text-[var(--text-primary)]">{group.label}</p>
        {group.help && <p className="text-xs text-[var(--text-muted)] mt-0.5">{group.help}</p>}
      </div>
      <label className="comfort-target flex items-center justify-between gap-3 rounded-md border border-[var(--border)] px-3.5 py-2.5 text-sm">
        <span className="leading-snug">
          Jumlah pcs
          {opt && (
            <span className="block font-mono text-xs tabular-nums text-[var(--text-muted)]">
              {optionPriceLabel(service, opt)}
              {free > 0 ? ` · ${free} pcs pertama gratis` : ''}
            </span>
          )}
        </span>
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={MAX_COUNT_PIECES}
          step={1}
          value={value ?? String(free)}
          onChange={(e) => onChange(e.target.value)}
          aria-label={`Jumlah ${group.label}`}
          className="w-24 shrink-0 rounded-md border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-right font-mono text-sm tabular-nums focus:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
        />
      </label>
    </div>
  );
}
