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
    <div className={className ?? 'space-y-2.5 border-t-[0.5px] border-[var(--v2-border-muted)] pt-5'}>
      <div>
        <p className="text-[13px] font-medium text-[var(--v2-text-base)]">{group.label}</p>
        {group.help && <p className="mt-0.5 text-xs text-[var(--v2-text-faint)]">{group.help}</p>}
      </div>
      <label className="comfort-target flex items-center justify-between gap-3 rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-base)] px-3.5 py-2.5 text-[13px]">
        <span className="leading-snug text-[var(--v2-text-base)]">
          Jumlah pcs
          {opt && (
            <span className="block font-mono text-[11px] tabular-nums text-[var(--v2-text-faint)]">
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
          className="oc-input w-24 shrink-0 px-2.5 py-1.5 text-right font-mono text-sm tabular-nums"
        />
      </label>
    </div>
  );
}
