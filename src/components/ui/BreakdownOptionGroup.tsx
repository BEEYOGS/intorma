import type { Service, ServiceOptionGroup } from '../../lib/types';
import {
  MAX_COUNT_PIECES,
  encodeBreakdown,
  optionPriceLabel,
  parseBreakdown,
} from '../../lib/pricing';

interface BreakdownOptionGroupProps {
  service: Service;
  group: ServiceOptionGroup;
  value: string[] | undefined;
  /** Menerima nilai tersimpan ("kode:jumlah") dan total pcs; total menjadi jumlah pesanan. */
  onChange: (values: string[], total: number) => void;
  className?: string;
}

/** Grup rincian jumlah per pilihan (mis. pcs per ukuran kaos). Total pcs = jumlah pesanan. */
export function BreakdownOptionGroup({
  service,
  group,
  value,
  onChange,
  className,
}: BreakdownOptionGroupProps) {
  const active = group.options.filter((o) => o.active !== false);
  const parsed = parseBreakdown(group, value);
  const stored = typeof parsed === 'string' ? {} : parsed;
  const counts: Record<string, number> = {};
  for (const opt of active) counts[opt.code] = stored[opt.code] ?? 0;
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);

  const setCount = (code: string, raw: string) => {
    const n = Math.min(MAX_COUNT_PIECES, Math.max(0, Math.floor(Number(raw) || 0)));
    const next = { ...counts, [code]: n };
    const total = Object.values(next).reduce((sum, v) => sum + v, 0);
    onChange(encodeBreakdown(next), total);
  };

  return (
    <div className={className ?? 'space-y-2.5 border-t-[0.5px] border-[var(--v2-border-muted)] pt-5'}>
      <div>
        <p className="text-[13px] font-medium text-[var(--v2-text-base)]">{group.label}</p>
        {group.help && <p className="mt-0.5 text-xs text-[var(--v2-text-faint)]">{group.help}</p>}
      </div>
      <div className="divide-y divide-[var(--v2-border-muted)] overflow-hidden rounded-[6px] border-[0.5px] border-[var(--v2-border-base)] bg-[var(--v2-bg-base)]">
        {active.map((opt) => (
          <label
            key={opt.code}
            className="comfort-target flex items-center justify-between gap-3 px-3.5 py-2.5 text-[13px]"
          >
            <span className="leading-snug text-[var(--v2-text-base)]">
              {opt.label}
              <span className="block font-mono text-[11px] tabular-nums text-[var(--v2-text-faint)]">
                {optionPriceLabel(service, opt)}
              </span>
            </span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={MAX_COUNT_PIECES}
              step={1}
              value={counts[opt.code]}
              onFocus={(e) => e.target.select()}
              onChange={(e) => setCount(opt.code, e.target.value)}
              aria-label={`Jumlah pcs ${opt.label}`}
              className="oc-input w-24 shrink-0 px-2.5 py-1.5 text-right font-mono text-sm tabular-nums"
            />
          </label>
        ))}
      </div>
      <p
        className={`font-mono text-xs tabular-nums ${
          total === 0 ? 'text-[var(--v2-danger-fg)]' : 'text-[var(--v2-text-faint)]'
        }`}
      >
        {total === 0 ? 'Isi minimal 1 pcs.' : `Total ${total} pcs (jumlah pesanan).`}
      </p>
    </div>
  );
}
